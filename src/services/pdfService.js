import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import { buildDataset } from './exportService';
import { getFund } from './fundService';
import { getFundLedger } from './ledgerService';
import { getPerson } from './peopleService';
import { getPersonLedger, getPersonLoans, getPersonSummary } from './personLedgerService';
import { typeLabel } from '../constants/typeLabels';
import { loanStatusLabel } from '../constants/loanStatus';
import { fundCategoryLabel } from '../constants/fundCategories';
import { formatMoney, parseToPaisa, toBnDigits } from '../utils/money';
import { formatDate, formatDateTime, localIso } from '../utils/date';
import { AppError } from '../utils/errors';
import { fileInfo, probe } from '../utils/fileCheck';
import { copyToScopedCache } from '../utils/fileCopy';

const MAX_ROWS = 1500;

const TITLES = {
  funds: 'ফান্ড তালিকা', people: 'ব্যক্তির তালিকা', transactions: 'লেনদেনের তালিকা', loans: 'ঋণের তালিকা',
  repayments: 'কিস্তি আদায়ের তালিকা', expenses: 'খরচের তালিকা', deposits: 'ডিপোজিটের তালিকা',
  transfers: 'ফান্ড ট্রান্সফারের তালিকা', categories: 'ক্যাটেগরির তালিকা',
  report_summary: 'সারাংশ রিপোর্ট', report_fund: 'ফান্ডভিত্তিক রিপোর্ট', report_person: 'ব্যক্তিভিত্তিক রিপোর্ট',
  report_category: 'খরচের ক্যাটেগরি রিপোর্ট', report_outstanding: 'বকেয়া ঋণ রিপোর্ট', report_deposit: 'ডিপোজিট রিপোর্ট',
  report_loan: 'ঋণ রিপোর্ট', report_repayment: 'কিস্তি আদায় রিপোর্ট', report_transfer: 'ফান্ড ট্রান্সফার রিপোর্ট',
};

const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Noto Sans Bengali','Noto Sans',Roboto,sans-serif;color:#0F172A;margin:0;padding:22px;font-size:12px}
.head{background:linear-gradient(135deg,#047857,#0F172A);color:#fff;border-radius:14px;padding:16px 18px;margin-bottom:16px}
.brand{font-size:11px;letter-spacing:1px;opacity:.85}
h1{font-size:21px;margin:4px 0 2px}
.sub{font-size:11px;opacity:.9}
.gen{font-size:10px;opacity:.75;margin-top:6px}
.cards{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
.card{flex:1 1 30%;min-width:120px;border:1px solid #E2E8F0;border-radius:10px;padding:9px 11px;background:#F8FAFC}
.card .l{font-size:10px;color:#64748B}
.card .v{font-size:15px;font-weight:700;margin-top:2px}
h2{font-size:14px;margin:16px 0 8px;color:#047857}
table{width:100%;border-collapse:collapse;font-size:11px}
thead{display:table-header-group}
th{background:#0F172A;color:#fff;text-align:left;padding:7px 8px;font-weight:600}
td{padding:6px 8px;border-bottom:1px solid #E2E8F0;vertical-align:top}
tr{page-break-inside:avoid}
tbody tr:nth-child(even) td{background:#F8FAFC}
.num{text-align:right;white-space:nowrap}
.pos{color:#16A34A}.neg{color:#DC2626}.loan{color:#EA580C}.rep{color:#2563EB}.out{color:#D97706}
.rev td{color:#94A3B8;text-decoration:line-through}
.small{font-size:10px;color:#64748B}
.note{font-size:10px;color:#64748B;margin:6px 0}
.foot{margin-top:18px;padding-top:8px;border-top:1px solid #E2E8F0;font-size:10px;color:#94A3B8;text-align:center}
`;

function wrap({ title, subtitle, body }) {
  const gen = `তৈরি: ${formatDateTime(localIso(), 'bn')}`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${CSS}</style></head><body>
<div class="head"><div class="brand">FUNDFLOW</div><h1>${esc(title)}</h1><div class="sub">${esc(subtitle)}</div><div class="gen">${esc(gen)}</div></div>
${body}
<div class="foot">FundFlow দিয়ে তৈরি • অফলাইন ফান্ড ও ঋণ ব্যবস্থাপনা</div></body></html>`;
}

const cards = (items) =>
  `<div class="cards">${items
    .map(([l, v, cls]) => `<div class="card"><div class="l">${esc(l)}</div><div class="v ${cls || ''}">${esc(v)}</div></div>`)
    .join('')}</div>`;

function rangeText(o, nums) {
  const has = o.from && o.from > '1900';
  if (!has && !(o.to && o.to < '9000')) return 'সব সময়';
  return `${has ? formatDate(o.from, nums) : '…'} থেকে ${o.to && o.to < '9000' ? formatDate(o.to, nums) : 'আজ পর্যন্ত'}`;
}

async function fundStatement(o, nums) {
  if (!o.fundId) throw new AppError('REQUIRED', 'ফান্ড নির্বাচন করুন।');
  const fund = await getFund(o.fundId);
  if (!fund) throw new AppError('NOT_FOUND', 'ফান্ড পাওয়া যায়নি।');
  let rows = await getFundLedger(o.fundId, { order: 'asc' });
  rows = rows.filter((r) =>
    r.id === 'opening' ? !o.from : (!o.from || r.occurred_at >= o.from) && (!o.to || r.occurred_at <= o.to)
  );
  const m = (p) => formatMoney(p, { numerals: nums });
  const body =
    cards([
      ['বর্তমান ব্যালেন্স', m(fund.balance), fund.balance < 0 ? 'neg' : 'pos'],
      ['প্রারম্ভিক ব্যালেন্স', m(fund.opening_balance)],
      ['মোট ডিপোজিট', m(fund.total_deposits), 'pos'],
      ['মোট খরচ', m(fund.total_expenses), 'neg'],
      ['মোট ঋণ প্রদান', m(fund.total_loans), 'loan'],
      ['মোট ঋণ ফেরত', m(fund.total_repayments), 'rep'],
      ['বকেয়া ঋণ', m(fund.outstanding), 'out'],
    ]) +
    `<h2>লেজার</h2><div class="note">সারাংশ পুরো ফান্ডের, নিচের তালিকা: ${esc(rangeText(o, nums))}</div>
<table><thead><tr><th>তারিখ</th><th>ধরন ও বিবরণ</th><th>ব্যক্তি</th><th class="num">জমা</th><th class="num">উত্তোলন</th><th class="num">ব্যালেন্স</th></tr></thead><tbody>${rows
      .map((r) => {
        const rev = r.status === 'reversed';
        const cr = r.direction === 'credit' ? m(r.amount) : '';
        const dr = r.direction === 'debit' ? m(r.amount) : '';
        return `<tr class="${rev ? 'rev' : ''}"><td>${esc(formatDateTime(r.occurred_at, nums))}</td><td><b>${esc(typeLabel(r.type))}${rev ? ' (বাতিল)' : ''}</b>${r.description ? `<br><span class="small">${esc(r.description)}</span>` : ''}</td><td>${esc(r.person_name || '')}</td><td class="num pos">${esc(cr)}</td><td class="num neg">${esc(dr)}</td><td class="num"><b>${esc(m(r.running_balance))}</b></td></tr>`;
      })
      .join('')}</tbody></table>`;
  return { title: fund.name, subtitle: `ফান্ড স্টেটমেন্ট • ${fundCategoryLabel(fund.category)}`, body, count: rows.length };
}

async function personStatement(o, nums) {
  if (!o.personId) throw new AppError('REQUIRED', 'ব্যক্তি নির্বাচন করুন।');
  const person = await getPerson(o.personId);
  if (!person) throw new AppError('NOT_FOUND', 'ব্যক্তি পাওয়া যায়নি।');
  const [sum, loans, all] = await Promise.all([
    getPersonSummary(o.personId),
    getPersonLoans(o.personId),
    getPersonLedger(o.personId, { order: 'asc' }),
  ]);
  const rows = all.filter((r) => (!o.from || r.occurred_at >= o.from) && (!o.to || r.occurred_at <= o.to));
  const m = (p) => formatMoney(p, { numerals: nums });
  const dash = (p) => (p ? m(p) : '');
  const phone = person.phone ? (nums === 'bn' ? toBnDigits(person.phone) : person.phone) : '';

  const body =
    cards([
      ['মোট জমা (ফান্ডে)', m(sum.deposited), 'pos'],
      ['মোট ঋণ নিয়েছেন', m(sum.borrowed), 'loan'],
      ['মোট ফেরত দিয়েছেন', m(sum.repaid), 'rep'],
      ['বকেয়া ঋণ', m(sum.outstanding), 'out'],
    ]) +
    (loans.length
      ? `<h2>ঋণসমূহ</h2><table><thead><tr><th>ফান্ড</th><th>তারিখ</th><th class="num">মূলধন</th><th class="num">ফেরত</th><th class="num">বকেয়া</th><th>অবস্থা</th></tr></thead><tbody>${loans
          .map(
            (l) =>
              `<tr class="${l.display_status === 'cancelled' ? 'rev' : ''}"><td>${esc(l.fund_name)}</td><td>${esc(formatDate(l.loan_date, nums))}</td><td class="num loan">${esc(m(l.principal))}</td><td class="num rep">${esc(m(l.repaid))}</td><td class="num out">${esc(m(l.remaining))}</td><td>${esc(loanStatusLabel(l.display_status))}</td></tr>`
          )
          .join('')}</tbody></table>`
      : '') +
    `<h2>লেজার</h2><div class="note">${esc(rangeText(o, nums))}</div>
<table><thead><tr><th>তারিখ</th><th>ফান্ড ও বিবরণ</th><th class="num">জমা</th><th class="num">ঋণ</th><th class="num">ফেরত</th><th class="num">বকেয়া</th></tr></thead><tbody>${rows
      .map((r) => {
        const rev = r.status === 'reversed';
        return `<tr class="${rev ? 'rev' : ''}"><td>${esc(formatDateTime(r.occurred_at, nums))}</td><td><b>${esc(r.fund_name)}</b>${rev ? ' (বাতিল)' : ''}${r.description ? `<br><span class="small">${esc(r.description)}</span>` : ''}</td><td class="num pos">${esc(dash(r.deposit))}</td><td class="num loan">${esc(dash(r.loan))}</td><td class="num rep">${esc(dash(r.repayment))}</td><td class="num out">${esc(m(r.outstanding_after))}</td></tr>`;
      })
      .join('')}</tbody></table>`;
  return { title: person.full_name, subtitle: `ব্যক্তিগত স্টেটমেন্ট${phone ? ` • ${phone}` : ''}`, body, count: rows.length };
}

const MONEY = /^-?\d+\.\d{2}$/;
function cell(v, nums) {
  const s = String(v ?? '');
  if (MONEY.test(s)) {
    const neg = s.startsWith('-');
    const p = parseToPaisa(neg ? s.slice(1) : s);
    return { text: `${neg ? '-' : ''}${formatMoney(p, { numerals: nums, symbol: false })}`, num: true };
  }
  return { text: s, num: false };
}

async function genericStatement(key, o, nums) {
  const { cols, rows, name } = await buildDataset(key, o);
  const shown = rows.slice(0, MAX_ROWS);
  const head = cols.map((c, i) => `<th class="${shown.some((r) => MONEY.test(String(r[i] ?? ''))) ? 'num' : ''}">${esc(c[0])}</th>`).join('');
  const bodyRows = shown
    .map((r) => {
      const rev = r.some((x) => x === 'বাতিল');
      return `<tr class="${rev ? 'rev' : ''}">${r
        .map((v) => {
          const c = cell(v, nums);
          return `<td class="${c.num ? 'num' : ''}">${esc(c.text)}</td>`;
        })
        .join('')}</tr>`;
    })
    .join('');
  const clipped = rows.length > MAX_ROWS ? `<div class="note">মোট ${rows.length}টি সারির মধ্যে প্রথম ${MAX_ROWS}টি দেখানো হলো। সম্পূর্ণ তালিকার জন্য CSV এক্সপোর্ট ব্যবহার করুন।</div>` : '';
  const body = `<div class="note">${esc(rangeText(o, nums))} • মোট ${rows.length}টি সারি</div>${clipped}<table style="font-size:${cols.length > 9 ? 8 : 10}px"><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table>`;
  const title = TITLES[name || key] || 'রিপোর্ট';
  return { title, subtitle: rangeText(o, nums), body, count: rows.length, landscape: cols.length > 6 };
}

export async function runPdfExport(kind, opts = {}, nums = 'bn') {
  let doc;
  if (kind === 'fund_ledger') doc = await fundStatement(opts, nums);
  else if (kind === 'person_ledger') doc = await personStatement(opts, nums);
  else doc = await genericStatement(kind, opts, nums);

  const html = wrap(doc);
  const land = Boolean(doc.landscape);

  let printed;
  try {
    printed = await Print.printToFileAsync({ html, width: land ? 842 : 595, height: land ? 595 : 842 });
  } catch (e) {
    throw new AppError('PRINT', `PDF ইঞ্জিন ব্যর্থ: ${e?.message || String(e)}`);
  }
  const uri = printed?.uri;
  if (!uri) throw new AppError('PRINT', 'PDF ইঞ্জিন কোনো ফাইল দেয়নি।');
  const pages = printed.numberOfPages;

  const stamp = localIso().replace(/[-:T]/g, '');
  const niceName = `fundflow_${kind}_${stamp}.pdf`;

  // Expo Go-র নিজস্ব ফোল্ডারে কপি (না পারলে মূল ফাইলই থাকে, শেয়ারের সময় আবার চেষ্টা হবে)
  let finalUri = uri;
  let copied = false;
  try {
    finalUri = await copyToScopedCache(uri, niceName);
    copied = true;
  } catch (e) {
    finalUri = uri;
  }

  const info = await fileInfo(finalUri);
  const trusted = info.ok || (typeof pages === 'number' && pages >= 1);
  if (!trusted) throw new AppError('WRITE', `PDF ফাইল যাচাই হয়নি। (${info.detail})`);

  const filename = copied ? niceName : decodeURIComponent(uri.split('/').pop() || niceName);
  return { key: kind, filename, uri: finalUri, rows: doc.count, size: info.size || 1024, mime: 'application/pdf', html };
}
