import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { copyToScopedCache } from '../utils/fileCopy';
import { getDb } from '../database/database';
import { listFunds } from './fundService';
import { listPeople } from './peopleService';
import { listCategories } from './categoryService';
import { listTransactions } from './transactionService';
import { listLoans } from './loanService';
import { listTransfers } from './transferService';
import { getFundLedger } from './ledgerService';
import { getPersonLedger } from './personLedgerService';
import {
  getCategoryReport, getFundwiseReport, getOutstandingReport, getPersonwiseReport, getSummaryReport,
} from './reportService';
import { typeLabel } from '../constants/typeLabels';
import { paymentMethodLabel } from '../constants/paymentMethods';
import { loanStatusLabel } from '../constants/loanStatus';
import { fundCategoryLabel } from '../constants/fundCategories';
import { dateCell, dtCell, moneyCell as money, toCsv } from '../utils/csv';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';

const SENT_FROM = '0000-01-01T00:00:00';
const SENT_TO = '9999-12-31T23:59:59';

const statusLabel = (s) =>
  s === 'active' ? 'সক্রিয়' : s === 'reversed' ? 'বাতিল' : s === 'archived' ? 'আর্কাইভড' : s || '';

async function fetchAllTx(filters) {
  const out = [];
  const page = 500;
  for (let off = 0; ; off += page) {
    const rows = await listTransactions({ ...filters, order: 'asc', limit: page, offset: off });
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

const TX_COLS = [
  ['লেনদেন আইডি', 'Transaction ID'], ['তারিখ ও সময়', 'Date Time'], ['ধরন', 'Type'], ['ফান্ড', 'Fund'],
  ['ব্যক্তি', 'Person'], ['ক্যাটেগরি', 'Category'], ['বিবরণ', 'Description'], ['পেমেন্ট পদ্ধতি', 'Payment Method'],
  ['জমা/ক্রেডিট', 'Credit'], ['উত্তোলন/ডেবিট', 'Debit'], ['অবস্থা', 'Status'], ['রেফারেন্স আইডি', 'Reference ID'],
  ['ট্রান্সফার আইডি', 'Transfer ID'], ['নোট', 'Notes'], ['তৈরি', 'Created At'], ['সর্বশেষ আপডেট', 'Updated At'],
];

const txRow = (t) => [
  t.id, dtCell(t.occurred_at), typeLabel(t.type), t.fund_name, t.person_name || '', t.category_name_bn || '',
  t.description || '', paymentMethodLabel(t.payment_method),
  t.direction === 'credit' ? money(t.amount) : '', t.direction === 'debit' ? money(t.amount) : '',
  statusLabel(t.status), t.reference_id || '', t.transfer_id || '', t.notes || '', dtCell(t.created_at), dtCell(t.updated_at),
];

const txBuilder = (fixedType) => async (o) => {
  const rows = await fetchAllTx({
    fundId: o.fundId, personId: o.personId, type: fixedType || o.type, categoryId: o.categoryId,
    from: o.from, to: o.to, search: o.search,
  });
  return { cols: TX_COLS, rows: rows.map(txRow) };
};

const LOAN_COLS = [
  ['ঋণ আইডি', 'Loan ID'], ['ঋণগ্রহীতা', 'Borrower'], ['ফান্ড', 'Fund'], ['মূলধন', 'Principal'], ['ফেরত', 'Repaid'],
  ['বকেয়া', 'Outstanding'], ['ঋণের তারিখ', 'Loan Date'], ['মেয়াদ', 'Due Date'], ['অবস্থা', 'Status'],
  ['বিবরণ', 'Description'], ['নোট', 'Notes'], ['তৈরি', 'Created At'],
];

const loanRow = (l) => [
  l.id, l.person_name, l.fund_name, money(l.principal), money(l.repaid), money(l.remaining),
  l.loan_date, l.due_date || '', loanStatusLabel(l.display_status), l.description || '', l.notes || '', dtCell(l.created_at),
];

const REP_COLS = [
  ['কিস্তি আইডি', 'Repayment ID'], ['ঋণ আইডি', 'Loan ID'], ['ব্যক্তি', 'Person'], ['ফান্ড', 'Fund'],
  ['পরিমাণ', 'Amount'], ['তারিখ ও সময়', 'Date Time'], ['পেমেন্ট পদ্ধতি', 'Payment Method'],
  ['অবস্থা', 'Status'], ['নোট', 'Notes'],
];

async function repaymentRows(o) {
  const db = await getDb();
  const where = [];
  const params = [];
  if (o.fundId) { where.push('r.fund_id = ?'); params.push(o.fundId); }
  if (o.personId) { where.push('r.person_id = ?'); params.push(o.personId); }
  if (o.from) { where.push('r.paid_at >= ?'); params.push(o.from); }
  if (o.to) { where.push('r.paid_at <= ?'); params.push(o.to); }
  if (o.onlyActive) where.push(`r.status = 'active'`);
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.getAllAsync(
    `SELECT r.*, p.full_name AS person_name, f.name AS fund_name
     FROM repayments r JOIN people p ON p.id = r.person_id JOIN funds f ON f.id = r.fund_id
     ${clause} ORDER BY r.paid_at ASC, r.created_at ASC`,
    params
  );
  return rows.map((r) => [
    r.id, r.loan_id, r.person_name, r.fund_name, money(r.amount), dtCell(r.paid_at),
    paymentMethodLabel(r.payment_method), statusLabel(r.status), r.notes || '',
  ]);
}

const TRF_COLS = [
  ['ট্রান্সফার আইডি', 'Transfer ID'], ['তারিখ ও সময়', 'Date Time'], ['উৎস ফান্ড', 'From Fund'],
  ['গন্তব্য ফান্ড', 'To Fund'], ['পরিমাণ', 'Amount'], ['অবস্থা', 'Status'], ['নোট', 'Notes'], ['তৈরি', 'Created At'],
];

async function transferRows(o) {
  const list = await listTransfers({ fundId: o.fundId, from: o.from, to: o.to, status: o.onlyActive ? 'active' : null });
  return list
    .slice()
    .reverse()
    .map((t) => [t.id, dtCell(t.occurred_at), t.from_name, t.to_name, money(t.amount), statusLabel(t.status), t.note || '', dtCell(t.created_at)]);
}

const inLoanRange = (loans, o) => {
  const a = o.from ? o.from.slice(0, 10) : null;
  const b = o.to ? o.to.slice(0, 10) : null;
  return loans.filter((l) => (!a || l.loan_date >= a) && (!b || l.loan_date <= b));
};

const BUILDERS = {
  async funds() {
    const list = await listFunds({ status: 'all' });
    return {
      cols: [
        ['ফান্ড আইডি', 'Fund ID'], ['ফান্ডের নাম', 'Fund Name'], ['ক্যাটেগরি', 'Category'], ['বিবরণ', 'Description'],
        ['অবস্থা', 'Status'], ['প্রারম্ভিক ব্যালেন্স', 'Opening Balance'], ['বর্তমান ব্যালেন্স', 'Current Balance'],
        ['মোট ডিপোজিট', 'Total Deposits'], ['মোট খরচ', 'Total Expenses'], ['মোট ঋণ প্রদান', 'Total Loans Given'],
        ['মোট ঋণ ফেরত', 'Total Repayments'], ['বকেয়া ঋণ', 'Outstanding Loans'], ['তৈরির তারিখ', 'Created At'],
      ],
      rows: list.map((f) => [
        f.id, f.name, fundCategoryLabel(f.category), f.description || '', statusLabel(f.status),
        money(f.opening_balance), money(f.balance), money(f.total_deposits), money(f.total_expenses),
        money(f.total_loans), money(f.total_repayments), money(f.outstanding), dtCell(f.created_at),
      ]),
    };
  },

  async people() {
    const list = await listPeople({ status: 'all' });
    return {
      cols: [
        ['ব্যক্তি আইডি', 'Person ID'], ['পূর্ণ নাম', 'Full Name'], ['মোবাইল', 'Phone'], ['হোয়াটসঅ্যাপ', 'WhatsApp'],
        ['ইমেইল', 'Email'], ['ঠিকানা', 'Address'], ['নোট', 'Notes'], ['অবস্থা', 'Status'],
        ['বকেয়া ঋণ', 'Outstanding Loan'], ['তৈরির তারিখ', 'Created At'],
      ],
      rows: list.map((p) => [
        p.id, p.full_name, p.phone || '', p.whatsapp || '', p.email || '', p.address || '', p.notes || '',
        statusLabel(p.status), money(p.outstanding), dtCell(p.created_at),
      ]),
    };
  },

  transactions: txBuilder(null),
  expenses: txBuilder('expense'),
  deposits: txBuilder('deposit'),

  async fund_ledger(o) {
    if (!o.fundId) throw new AppError('REQUIRED', 'ফান্ড নির্বাচন করুন।');
    let rows = await getFundLedger(o.fundId, { order: 'asc' });
    rows = rows.filter((r) =>
      r.id === 'opening'
        ? !o.from
        : (!o.from || r.occurred_at >= o.from) && (!o.to || r.occurred_at <= o.to)
    );
    return {
      cols: [
        ['লেনদেন আইডি', 'Transaction ID'], ['তারিখ ও সময়', 'Date Time'], ['ধরন', 'Type'], ['বিবরণ', 'Description'],
        ['ব্যক্তি', 'Person'], ['জমা/ক্রেডিট', 'Credit'], ['উত্তোলন/ডেবিট', 'Debit'],
        ['রানিং ব্যালেন্স', 'Running Balance'], ['অবস্থা', 'Status'], ['নোট', 'Notes'],
      ],
      rows: rows.map((r) => [
        r.id, dtCell(r.occurred_at), typeLabel(r.type), r.description || '', r.person_name || '',
        r.direction === 'credit' ? money(r.amount) : '', r.direction === 'debit' ? money(r.amount) : '',
        money(r.running_balance), statusLabel(r.status), r.notes || '',
      ]),
    };
  },

  async person_ledger(o) {
    if (!o.personId) throw new AppError('REQUIRED', 'ব্যক্তি নির্বাচন করুন।');
    let rows = await getPersonLedger(o.personId, { order: 'asc' });
    rows = rows.filter((r) => (!o.from || r.occurred_at >= o.from) && (!o.to || r.occurred_at <= o.to));
    return {
      cols: [
        ['লেনদেন আইডি', 'Transaction ID'], ['তারিখ ও সময়', 'Date Time'], ['ফান্ড', 'Fund'], ['ধরন', 'Type'],
        ['বিবরণ', 'Description'], ['জমা', 'Deposit'], ['ঋণ', 'Loan'], ['ফেরত', 'Repayment'],
        ['বকেয়া (এই এন্ট্রির পর)', 'Outstanding After'], ['অবস্থা', 'Status'],
      ],
      rows: rows.map((r) => [
        r.id, dtCell(r.occurred_at), r.fund_name, typeLabel(r.type), r.description || '',
        r.deposit ? money(r.deposit) : '', r.loan ? money(r.loan) : '', r.repayment ? money(r.repayment) : '',
        money(r.outstanding_after), statusLabel(r.status),
      ]),
    };
  },

  async loans(o) {
    const all = await listLoans({ fundId: o.fundId, personId: o.personId });
    return { cols: LOAN_COLS, rows: inLoanRange(all, o).map(loanRow) };
  },

  async repayments(o) {
    return { cols: REP_COLS, rows: await repaymentRows(o) };
  },

  async transfers(o) {
    return { cols: TRF_COLS, rows: await transferRows(o) };
  },

  async categories() {
    const list = await listCategories();
    return {
      cols: [['ক্যাটেগরি আইডি', 'Category ID'], ['নাম (বাংলা)', 'Name (Bangla)'], ['Name (English)', 'Name (English)'], ['ধরন', 'Type'], ['ডিফল্ট', 'Default']],
      rows: list.map((c) => [c.id, c.name_bn, c.name_en, c.type === 'expense' ? 'খরচ' : c.type, c.is_default ? 'হ্যাঁ' : 'না']),
    };
  },

  async report(o) {
    const kind = o.reportKind;
    if (!kind) throw new AppError('REQUIRED', 'রিপোর্টের ধরন নির্বাচন করুন।');
    const from = o.from || SENT_FROM;
    const to = o.to || SENT_TO;
    const opt = { fundId: o.fundId || null };

    switch (kind) {
      case 'summary': {
        const d = await getSummaryReport(from, to, opt);
        const rows = d.series.map((s) => [s.key, money(s.deposits), money(s.expenses), money(s.deposits - s.expenses)]);
        rows.push(['মোট', money(d.totals.deposits), money(d.totals.expenses), money(d.totals.net)]);
        return {
          name: 'report_summary',
          cols: [['পিরিয়ড', 'Period'], ['ডিপোজিট', 'Deposits'], ['খরচ', 'Expenses'], ['নিট', 'Net']],
          rows,
        };
      }
      case 'fund': {
        const d = await getFundwiseReport(from, to);
        return {
          name: 'report_fund',
          cols: [
            ['ফান্ড', 'Fund'], ['ডিপোজিট', 'Deposits'], ['খরচ', 'Expenses'], ['ঋণ প্রদান', 'Loans Given'],
            ['ঋণ ফেরত', 'Repayments'], ['ট্রান্সফার প্রাপ্তি', 'Transfer In'], ['ট্রান্সফার প্রদান', 'Transfer Out'],
            ['বর্তমান ব্যালেন্স', 'Current Balance'],
          ],
          rows: d.map((r) => [r.name, money(r.deposits), money(r.expenses), money(r.loans), money(r.repayments), money(r.transfer_in), money(r.transfer_out), money(r.balance)]),
        };
      }
      case 'person': {
        const d = await getPersonwiseReport(from, to, opt);
        return {
          name: 'report_person',
          cols: [['ব্যক্তি', 'Person'], ['জমা', 'Deposits'], ['ঋণ নিয়েছেন', 'Borrowed'], ['ফেরত দিয়েছেন', 'Repaid'], ['বর্তমান বকেয়া', 'Current Outstanding']],
          rows: d.map((r) => [r.full_name, money(r.deposits), money(r.loans), money(r.repayments), money(r.outstanding)]),
        };
      }
      case 'category': {
        const d = await getCategoryReport(from, to, opt);
        return {
          name: 'report_category',
          cols: [['ক্যাটেগরি', 'Category'], ['খরচের সংখ্যা', 'Count'], ['মোট খরচ', 'Total'], ['শতাংশ', 'Percent']],
          rows: d.rows.map((r) => [r.name, r.n, money(r.total), r.pct]),
        };
      }
      case 'outstanding': {
        const d = await getOutstandingReport(opt);
        return {
          name: 'report_outstanding',
          cols: [
            ['ঋণ আইডি', 'Loan ID'], ['ঋণগ্রহীতা', 'Borrower'], ['ফান্ড', 'Fund'], ['মূলধন', 'Principal'],
            ['ফেরত', 'Repaid'], ['বকেয়া', 'Outstanding'], ['মেয়াদ', 'Due Date'], ['অবস্থা', 'Status'],
          ],
          rows: d.loans.map((l) => [l.id, l.person_name, l.fund_name, money(l.principal), money(l.repaid), money(l.remaining), l.due_date || '', loanStatusLabel(l.display_status)]),
        };
      }
      case 'deposit': {
        const r = await txBuilder('deposit')({ ...o, from: o.from, to: o.to });
        return { name: 'report_deposit', ...r, rows: r.rows.filter((x) => x[10] === 'সক্রিয়') };
      }
      case 'loan': {
        const all = await listLoans({ fundId: o.fundId });
        return { name: 'report_loan', cols: LOAN_COLS, rows: inLoanRange(all, { from, to }).map(loanRow) };
      }
      case 'repayment':
        return { name: 'report_repayment', cols: REP_COLS, rows: await repaymentRows({ ...o, onlyActive: true }) };
      case 'transfer':
        return { name: 'report_transfer', cols: TRF_COLS, rows: await transferRows({ ...o, onlyActive: true }) };
      default:
        throw new AppError('UNKNOWN', 'অজানা রিপোর্ট।');
    }
  },
};

export const DATASET_KEYS = Object.keys(BUILDERS);

// exists/size কোনো সংস্করণে প্রপার্টি, কোনোটিতে ফাংশন: দুটোই সামলানো
async function probe(file, prop) {
  const v = file[prop];
  return typeof v === 'function' ? await file[prop]() : v;
}

async function verifyWritten(file, csv) {
  const notes = [];
  let exists;
  let size;
  let text;
  try { exists = await probe(file, 'exists'); } catch (e) { notes.push(`exists: ${e.message}`); }
  try { size = await probe(file, 'size'); } catch (e) { notes.push(`size: ${e.message}`); }
  try { text = await file.text(); } catch (e) { notes.push(`text: ${e.message}`); }
  notes.unshift(`exists=${String(exists)}, size=${String(size)}, text=${typeof text === 'string' ? text.length : typeof text}`);

  const readOk = typeof text === 'string' && text.length > 0 && text.length >= csv.length - 1;
  const sizeOk = exists === true && typeof size === 'number' && size > 0;
  return { ok: readOk || sizeOk, size: sizeOk ? size : csv.length, detail: notes.join('; ') };
}


export async function runExport(key, opts = {}, lang = 'bn') {
  const build = BUILDERS[key];
  if (!build) throw new AppError('UNKNOWN', 'অজানা ডেটাসেট।');
  const { cols, rows, name } = await build(opts);
  const csv = toCsv(cols.map((c) => (lang === 'en' ? c[1] : c[0])), rows);

  const stamp = localIso().replace(/[-:T]/g, '');
  const filename = `fundflow_${name || key}_${stamp}.csv`;
  const file = new File(Paths.cache, filename);
  try {
    if (await probe(file, 'exists')) await file.delete();
  } catch (e) {
    // পুরনো ফাইল মোছা না গেলেও নতুন লেখা চলবে
  }
  await file.create();
  await file.write(csv);

  const check = await verifyWritten(file, csv);
  if (!check.ok) throw new AppError('WRITE', `ফাইল তৈরি করা যায়নি। (${check.detail})`);
  return { key, filename, uri: file.uri, rows: rows.length, size: check.size };
}

export async function shareCsv(result) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new AppError('NO_SHARE', `এই ডিভাইসে শেয়ার সুবিধা নেই। ফাইল: ${result.filename}`);
  }
  const mime = result.mime || 'text/csv';
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'application/json' ? 'json' : 'csv';
  const options = {
    mimeType: mime,
    dialogTitle: 'ফাইল শেয়ার করুন',
    UTI: mime === 'application/pdf' ? 'com.adobe.pdf' : mime === 'image/png' ? 'public.png' : mime === 'application/json' ? 'public.json' : 'public.comma-separated-values-text',
  };

  // ধাপ ১: সরাসরি শেয়ার
  let firstError = null;
  try {
    await Sharing.shareAsync(result.uri, options);
    return;
  } catch (e) {
    firstError = e;
  }

  // ধাপ ২: অ্যাপের নিজস্ব ফোল্ডারে কপি করে শেয়ার
  let secondError = null;
  try {
    const copy = await copyToScopedCache(result.uri, `share_${Date.now()}.${ext}`);
    await Sharing.shareAsync(copy, { mimeType: mime });
    return;
  } catch (e) {
    secondError = e;
  }

  // ধাপ ৩ (শুধু PDF): সিস্টেমের প্রিন্ট ডায়ালগ, সেখান থেকে "PDF হিসেবে সংরক্ষণ"
  if (mime === 'application/pdf' && result.html) {
    try {
      await Print.printAsync({ html: result.html });
      return;
    } catch (e) {
      if (/did not complete|cancel/i.test(String(e?.message))) return;
    }
  }

  throw new AppError(
    'SHARE',
    `শেয়ার ব্যর্থ: ${firstError?.message || String(firstError)}\n\nকপি করে চেষ্টা: ${secondError?.message || String(secondError)}\n\nuri: ${result.uri}\nmime: ${mime}`
  );
}

export async function buildDataset(key, opts = {}) {
  const build = BUILDERS[key];
  if (!build) throw new AppError('UNKNOWN', 'অজানা ডেটাসেট।');
  return build(opts);
}
