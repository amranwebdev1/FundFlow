import { getDb } from '../database/database';
import { listAudit, writeAudit } from '../database/repositories/auditRepo';
import { readSetting } from '../database/repositories/settingsRepo';
import { TX } from '../constants/transactionTypes';
import { newId } from '../utils/id';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';
import { optionalText, requireAmount } from '../validation';

const MANUAL_TYPES = [TX.DEPOSIT, TX.EXPENSE];

async function overdraftAllowed(txn) {
  return (await readSetting(txn, 'allow_overdraft')) === '1';
}

// excludeId দিলে ওই এন্ট্রি বাদ দিয়ে ব্যালেন্স হিসাব হয়
async function balanceOf(txn, fundId, excludeId = '') {
  const row = await txn.getFirstAsync(
    `SELECT f.opening_balance + COALESCE(SUM(
        CASE WHEN t.direction = 'credit' THEN t.amount ELSE -t.amount END), 0) AS balance
     FROM funds f
     LEFT JOIN transactions t ON t.fund_id = f.id AND t.status = 'active' AND t.id <> ?
     WHERE f.id = ? GROUP BY f.id`,
    [excludeId, fundId]
  );
  return row ? row.balance : 0;
}

async function assertUsableFund(txn, fundId) {
  const fund = await txn.getFirstAsync('SELECT id, status FROM funds WHERE id = ?', [fundId]);
  if (!fund) throw new AppError('NOT_FOUND', 'ফান্ড পাওয়া যায়নি।');
  if (fund.status !== 'active') {
    throw new AppError('ARCHIVED', 'আর্কাইভ করা ফান্ডে নতুন লেনদেন করা যাবে না।');
  }
}

async function assertPerson(txn, personId) {
  const p = await txn.getFirstAsync('SELECT id FROM people WHERE id = ?', [personId]);
  if (!p) throw new AppError('NOT_FOUND', 'ব্যক্তি পাওয়া যায়নি।');
}

function overdraftError() {
  return new AppError('OVERDRAFT', 'ফান্ডে পর্যাপ্ত ব্যালেন্স নেই। (সেটিংসে ওভারড্রাফট চালু করা যায়)');
}

async function createEntry(input) {
  const amount = requireAmount(input.amount);
  const description = optionalText(input.description, 200);
  const notes = optionalText(input.notes, 1000);
  if (!input.fundId) throw new AppError('REQUIRED', 'ফান্ড নির্বাচন করুন।');
  if (input.type === TX.EXPENSE && !input.categoryId) {
    throw new AppError('REQUIRED', 'খরচের ক্যাটেগরি নির্বাচন করুন।');
  }

  const db = await getDb();
  const id = newId('tx');
  const now = localIso();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await assertUsableFund(txn, input.fundId);
    if (input.personId) await assertPerson(txn, input.personId);
    if (input.direction === 'debit') {
      const bal = await balanceOf(txn, input.fundId);
      if (bal - amount < 0 && !(await overdraftAllowed(txn))) throw overdraftError();
    }
    await txn.runAsync(
      `INSERT INTO transactions
        (id, type, direction, fund_id, person_id, category_id, amount, description, notes,
         payment_method, occurred_at, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      [
        id, input.type, input.direction, input.fundId, input.personId || null,
        input.categoryId || null, amount, description, notes,
        input.paymentMethod || null, input.occurredAt || now, now, now,
      ]
    );
    await writeAudit(txn, 'transaction', id, 'create', null, {
      type: input.type, fund_id: input.fundId, amount,
    });
  });
  return id;
}

export const createDeposit = (input) =>
  createEntry({ ...input, type: TX.DEPOSIT, direction: 'credit', categoryId: null });

export const createExpense = (input) =>
  createEntry({ ...input, type: TX.EXPENSE, direction: 'debit' });

function assertManual(tx) {
  if (!tx) throw new AppError('NOT_FOUND', 'লেনদেন পাওয়া যায়নি।');
  if (tx.status !== 'active') throw new AppError('REVERSED', 'এই লেনদেন ইতিমধ্যে বাতিল করা হয়েছে।');
  if (!MANUAL_TYPES.includes(tx.type) || tx.reference_id || tx.transfer_id) {
    throw new AppError('LINKED', 'এই লেনদেন ঋণ বা ট্রান্সফারের সাথে যুক্ত। সংশ্লিষ্ট অংশ থেকে পরিবর্তন করুন।');
  }
}

export async function updateTransaction(id, input) {
  const amount = requireAmount(input.amount);
  const description = optionalText(input.description, 200);
  const notes = optionalText(input.notes, 1000);

  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const old = await txn.getFirstAsync('SELECT * FROM transactions WHERE id = ?', [id]);
    assertManual(old);
    if (old.type === TX.EXPENSE && !input.categoryId) {
      throw new AppError('REQUIRED', 'খরচের ক্যাটেগরি নির্বাচন করুন।');
    }
    if (input.personId) await assertPerson(txn, input.personId);

    const others = await balanceOf(txn, old.fund_id, id);
    const after = old.direction === 'credit' ? others + amount : others - amount;
    if (after < 0 && !(await overdraftAllowed(txn))) throw overdraftError();

    const next = {
      amount,
      description,
      notes,
      person_id: input.personId || null,
      category_id: old.type === TX.EXPENSE ? input.categoryId : null,
      payment_method: input.paymentMethod || null,
      occurred_at: input.occurredAt || old.occurred_at,
    };
    await txn.runAsync(
      `UPDATE transactions SET amount = ?, description = ?, notes = ?, person_id = ?, category_id = ?,
         payment_method = ?, occurred_at = ?, updated_at = ? WHERE id = ?`,
      [next.amount, next.description, next.notes, next.person_id, next.category_id,
       next.payment_method, next.occurred_at, localIso(), id]
    );
    const pick = (r) => ({
      amount: r.amount, description: r.description, notes: r.notes, person_id: r.person_id,
      category_id: r.category_id, payment_method: r.payment_method, occurred_at: r.occurred_at,
    });
    await writeAudit(txn, 'transaction', id, 'update', pick(old), next);
  });
}

export async function reverseTransaction(id, reason) {
  const why = optionalText(reason, 300);
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const old = await txn.getFirstAsync('SELECT * FROM transactions WHERE id = ?', [id]);
    assertManual(old);
    if (old.direction === 'credit') {
      const others = await balanceOf(txn, old.fund_id, id);
      if (others < 0 && !(await overdraftAllowed(txn))) {
        throw new AppError('OVERDRAFT', 'এটি বাতিল করলে ফান্ডের ব্যালেন্স ঋণাত্মক হয়ে যাবে।');
      }
    }
    await txn.runAsync(
      `UPDATE transactions SET status = 'reversed', updated_at = ? WHERE id = ?`,
      [localIso(), id]
    );
    await writeAudit(txn, 'transaction', id, 'reverse', { status: 'active', amount: old.amount }, { status: 'reversed', reason: why });
  });
}

const LIST_SELECT = `
SELECT t.*, f.name AS fund_name, p.full_name AS person_name,
       c.name_bn AS category_name_bn, c.name_en AS category_name_en
FROM transactions t
JOIN funds f ON f.id = t.fund_id
LEFT JOIN people p ON p.id = t.person_id
LEFT JOIN categories c ON c.id = t.category_id`;

export async function listTransactions(filters = {}) {
  const { fundId, personId, type, categoryId, status, from, to, search, order = 'desc', limit = 50, offset = 0 } = filters;
  const where = [];
  const params = [];
  if (fundId) { where.push('t.fund_id = ?'); params.push(fundId); }
  if (personId) { where.push('t.person_id = ?'); params.push(personId); }
  if (type) { where.push('t.type = ?'); params.push(type); }
  if (categoryId) { where.push('t.category_id = ?'); params.push(categoryId); }
  if (status) { where.push('t.status = ?'); params.push(status); }
  if (from) { where.push('t.occurred_at >= ?'); params.push(from); }
  if (to) { where.push('t.occurred_at <= ?'); params.push(to); }
  if (search && search.trim()) {
    where.push('(t.description LIKE ? OR t.notes LIKE ? OR p.full_name LIKE ? OR t.id LIKE ?)');
    const q = `%${search.trim()}%`;
    params.push(q, q, q, q);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const dir = order === 'asc' ? 'ASC' : 'DESC';
  const db = await getDb();
  return db.getAllAsync(
    `${LIST_SELECT} ${clause} ORDER BY t.occurred_at ${dir}, t.created_at ${dir} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
}

export async function getTransaction(id) {
  const db = await getDb();
  const tx = await db.getFirstAsync(`${LIST_SELECT} WHERE t.id = ?`, [id]);
  if (!tx) return null;
  const audit = await listAudit('transaction', id);
  return { ...tx, audit };
}

export { assertUsableFund, balanceOf, overdraftAllowed, overdraftError };
