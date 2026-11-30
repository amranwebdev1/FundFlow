import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { TX } from '../constants/transactionTypes';
import { newId } from '../utils/id';
import { dateStrToIso, isValidDateStr, localIso, todayStr } from '../utils/date';
import { AppError } from '../utils/errors';
import { optionalText, requireAmount } from '../validation';
import { balanceOf, overdraftAllowed } from './transactionService';

async function repaidOf(txn, loanId) {
  const r = await txn.getFirstAsync(
    `SELECT COALESCE(SUM(amount), 0) AS v FROM repayments WHERE loan_id = ? AND status = 'active'`,
    [loanId]
  );
  return r.v;
}

// সংরক্ষিত অবস্থা কিস্তির সাথে মিলিয়ে রাখা (মেয়াদোত্তীর্ণ অবস্থা পড়ার সময় হিসাব হয়)
async function syncLoanStatus(txn, loanId) {
  const loan = await txn.getFirstAsync('SELECT principal, status FROM loans WHERE id = ?', [loanId]);
  if (!loan || loan.status === 'cancelled') return;
  const repaid = await repaidOf(txn, loanId);
  const next = loan.principal - repaid <= 0 ? 'fully_repaid' : repaid > 0 ? 'partially_repaid' : 'active';
  if (next !== loan.status) {
    await txn.runAsync('UPDATE loans SET status = ?, updated_at = ? WHERE id = ?', [next, localIso(), loanId]);
  }
}

export async function recordRepayment(input) {
  const amount = requireAmount(input.amount, 'কিস্তির পরিমাণ');
  const notes = optionalText(input.notes, 1000);
  if (!input.loanId) throw new AppError('REQUIRED', 'ঋণ নির্বাচন করুন।');
  if (!isValidDateStr(input.paidDate)) throw new AppError('DATE', 'তারিখ সঠিক নয়।');
  if (input.paidDate > todayStr()) throw new AppError('DATE', 'ভবিষ্যতের তারিখে কিস্তি নেওয়া যাবে না।');

  const db = await getDb();
  const repId = newId('rep');
  const txId = newId('tx');
  const now = localIso();
  const paidAt = dateStrToIso(input.paidDate);

  await db.withExclusiveTransactionAsync(async (txn) => {
    const loan = await txn.getFirstAsync('SELECT * FROM loans WHERE id = ?', [input.loanId]);
    if (!loan) throw new AppError('NOT_FOUND', 'ঋণ পাওয়া যায়নি।');
    if (loan.status === 'cancelled') throw new AppError('CANCELLED', 'বাতিল ঋণে কিস্তি নেওয়া যাবে না।');
    if (input.paidDate < loan.loan_date) throw new AppError('DATE', 'কিস্তির তারিখ ঋণের তারিখের আগে হতে পারে না।');

    const remaining = loan.principal - (await repaidOf(txn, loan.id));
    if (remaining <= 0) throw new AppError('ALREADY_PAID', 'এই ঋণ ইতিমধ্যে সম্পূর্ণ ফেরত হয়েছে।');
    if (amount > remaining) throw new AppError('EXCEEDS', 'কিস্তি বকেয়ার চেয়ে বেশি হতে পারবে না।');

    await txn.runAsync(
      `INSERT INTO repayments (id, loan_id, person_id, fund_id, amount, paid_at, payment_method, notes, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      [repId, loan.id, loan.person_id, loan.fund_id, amount, paidAt, input.paymentMethod || null, notes, now]
    );
    await txn.runAsync(
      `INSERT INTO transactions
         (id, type, direction, fund_id, person_id, amount, description, notes, payment_method,
          occurred_at, reference_id, status, created_at, updated_at)
       VALUES (?, ?, 'credit', ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      [txId, TX.LOAN_REPAYMENT, loan.fund_id, loan.person_id, amount, 'ঋণ ফেরত', notes,
       input.paymentMethod || null, paidAt, repId, now, now]
    );
    await writeAudit(txn, 'repayment', repId, 'create', null, { loan_id: loan.id, amount });
    await writeAudit(txn, 'transaction', txId, 'create', null, { type: TX.LOAN_REPAYMENT, fund_id: loan.fund_id, amount });
    await syncLoanStatus(txn, loan.id);
  });
  return repId;
}

export async function reverseRepayment(repaymentId, reason) {
  const why = optionalText(reason, 300);
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const rep = await txn.getFirstAsync('SELECT * FROM repayments WHERE id = ?', [repaymentId]);
    if (!rep) throw new AppError('NOT_FOUND', 'কিস্তি পাওয়া যায়নি।');
    if (rep.status !== 'active') throw new AppError('REVERSED', 'এই কিস্তি ইতিমধ্যে বাতিল।');

    const tx = await txn.getFirstAsync(
      `SELECT * FROM transactions WHERE reference_id = ? AND type = ?`,
      [repaymentId, TX.LOAN_REPAYMENT]
    );
    if (tx && tx.status === 'active') {
      const others = await balanceOf(txn, rep.fund_id, tx.id);
      if (others < 0 && !(await overdraftAllowed(txn))) {
        throw new AppError('OVERDRAFT', 'এটি বাতিল করলে ফান্ডের ব্যালেন্স ঋণাত্মক হয়ে যাবে।');
      }
    }

    const now = localIso();
    await txn.runAsync(`UPDATE repayments SET status = 'reversed' WHERE id = ?`, [repaymentId]);
    if (tx) {
      await txn.runAsync(`UPDATE transactions SET status = 'reversed', updated_at = ? WHERE id = ?`, [now, tx.id]);
      await writeAudit(txn, 'transaction', tx.id, 'reverse',
        { status: 'active', amount: tx.amount }, { status: 'reversed', reason: 'কিস্তি বাতিল' });
    }
    await writeAudit(txn, 'repayment', repaymentId, 'reverse',
      { status: 'active', amount: rep.amount }, { status: 'reversed', reason: why });
    await syncLoanStatus(txn, rep.loan_id);
  });
}
