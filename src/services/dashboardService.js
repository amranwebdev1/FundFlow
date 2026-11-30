import { getDb } from '../database/database';
import { listTransactions } from './transactionService';

const MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];

export async function getPeriodStats(from, to) {
  const db = await getDb();
  return db.getFirstAsync(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount END), 0) AS deposits,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expenses,
       COALESCE(SUM(CASE WHEN type = 'loan_disbursement' THEN amount END), 0) AS loans,
       COALESCE(SUM(CASE WHEN type = 'loan_repayment' THEN amount END), 0) AS repayments
     FROM transactions
     WHERE status = 'active' AND occurred_at >= ? AND occurred_at <= ?`,
    [from, to]
  );
}

// শেষ n মাসের জমা ও খরচ (ফাঁকা মাসে শূন্য)
export async function getMonthlySeries(n = 6) {
  const now = new Date();
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: MONTHS[d.getMonth()],
      deposits: 0,
      expenses: 0,
    });
  }
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT substr(occurred_at, 1, 7) AS ym,
       COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount END), 0) AS deposits,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expenses
     FROM transactions
     WHERE status = 'active' AND substr(occurred_at, 1, 7) >= ?
     GROUP BY ym`,
    [months[0].key]
  );
  for (const r of rows) {
    const m = months.find((x) => x.key === r.ym);
    if (m) { m.deposits = r.deposits; m.expenses = r.expenses; }
  }
  return months;
}

export const getRecentTransactions = (limit = 5) =>
  listTransactions({ status: 'active', limit });

// ঋণ ফেরতের অগ্রগতি (বাতিল ঋণ বাদ)
export async function getLoanProgress() {
  const db = await getDb();
  return db.getFirstAsync(`
    SELECT COALESCE(SUM(l.principal), 0) AS principal,
           COALESCE(SUM(COALESCE(r.paid, 0)), 0) AS repaid,
           COALESCE(SUM(CASE WHEN l.principal > COALESCE(r.paid, 0) THEN 1 ELSE 0 END), 0) AS open_count
    FROM loans l
    LEFT JOIN (
      SELECT loan_id, SUM(amount) AS paid FROM repayments
      WHERE status = 'active' GROUP BY loan_id
    ) r ON r.loan_id = l.id
    WHERE l.status <> 'cancelled'`);
}

// বকেয়া অনুযায়ী শীর্ষ ঋণগ্রহীতা
export async function getTopBorrowers(limit = 5) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT p.id, p.full_name,
            SUM(l.principal - COALESCE(r.paid, 0)) AS outstanding
     FROM loans l
     JOIN people p ON p.id = l.person_id
     LEFT JOIN (
       SELECT loan_id, SUM(amount) AS paid FROM repayments
       WHERE status = 'active' GROUP BY loan_id
     ) r ON r.loan_id = l.id
     WHERE l.status <> 'cancelled'
     GROUP BY p.id
     HAVING outstanding > 0
     ORDER BY outstanding DESC
     LIMIT ?`,
    [limit]
  );
}
