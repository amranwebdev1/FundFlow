import { getDb } from '../database/database';
import { listAudit, writeAudit } from '../database/repositories/auditRepo';
import { TX } from '../constants/transactionTypes';
import { newId } from '../utils/id';
import { dateStrToIso, isValidDateStr, localIso, todayStr } from '../utils/date';
import { AppError } from '../utils/errors';
import { deriveLoanStatus } from '../utils/loan';
import { optionalText, requireAmount } from '../validation';
import { assertUsableFund, balanceOf, overdraftAllowed, overdraftError } from './transactionService';

const LOAN_SELECT = `
SELECT l.*, p.full_name AS person_name, f.name AS fund_name,
  COALESCE((SELECT SUM(r.amount) FROM repayments r
            WHERE r.loan_id = l.id AND r.status = 'active'), 0) AS repaid
FROM loans l
JOIN people p ON p.id = l.person_id
JOIN funds f ON f.id = l.fund_id`;

function decorate(rows) {
  const today = todayStr();
  return rows.map((l) => ({
    ...l,
    remaining: l.status === 'cancelled' ? 0 : l.principal - l.repaid,
    display_status: deriveLoanStatus(l, today),
  }));
}

function parseInterest(v) {
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    throw new AppError('INTEREST', 'সুদের হার ০ থেকে ১০০ এর মধ্যে হতে হবে।');
  }
  return n;
}

export async function listLoans({ search = '', fundId = null, personId = null, status = null } = {}) {
  const db = await getDb();
  const where = [];
  const params = [];
  if (fundId) { where.push('l.fund_id = ?'); params.push(fundId); }
  if (personId) { where.push('l.person_id = ?'); params.push(personId); }
  if (search.trim()) { where.push('p.full_name LIKE ?'); params.push(`%${search.trim()}%`); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.getAllAsync(
    `${LOAN_SELECT} ${clause} ORDER BY l.loan_date DESC, l.created_at DESC`,
    params
  );
  const list = decorate(rows);
  return status ? list.filter((l) => l.display_status === status) : list;
}

export async function getLoan(id) {
  const db = await getDb();
  const row = await db.getFirstAsync(`${LOAN_SELECT} WHERE l.id = ?`, [id]);
  if (!row) return null;
  const [loan] = decorate([row]);
  const repayments = await db.getAllAsync(
    `SELECT r.*, (SELECT t.id FROM transactions t WHERE t.reference_id = r.id AND t.type = 'loan_repayment') AS tx_id
     FROM repayments r WHERE r.loan_id = ? ORDER BY r.paid_at DESC, r.created_at DESC`,
    [id]
  );
  const audit = await listAudit('loan', id);
  const disb = await db.getFirstAsync(
    `SELECT id FROM transactions WHERE reference_id = ? AND type = ?`,
    [id, TX.LOAN_DISBURSEMENT]
  );
  return { ...loan, repayments, audit, disbursement_tx_id: disb?.id || null };
}

export async function createLoan(input) {
  const amount = requireAmount(input.amount, 'ঋণের পরিমাণ');
  const description = optionalText(input.description, 200);
  const notes = optionalText(input.notes, 1000);
  const interest = parseInterest(input.interestRate);
  if (!input.personId) throw new AppError('REQUIRED', 'ঋণগ্রহীতা নির্বাচন করুন।');
  if (!input.fundId) throw new AppError('REQUIRED', 'ফান্ড নির্বাচন করুন।');
  if (!isValidDateStr(input.loanDate)) throw new AppError('DATE', 'ঋণের তারিখ সঠিক নয়।');
  const dueDate = input.dueDate ? input.dueDate : null;
  if (dueDate) {
    if (!isValidDateStr(dueDate)) throw new AppError('DUE_DATE', 'মেয়াদের তারিখ সঠিক নয়।');
    if (dueDate < input.loanDate) throw new AppError('DUE_DATE', 'মেয়াদ ঋণের তারিখের আগে হতে পারে না।');
  }

  const db = await getDb();
  const loanId = newId('loan');
  const txId = newId('tx');
  const now = localIso();
  const occurredAt = dateStrToIso(input.loanDate);

  await db.withExclusiveTransactionAsync(async (txn) => {
    await assertUsableFund(txn, input.fundId);
    const person = await txn.getFirstAsync('SELECT id, status FROM people WHERE id = ?', [input.personId]);
    if (!person) throw new AppError('NOT_FOUND', 'ঋণগ্রহীতা পাওয়া যায়নি।');
    if (person.status !== 'active') throw new AppError('ARCHIVED', 'আর্কাইভ করা ব্যক্তিকে নতুন ঋণ দেওয়া যাবে না।');

    const bal = await balanceOf(txn, input.fundId);
    if (bal - amount < 0 && !(await overdraftAllowed(txn))) throw overdraftError();

    await txn.runAsync(
      `INSERT INTO loans (id, person_id, fund_id, principal, interest_rate, loan_date, due_date,
         description, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      [loanId, input.personId, input.fundId, amount, interest, input.loanDate, dueDate, description, notes, now, now]
    );
    await txn.runAsync(
      `INSERT INTO transactions
         (id, type, direction, fund_id, person_id, amount, description, notes, payment_method,
          occurred_at, reference_id, status, created_at, updated_at)
       VALUES (?, ?, 'debit', ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      [txId, TX.LOAN_DISBURSEMENT, input.fundId, input.personId, amount,
       description || 'ঋণ প্রদান', notes, input.paymentMethod || null, occurredAt, loanId, now, now]
    );
    await writeAudit(txn, 'loan', loanId, 'create', null, {
      person_id: input.personId, fund_id: input.fundId, principal: amount, interest_rate: interest,
    });
    await writeAudit(txn, 'transaction', txId, 'create', null, {
      type: TX.LOAN_DISBURSEMENT, fund_id: input.fundId, amount,
    });
  });
  return loanId;
}

// কিস্তি আদায় হয়ে গেলে ঋণ বাতিল করা যাবে না
export async function cancelLoan(loanId, reason) {
  const why = optionalText(reason, 300);
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const loan = await txn.getFirstAsync('SELECT * FROM loans WHERE id = ?', [loanId]);
    if (!loan) throw new AppError('NOT_FOUND', 'ঋণ পাওয়া যায়নি।');
    if (loan.status === 'cancelled') throw new AppError('CANCELLED', 'এই ঋণ ইতিমধ্যে বাতিল।');
    const paid = await txn.getFirstAsync(
      `SELECT COUNT(*) AS n FROM repayments WHERE loan_id = ? AND status = 'active'`,
      [loanId]
    );
    if (paid.n > 0) throw new AppError('HAS_REPAYMENTS', 'কিস্তি আদায় হয়েছে, তাই ঋণ বাতিল করা যাবে না।');

    const now = localIso();
    await txn.runAsync(`UPDATE loans SET status = 'cancelled', updated_at = ? WHERE id = ?`, [now, loanId]);
    const disb = await txn.getFirstAsync(
      `SELECT id, amount FROM transactions WHERE reference_id = ? AND type = ? AND status = 'active'`,
      [loanId, TX.LOAN_DISBURSEMENT]
    );
    if (disb) {
      await txn.runAsync(`UPDATE transactions SET status = 'reversed', updated_at = ? WHERE id = ?`, [now, disb.id]);
      await writeAudit(txn, 'transaction', disb.id, 'reverse',
        { status: 'active', amount: disb.amount }, { status: 'reversed', reason: 'ঋণ বাতিল' });
    }
    await writeAudit(txn, 'loan', loanId, 'cancel', { status: loan.status }, { status: 'cancelled', reason: why });
  });
}
