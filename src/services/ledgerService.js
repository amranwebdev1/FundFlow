import { getDb } from '../database/database';

const BALANCE_SQL = `
  SELECT f.id, f.name, f.opening_balance AS opening,
    f.opening_balance + COALESCE(SUM(
      CASE WHEN t.direction = 'credit' THEN t.amount ELSE -t.amount END
    ), 0) AS balance
  FROM funds f
  LEFT JOIN transactions t ON t.fund_id = f.id AND t.status = 'active'
  GROUP BY f.id
  ORDER BY f.created_at`;

export async function getAllFundBalances() {
  const db = await getDb();
  return db.getAllAsync(BALANCE_SQL);
}

export async function getFundBalance(fundId) {
  const rows = await getAllFundBalances();
  const row = rows.find((r) => r.id === fundId);
  return row ? row.balance : 0;
}

export async function getTotalCash() {
  const rows = await getAllFundBalances();
  return rows.reduce((sum, r) => sum + r.balance, 0);
}

// বকেয়া = মূলধন − বৈধ কিস্তি (বাতিল ঋণ বাদ)
export async function getTotalOutstandingLoans() {
  const db = await getDb();
  const row = await db.getFirstAsync(`
    SELECT COALESCE(SUM(l.principal - COALESCE(r.paid, 0)), 0) AS outstanding
    FROM loans l
    LEFT JOIN (
      SELECT loan_id, SUM(amount) AS paid FROM repayments
      WHERE status = 'active' GROUP BY loan_id
    ) r ON r.loan_id = l.id
    WHERE l.status <> 'cancelled'`);
  return row.outstanding;
}

export async function getDashboardTotals() {
  const [cash, outstanding] = await Promise.all([getTotalCash(), getTotalOutstandingLoans()]);
  return { cash, outstanding, assets: cash + outstanding };
}

// রানিং ব্যালেন্সসহ ফান্ড লেজার। বাতিল এন্ট্রি দেখায়, কিন্তু হিসাবে ধরে না।
export async function getFundLedger(fundId, { order = 'asc' } = {}) {
  const db = await getDb();
  const fund = await db.getFirstAsync('SELECT * FROM funds WHERE id = ?', [fundId]);
  if (!fund) return [];
  const entries = await db.getAllAsync(
    `SELECT t.*, p.full_name AS person_name FROM transactions t
     LEFT JOIN people p ON p.id = t.person_id
     WHERE t.fund_id = ? ORDER BY t.occurred_at ASC, t.created_at ASC, t.id ASC`,
    [fundId]
  );
  let running = fund.opening_balance;
  const rows = [
    {
      id: 'opening',
      type: 'opening_balance',
      direction: 'credit',
      amount: fund.opening_balance,
      occurred_at: fund.created_at,
      status: 'active',
      running_balance: running,
    },
  ];
  for (const e of entries) {
    if (e.status === 'active') running += e.direction === 'credit' ? e.amount : -e.amount;
    rows.push({ ...e, running_balance: running });
  }
  return order === 'desc' ? rows.reverse() : rows;
}
