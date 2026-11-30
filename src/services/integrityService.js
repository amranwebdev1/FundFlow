import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { readSetting } from '../database/repositories/settingsRepo';
import { getAllFundBalances, getFundLedger, getTotalCash } from './ledgerService';
import { localIso } from '../utils/date';

const list = (rows, key = 'id') =>
  rows.slice(0, 5).map((r) => r[key]).join(', ') + (rows.length > 5 ? ` … (মোট ${rows.length}টি)` : '');

const SUMS = (extra = '') => `
  COALESCE(SUM(CASE WHEN r.status = 'active' THEN r.amount END), 0) AS paid ${extra}`;

function expectedLoanStatus(principal, paid) {
  if (principal - paid <= 0) return 'fully_repaid';
  return paid > 0 ? 'partially_repaid' : 'active';
}

async function loanRows(db) {
  return db.getAllAsync(
    `SELECT l.id, l.status, l.principal, ${SUMS()}
     FROM loans l LEFT JOIN repayments r ON r.loan_id = l.id GROUP BY l.id`
  );
}

export async function runIntegrityChecks() {
  const db = await getDb();
  const checks = [];
  const run = async (id, title, fn) => {
    try {
      const r = await fn();
      checks.push({ id, title, status: r.status, detail: r.detail || '', fix: r.fix || null });
    } catch (e) {
      checks.push({ id, title, status: 'warn', detail: `যাচাই চালানো যায়নি: ${e?.message || e}`, fix: null });
    }
  };
  const ok = () => ({ status: 'ok' });
  const bad = (rows, text, key) => (rows.length ? { status: 'fail', detail: `${text}: ${list(rows, key)}` } : ok());

  await run('sqlite', 'ডাটাবেস ফাইলের অখণ্ডতা', async () => {
    const r = await db.getAllAsync('PRAGMA integrity_check');
    const v = r[0] ? String(Object.values(r[0])[0]) : 'ok';
    return v === 'ok' ? ok() : { status: 'fail', detail: v };
  });

  await run('fk', 'সংযোগ (ফান্ড, ব্যক্তি, ঋণের লিংক) অক্ষত', async () => {
    const r = await db.getAllAsync('PRAGMA foreign_key_check');
    return r.length ? { status: 'fail', detail: `${r.length}টি ভাঙা সংযোগ` } : ok();
  });

  await run('fund_balance', 'প্রতিটি ফান্ডের ব্যালেন্স = প্রারম্ভিক + জমা − খরচ (লেজারের সাথে মিল)', async () => {
    const funds = await db.getAllAsync(
      `SELECT f.id, f.name, f.opening_balance AS o,
         COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.fund_id = f.id AND t.status = 'active' AND t.direction = 'credit'), 0) AS cr,
         COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.fund_id = f.id AND t.status = 'active' AND t.direction = 'debit'), 0) AS dr
       FROM funds f`
    );
    const wrong = [];
    for (const f of funds) {
      const led = await getFundLedger(f.id, { order: 'asc' });
      if (led[led.length - 1]?.running_balance !== f.o + f.cr - f.dr) wrong.push({ id: f.name });
    }
    return bad(wrong, 'অমিল ফান্ড', 'id');
  });

  await run('total_cash', 'মোট নগদ = সব ফান্ডের যোগফল', async () => {
    const r = await db.getFirstAsync(
      `SELECT (SELECT COALESCE(SUM(opening_balance), 0) FROM funds) +
              (SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END), 0)
               FROM transactions WHERE status = 'active') AS v`
    );
    const cash = await getTotalCash();
    return cash === r.v ? ok() : { status: 'fail', detail: 'দুই পদ্ধতির যোগফল মেলেনি।' };
  });

  await run('direction', 'লেনদেনের ধরন ও দিক সঙ্গতিপূর্ণ (জমা=ক্রেডিট, খরচ=ডেবিট)', async () => {
    const r = await db.getAllAsync(
      `SELECT id FROM transactions WHERE
         (type IN ('deposit','loan_repayment','transfer_in') AND direction <> 'credit') OR
         (type IN ('expense','loan_disbursement','transfer_out') AND direction <> 'debit')`
    );
    return bad(r, 'ভুল দিকের লেনদেন');
  });

  await run('transfers', 'প্রতিটি ট্রান্সফারে ঠিক দুটি এন্ট্রি এবং মোট নগদে প্রভাব শূন্য', async () => {
    const rows = await db.getAllAsync(
      `SELECT tr.id, tr.status,
         (SELECT COUNT(*) FROM transactions t WHERE t.transfer_id = tr.id AND t.status = 'active' AND t.type = 'transfer_out' AND t.amount = tr.amount AND t.fund_id = tr.from_fund_id) AS outs,
         (SELECT COUNT(*) FROM transactions t WHERE t.transfer_id = tr.id AND t.status = 'active' AND t.type = 'transfer_in' AND t.amount = tr.amount AND t.fund_id = tr.to_fund_id) AS ins,
         (SELECT COUNT(*) FROM transactions t WHERE t.transfer_id = tr.id AND t.status = 'active') AS act
       FROM transfers tr`
    );
    const wrong = rows.filter((t) =>
      t.status === 'active' ? !(t.outs === 1 && t.ins === 1 && t.act === 2) : t.act !== 0
    );
    if (wrong.length) return bad(wrong, 'সমস্যাযুক্ত ট্রান্সফার');
    const net = await db.getFirstAsync(
      `SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END), 0) AS v
       FROM transactions WHERE status = 'active' AND transfer_id IS NOT NULL`
    );
    return net.v === 0 ? ok() : { status: 'fail', detail: 'ট্রান্সফারের এন্ট্রিগুলোর যোগফল শূন্য নয়।' };
  });

  await run('loan_tx', 'প্রতিটি ঋণের টাকা ফান্ডের লেজারে ঠিক একবার (বাতিল ঋণে নেই)', async () => {
    const rows = await db.getAllAsync(
      `SELECT l.id, l.status,
         (SELECT COUNT(*) FROM transactions t WHERE t.reference_id = l.id AND t.type = 'loan_disbursement' AND t.status = 'active'
            AND t.amount = l.principal AND t.fund_id = l.fund_id AND t.person_id = l.person_id) AS good,
         (SELECT COUNT(*) FROM transactions t WHERE t.reference_id = l.id AND t.type = 'loan_disbursement' AND t.status = 'active') AS act
       FROM loans l`
    );
    const wrong = rows.filter((l) => (l.status === 'cancelled' ? l.act !== 0 : !(l.good === 1 && l.act === 1)));
    const orphan = await db.getFirstAsync(
      `SELECT COUNT(*) AS n FROM transactions WHERE type = 'loan_disbursement' AND status = 'active'
         AND (reference_id IS NULL OR reference_id NOT IN (SELECT id FROM loans))`
    );
    if (wrong.length) return bad(wrong, 'সমস্যাযুক্ত ঋণ');
    return orphan.n ? { status: 'fail', detail: `ঋণ ছাড়া ${orphan.n}টি ঋণ-প্রদান এন্ট্রি` } : ok();
  });

  await run('repay_tx', 'প্রতিটি কিস্তি ফান্ডের লেজারে ঠিক একবার (বাতিল কিস্তিতে নেই)', async () => {
    const rows = await db.getAllAsync(
      `SELECT r.id, r.status,
         (SELECT COUNT(*) FROM transactions t WHERE t.reference_id = r.id AND t.type = 'loan_repayment' AND t.status = 'active'
            AND t.amount = r.amount AND t.fund_id = r.fund_id AND t.person_id = r.person_id) AS good,
         (SELECT COUNT(*) FROM transactions t WHERE t.reference_id = r.id AND t.type = 'loan_repayment' AND t.status = 'active') AS act
       FROM repayments r`
    );
    const wrong = rows.filter((r) => (r.status === 'active' ? !(r.good === 1 && r.act === 1) : r.act !== 0));
    const orphan = await db.getFirstAsync(
      `SELECT COUNT(*) AS n FROM transactions WHERE type = 'loan_repayment' AND status = 'active'
         AND (reference_id IS NULL OR reference_id NOT IN (SELECT id FROM repayments))`
    );
    if (wrong.length) return bad(wrong, 'সমস্যাযুক্ত কিস্তি');
    return orphan.n ? { status: 'fail', detail: `কিস্তি ছাড়া ${orphan.n}টি ঋণ-ফেরত এন্ট্রি` } : ok();
  });

  await run('overpaid', 'কিস্তির যোগফল কোনো ঋণের মূলধনের বেশি নয়', async () => {
    const rows = (await loanRows(db)).filter((l) => l.status !== 'cancelled' && l.paid > l.principal);
    return bad(rows, 'বেশি ফেরত পাওয়া ঋণ');
  });

  await run('cancelled_paid', 'বাতিল ঋণে কোনো সক্রিয় কিস্তি নেই', async () => {
    const rows = (await loanRows(db)).filter((l) => l.status === 'cancelled' && l.paid > 0);
    return bad(rows, 'বাতিল ঋণে কিস্তি');
  });

  await run('loan_status', 'ঋণের সংরক্ষিত অবস্থা কিস্তির সাথে মেলে', async () => {
    const wrong = (await loanRows(db)).filter((l) => l.status !== 'cancelled' && l.status !== expectedLoanStatus(l.principal, l.paid));
    return wrong.length
      ? { status: 'warn', detail: `${wrong.length}টি ঋণের অবস্থা পুরনো: ${list(wrong)}`, fix: 'loan_status' }
      : ok();
  });

  await run('negative', 'কোনো ফান্ডের ব্যালেন্স ঋণাত্মক নয়', async () => {
    const neg = (await getAllFundBalances()).filter((f) => f.balance < 0);
    if (!neg.length) return ok();
    const od = (await readSetting(db, 'allow_overdraft')) === '1';
    return { status: 'warn', detail: `${list(neg, 'name')}${od ? ' (ওভারড্রাফট চালু আছে)' : ''}` };
  });

  await run('expense_cat', 'প্রতিটি খরচের ক্যাটেগরি আছে', async () => {
    const r = await db.getFirstAsync(`SELECT COUNT(*) AS n FROM transactions WHERE type = 'expense' AND category_id IS NULL`);
    return r.n ? { status: 'warn', detail: `${r.n}টি খরচে ক্যাটেগরি নেই` } : ok();
  });

  await run('dates', 'সব লেনদেনের তারিখের ফরম্যাট ঠিক', async () => {
    const r = await db.getFirstAsync(
      `SELECT COUNT(*) AS n FROM transactions WHERE length(occurred_at) <> 19 OR substr(occurred_at, 11, 1) <> 'T'`
    );
    return r.n ? { status: 'warn', detail: `${r.n}টি লেনদেনের তারিখ অস্বাভাবিক` } : ok();
  });

  const count = (s) => checks.filter((c) => c.status === s).length;
  return { checks, at: localIso(), ok: count('ok'), warn: count('warn'), fail: count('fail') };
}

// ঋণের সংরক্ষিত অবস্থা কিস্তির হিসাবে ঠিক করা: কোনো টাকার অঙ্ক বদলায় না
export async function repairLoanStatuses() {
  const db = await getDb();
  let fixed = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const rows = await txn.getAllAsync(
      `SELECT l.id, l.status, l.principal, ${SUMS()}
       FROM loans l LEFT JOIN repayments r ON r.loan_id = l.id GROUP BY l.id`
    );
    for (const l of rows) {
      if (l.status === 'cancelled') continue;
      const want = expectedLoanStatus(l.principal, l.paid);
      if (want !== l.status) {
        await txn.runAsync('UPDATE loans SET status = ?, updated_at = ? WHERE id = ?', [want, localIso(), l.id]);
        fixed += 1;
      }
    }
    if (fixed) await writeAudit(txn, 'loan', 'all', 'repair_status', null, { fixed });
  });
  return fixed;
}
