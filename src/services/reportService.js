import { getDb } from '../database/database';
import { getAllFundBalances } from './ledgerService';
import { listLoans } from './loanService';
import { listTransfers } from './transferService';
import { listTransactions } from './transactionService';
import { todayStr } from '../utils/date';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function parseDay(s) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

// "সব সময়" (0000..9999) হলে প্রথম ও শেষ লেনদেনের তারিখে নামিয়ে আনা (শুধু চার্টের জন্য)
async function resolveRange(db, from, to) {
  let f = from;
  let t = to;
  const end = `${todayStr()}T23:59:59`;
  if (f < '1900') {
    const r = await db.getFirstAsync(`SELECT MIN(occurred_at) AS m FROM transactions WHERE status = 'active'`);
    f = r?.m || `${todayStr()}T00:00:00`;
  }
  if (t > '9000') {
    const r = await db.getFirstAsync(`SELECT MAX(occurred_at) AS m FROM transactions WHERE status = 'active'`);
    t = r?.m && r.m > end ? r.m : end;
  }
  return { from: f, to: t };
}

function bucketKeys(rng, gran) {
  const keys = [];
  const a = parseDay(rng.from);
  const b = parseDay(rng.to);
  if (gran === 'day') {
    for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) keys.push(ymd(d));
  } else if (gran === 'month') {
    for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= b; d.setMonth(d.getMonth() + 1)) {
      keys.push(ymd(d).slice(0, 7));
    }
  } else {
    for (let y = a.getFullYear(); y <= b.getFullYear(); y++) keys.push(String(y));
  }
  return keys;
}

const fundSql = (fundId, alias = 't') => (fundId ? `AND ${alias}.fund_id = ?` : '');

// ১) সারাংশ (দৈনিক/সাপ্তাহিক/মাসিক/বার্ষিক/কাস্টম)
export async function getSummaryReport(from, to, { fundId = null } = {}) {
  const db = await getDb();
  const rng = await resolveRange(db, from, to);
  const fp = fundId ? [fundId] : [];

  const totals = await db.getFirstAsync(
    `SELECT
       COALESCE(SUM(CASE WHEN t.type = 'deposit' THEN t.amount END), 0) AS deposits,
       COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount END), 0) AS expenses,
       COALESCE(SUM(CASE WHEN t.type = 'loan_disbursement' THEN t.amount END), 0) AS loans,
       COALESCE(SUM(CASE WHEN t.type = 'loan_repayment' THEN t.amount END), 0) AS repayments
     FROM transactions t
     WHERE t.status = 'active' AND t.occurred_at >= ? AND t.occurred_at <= ? ${fundSql(fundId)}`,
    [from, to, ...fp]
  );
  const transfers = await db.getFirstAsync(
    `SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM transfers
     WHERE status = 'active' AND occurred_at >= ? AND occurred_at <= ?
     ${fundId ? 'AND (from_fund_id = ? OR to_fund_id = ?)' : ''}`,
    [from, to, ...(fundId ? [fundId, fundId] : [])]
  );

  const days = Math.round((parseDay(rng.to) - parseDay(rng.from)) / 86400000) + 1;
  const gran = days <= 31 ? 'day' : days <= 1100 ? 'month' : 'year';
  const len = gran === 'day' ? 10 : gran === 'month' ? 7 : 4;
  const rows = await db.getAllAsync(
    `SELECT substr(t.occurred_at, 1, ${len}) AS k,
       COALESCE(SUM(CASE WHEN t.type = 'deposit' THEN t.amount END), 0) AS deposits,
       COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount END), 0) AS expenses
     FROM transactions t
     WHERE t.status = 'active' AND t.occurred_at >= ? AND t.occurred_at <= ? ${fundSql(fundId)}
     GROUP BY k`,
    [rng.from, rng.to, ...fp]
  );
  const map = new Map(rows.map((r) => [r.k, r]));
  const series = bucketKeys(rng, gran).map((key) => ({
    key,
    deposits: map.get(key)?.deposits || 0,
    expenses: map.get(key)?.expenses || 0,
  }));

  return {
    range: rng,
    gran,
    series,
    transfers,
    totals: { ...totals, net: totals.deposits - totals.expenses },
  };
}

// ২) ফান্ডভিত্তিক
export async function getFundwiseReport(from, to) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT f.id, f.name, f.status,
       COALESCE(SUM(CASE WHEN t.type = 'deposit' THEN t.amount END), 0) AS deposits,
       COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount END), 0) AS expenses,
       COALESCE(SUM(CASE WHEN t.type = 'loan_disbursement' THEN t.amount END), 0) AS loans,
       COALESCE(SUM(CASE WHEN t.type = 'loan_repayment' THEN t.amount END), 0) AS repayments,
       COALESCE(SUM(CASE WHEN t.type = 'transfer_in' THEN t.amount END), 0) AS transfer_in,
       COALESCE(SUM(CASE WHEN t.type = 'transfer_out' THEN t.amount END), 0) AS transfer_out
     FROM funds f
     LEFT JOIN transactions t ON t.fund_id = f.id AND t.status = 'active'
       AND t.occurred_at >= ? AND t.occurred_at <= ?
     GROUP BY f.id ORDER BY f.created_at`,
    [from, to]
  );
  const bal = new Map((await getAllFundBalances()).map((b) => [b.id, b.balance]));
  return rows.map((r) => ({ ...r, balance: bal.get(r.id) ?? 0 }));
}

// ৩) ব্যক্তিভিত্তিক (বকেয়া সবসময় বর্তমান)
export async function getPersonwiseReport(from, to, { fundId = null } = {}) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT p.id, p.full_name,
       COALESCE(SUM(CASE WHEN t.type = 'deposit' THEN t.amount END), 0) AS deposits,
       COALESCE(SUM(CASE WHEN t.type = 'loan_disbursement' THEN t.amount END), 0) AS loans,
       COALESCE(SUM(CASE WHEN t.type = 'loan_repayment' THEN t.amount END), 0) AS repayments,
       COALESCE((
         SELECT SUM(l.principal - COALESCE(
           (SELECT SUM(r.amount) FROM repayments r WHERE r.loan_id = l.id AND r.status = 'active'), 0))
         FROM loans l WHERE l.person_id = p.id AND l.status <> 'cancelled'
       ), 0) AS outstanding
     FROM people p
     JOIN transactions t ON t.person_id = p.id AND t.status = 'active'
       AND t.type IN ('deposit', 'loan_disbursement', 'loan_repayment')
       AND t.occurred_at >= ? AND t.occurred_at <= ? ${fundSql(fundId)}
     GROUP BY p.id
     ORDER BY (deposits + loans + repayments) DESC`,
    [from, to, ...(fundId ? [fundId] : [])]
  );
}

// ৪) খরচের ক্যাটেগরি
export async function getCategoryReport(from, to, { fundId = null } = {}) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT c.id, c.name_bn AS name, SUM(t.amount) AS total, COUNT(*) AS n
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE t.type = 'expense' AND t.status = 'active'
       AND t.occurred_at >= ? AND t.occurred_at <= ? ${fundSql(fundId)}
     GROUP BY c.id ORDER BY total DESC`,
    [from, to, ...(fundId ? [fundId] : [])]
  );
  const total = rows.reduce((s, r) => s + r.total, 0);
  return { total, rows: rows.map((r) => ({ ...r, pct: total ? Math.round((r.total / total) * 100) : 0 })) };
}

// ৫) ডিপোজিট
export async function getDepositReport(from, to, { fundId = null } = {}) {
  const db = await getDb();
  const params = [from, to, ...(fundId ? [fundId] : [])];
  const stats = await db.getFirstAsync(
    `SELECT COUNT(*) AS n, COALESCE(SUM(t.amount), 0) AS total FROM transactions t
     WHERE t.type = 'deposit' AND t.status = 'active'
       AND t.occurred_at >= ? AND t.occurred_at <= ? ${fundSql(fundId)}`,
    params
  );
  const byPerson = await db.getAllAsync(
    `SELECT p.full_name AS name, SUM(t.amount) AS total, COUNT(*) AS n
     FROM transactions t LEFT JOIN people p ON p.id = t.person_id
     WHERE t.type = 'deposit' AND t.status = 'active'
       AND t.occurred_at >= ? AND t.occurred_at <= ? ${fundSql(fundId)}
     GROUP BY t.person_id ORDER BY total DESC LIMIT 10`,
    params
  );
  const entries = await listTransactions({ type: 'deposit', status: 'active', from, to, fundId, limit: 100 });
  return { stats, byPerson, entries };
}

// ৬) ঋণ (এই সময়ে দেওয়া ঋণ)
export async function getLoanReport(from, to, { fundId = null } = {}) {
  const all = await listLoans({ fundId });
  const a = from.slice(0, 10);
  const b = to.slice(0, 10);
  const loans = all.filter((l) => l.loan_date >= a && l.loan_date <= b);
  const live = loans.filter((l) => l.display_status !== 'cancelled');
  return {
    loans,
    stats: {
      count: loans.length,
      cancelled: loans.length - live.length,
      principal: live.reduce((s, l) => s + l.principal, 0),
      repaid: live.reduce((s, l) => s + l.repaid, 0),
      remaining: live.reduce((s, l) => s + l.remaining, 0),
    },
  };
}

// ৭) কিস্তি আদায়
export async function getRepaymentReport(from, to, { fundId = null } = {}) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT r.*, p.full_name AS person_name, f.name AS fund_name
     FROM repayments r
     JOIN people p ON p.id = r.person_id
     JOIN funds f ON f.id = r.fund_id
     WHERE r.status = 'active' AND r.paid_at >= ? AND r.paid_at <= ? ${fundSql(fundId, 'r')}
     ORDER BY r.paid_at DESC, r.created_at DESC`,
    [from, to, ...(fundId ? [fundId] : [])]
  );
  return { rows, total: rows.reduce((s, r) => s + r.amount, 0) };
}

// ৮) বকেয়া ঋণ (বর্তমান অবস্থা, তারিখ ফিল্টার নেই)
export async function getOutstandingReport({ fundId = null } = {}) {
  const all = await listLoans({ fundId });
  const loans = all.filter((l) => l.display_status !== 'cancelled' && l.remaining > 0);
  const map = new Map();
  for (const l of loans) {
    const cur = map.get(l.person_id) || { id: l.person_id, name: l.person_name, total: 0, count: 0 };
    cur.total += l.remaining;
    cur.count += 1;
    map.set(l.person_id, cur);
  }
  const overdue = loans.filter((l) => l.display_status === 'overdue');
  return {
    loans,
    byPerson: Array.from(map.values()).sort((x, y) => y.total - x.total),
    total: loans.reduce((s, l) => s + l.remaining, 0),
    overdueTotal: overdue.reduce((s, l) => s + l.remaining, 0),
    overdueCount: overdue.length,
  };
}

// ৯) ফান্ড ট্রান্সফার (আয়-ব্যয়ে ধরা হয় না)
export async function getTransferReport(from, to, { fundId = null } = {}) {
  const rows = await listTransfers({ fundId, status: 'active', from, to });
  const flow = new Map();
  const slot = (id, name) => {
    if (!flow.has(id)) flow.set(id, { id, name, in: 0, out: 0 });
    return flow.get(id);
  };
  for (const t of rows) {
    slot(t.from_fund_id, t.from_name).out += t.amount;
    slot(t.to_fund_id, t.to_name).in += t.amount;
  }
  return {
    rows,
    total: rows.reduce((s, t) => s + t.amount, 0),
    flow: Array.from(flow.values()).filter((f) => !fundId || f.id === fundId),
  };
}
