import { getDb } from '../database/database';
import { deriveLoanStatus } from '../utils/loan';
import { todayStr } from '../utils/date';

const LEDGER_TYPES = ['deposit', 'loan_disbursement', 'loan_repayment'];

export async function getPersonSummary(personId) {
  const db = await getDb();
  const dep = await db.getFirstAsync(
    `SELECT COALESCE(SUM(amount), 0) AS v FROM transactions
     WHERE person_id = ? AND type = 'deposit' AND status = 'active'`,
    [personId]
  );
  const loans = await db.getFirstAsync(
    `SELECT COALESCE(SUM(principal), 0) AS v FROM loans
     WHERE person_id = ? AND status <> 'cancelled'`,
    [personId]
  );
  const rep = await db.getFirstAsync(
    `SELECT COALESCE(SUM(r.amount), 0) AS v FROM repayments r
     JOIN loans l ON l.id = r.loan_id
     WHERE l.person_id = ? AND r.status = 'active' AND l.status <> 'cancelled'`,
    [personId]
  );
  return {
    deposited: dep.v,
    borrowed: loans.v,
    repaid: rep.v,
    outstanding: loans.v - rep.v,
  };
}

// প্রতিটি ঋণ আলাদা, ফান্ডের নামসহ
export async function getPersonLoans(personId) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT l.*, f.name AS fund_name,
       COALESCE((SELECT SUM(r.amount) FROM repayments r
                 WHERE r.loan_id = l.id AND r.status = 'active'), 0) AS repaid
     FROM loans l JOIN funds f ON f.id = l.fund_id
     WHERE l.person_id = ?
     ORDER BY l.loan_date DESC, l.created_at DESC`,
    [personId]
  );
  const today = todayStr();
  return rows.map((l) => ({
    ...l,
    remaining: l.status === 'cancelled' ? 0 : l.principal - l.repaid,
    display_status: deriveLoanStatus(l, today),
  }));
}

// ফান্ডভিত্তিক জমা, ঋণ, ফেরত ও বকেয়া
export async function getPersonFundBreakdown(personId) {
  const db = await getDb();
  const deposits = await db.getAllAsync(
    `SELECT t.fund_id, f.name AS fund_name, SUM(t.amount) AS deposited
     FROM transactions t JOIN funds f ON f.id = t.fund_id
     WHERE t.person_id = ? AND t.type = 'deposit' AND t.status = 'active'
     GROUP BY t.fund_id`,
    [personId]
  );
  const loans = await getPersonLoans(personId);

  const map = new Map();
  const slot = (fundId, name) => {
    if (!map.has(fundId)) {
      map.set(fundId, { fund_id: fundId, fund_name: name, deposited: 0, borrowed: 0, repaid: 0, outstanding: 0 });
    }
    return map.get(fundId);
  };
  for (const d of deposits) slot(d.fund_id, d.fund_name).deposited += d.deposited;
  for (const l of loans) {
    if (l.status === 'cancelled') continue;
    const s = slot(l.fund_id, l.fund_name);
    s.borrowed += l.principal;
    s.repaid += l.repaid;
    s.outstanding += l.principal - l.repaid;
  }
  return Array.from(map.values());
}

// সব ফান্ড মিলিয়ে সময়ক্রমে লেজার। বকেয়া হিসাব হয় পুরো ইতিহাস ধরে।
export async function getPersonLedger(personId, { order = 'desc' } = {}) {
  const db = await getDb();
  const entries = await db.getAllAsync(
    `SELECT t.*, f.name AS fund_name FROM transactions t
     JOIN funds f ON f.id = t.fund_id
     WHERE t.person_id = ? AND t.type IN (${LEDGER_TYPES.map(() => '?').join(',')})
     ORDER BY t.occurred_at ASC, t.created_at ASC, t.id ASC`,
    [personId, ...LEDGER_TYPES]
  );
  let outstanding = 0;
  const rows = entries.map((e) => {
    const active = e.status === 'active';
    if (active && e.type === 'loan_disbursement') outstanding += e.amount;
    if (active && e.type === 'loan_repayment') outstanding -= e.amount;
    return {
      id: e.id,
      type: e.type,
      status: e.status,
      occurred_at: e.occurred_at,
      fund_name: e.fund_name,
      description: e.description,
      deposit: e.type === 'deposit' ? e.amount : 0,
      loan: e.type === 'loan_disbursement' ? e.amount : 0,
      repayment: e.type === 'loan_repayment' ? e.amount : 0,
      outstanding_after: outstanding,
    };
  });
  return order === 'desc' ? rows.reverse() : rows;
}
