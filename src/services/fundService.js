import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { readSetting } from '../database/repositories/settingsRepo';
import { newId } from '../utils/id';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';
import { optionalText, requireOpeningBalance, requireText } from '../validation';

const FUND_SELECT = `
SELECT f.*,
  f.opening_balance + COALESCE(SUM(CASE WHEN t.status = 'active'
    THEN (CASE WHEN t.direction = 'credit' THEN t.amount ELSE -t.amount END) ELSE 0 END), 0) AS balance,
  COALESCE(SUM(CASE WHEN t.status = 'active' AND t.type = 'deposit' THEN t.amount ELSE 0 END), 0) AS total_deposits,
  COALESCE(SUM(CASE WHEN t.status = 'active' AND t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS total_expenses,
  COALESCE(SUM(CASE WHEN t.status = 'active' AND t.type = 'loan_disbursement' THEN t.amount ELSE 0 END), 0) AS total_loans,
  COALESCE(SUM(CASE WHEN t.status = 'active' AND t.type = 'loan_repayment' THEN t.amount ELSE 0 END), 0) AS total_repayments,
  (SELECT COALESCE(SUM(l.principal - COALESCE(
      (SELECT SUM(r.amount) FROM repayments r WHERE r.loan_id = l.id AND r.status = 'active'), 0)), 0)
   FROM loans l WHERE l.fund_id = f.id AND l.status <> 'cancelled') AS outstanding
FROM funds f
LEFT JOIN transactions t ON t.fund_id = f.id`;

function mapUniqueError(e) {
  if (String(e?.message).includes('UNIQUE')) {
    return new AppError('DUPLICATE', 'এই নামে আগে থেকেই একটি ফান্ড আছে।');
  }
  return e;
}

export async function listFunds({ search = '', status = 'active', category = null } = {}) {
  const db = await getDb();
  const where = [];
  const params = [];
  if (status && status !== 'all') {
    where.push('f.status = ?');
    params.push(status);
  }
  if (category) {
    where.push('f.category = ?');
    params.push(category);
  }
  if (search.trim()) {
    where.push('f.name LIKE ?');
    params.push(`%${search.trim()}%`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return db.getAllAsync(`${FUND_SELECT} ${clause} GROUP BY f.id ORDER BY f.created_at`, params);
}

export async function getFund(id) {
  const db = await getDb();
  return db.getFirstAsync(`${FUND_SELECT} WHERE f.id = ? GROUP BY f.id`, [id]);
}

export async function createFund(input) {
  const name = requireText(input.name, 'ফান্ডের নাম');
  const opening = requireOpeningBalance(input.openingBalance ?? 0);
  const description = optionalText(input.description);
  const db = await getDb();
  const id = newId('fund');
  const now = localIso();
  try {
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync(
        `INSERT INTO funds (id, name, description, category, color, icon, opening_balance, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [id, name, description, input.category || 'custom', input.color || null, input.icon || null, opening, now, now]
      );
      await writeAudit(txn, 'fund', id, 'create', null, { name, opening_balance: opening });
    });
  } catch (e) {
    throw mapUniqueError(e);
  }
  return id;
}

export async function updateFund(id, input) {
  const name = requireText(input.name, 'ফান্ডের নাম');
  const opening = requireOpeningBalance(input.openingBalance ?? 0);
  const description = optionalText(input.description);
  const db = await getDb();
  try {
    await db.withExclusiveTransactionAsync(async (txn) => {
      const old = await txn.getFirstAsync('SELECT * FROM funds WHERE id = ?', [id]);
      if (!old) throw new AppError('NOT_FOUND', 'ফান্ড পাওয়া যায়নি।');

      if (opening !== old.opening_balance) {
        const net = await txn.getFirstAsync(
          `SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END), 0) AS net
           FROM transactions WHERE fund_id = ? AND status = 'active'`,
          [id]
        );
        const allowed = (await readSetting(txn, 'allow_overdraft')) === '1';
        if (opening + net.net < 0 && !allowed) {
          throw new AppError('OVERDRAFT', 'এই প্রারম্ভিক ব্যালেন্সে ফান্ডের বর্তমান ব্যালেন্স ঋণাত্মক হয়ে যাবে।');
        }
      }

      await txn.runAsync(
        `UPDATE funds SET name = ?, description = ?, category = ?, color = ?, opening_balance = ?, updated_at = ?
         WHERE id = ?`,
        [name, description, input.category || old.category, input.color || null, opening, localIso(), id]
      );
      await writeAudit(
        txn, 'fund', id, 'update',
        { name: old.name, description: old.description, category: old.category, opening_balance: old.opening_balance },
        { name, description, category: input.category || old.category, opening_balance: opening }
      );
    });
  } catch (e) {
    throw mapUniqueError(e);
  }
}

async function setStatus(id, status) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const old = await txn.getFirstAsync('SELECT status FROM funds WHERE id = ?', [id]);
    if (!old) throw new AppError('NOT_FOUND', 'ফান্ড পাওয়া যায়নি।');
    await txn.runAsync('UPDATE funds SET status = ?, updated_at = ? WHERE id = ?', [status, localIso(), id]);
    await writeAudit(txn, 'fund', id, status === 'archived' ? 'archive' : 'restore', { status: old.status }, { status });
  });
}

export const archiveFund = (id) => setStatus(id, 'archived');
export const restoreFund = (id) => setStatus(id, 'active');

// শুধু একেবারে ফাঁকা (কোনো ইতিহাস নেই) ফান্ড মোছা যাবে
export async function deleteEmptyFund(id) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const used = await txn.getFirstAsync(
      `SELECT
        (SELECT COUNT(*) FROM transactions WHERE fund_id = ?) +
        (SELECT COUNT(*) FROM loans WHERE fund_id = ?) +
        (SELECT COUNT(*) FROM transfers WHERE from_fund_id = ? OR to_fund_id = ?) AS n`,
      [id, id, id, id]
    );
    if (used.n > 0) {
      throw new AppError('HAS_HISTORY', 'এই ফান্ডে লেনদেনের ইতিহাস আছে, তাই মোছা যাবে না। আর্কাইভ করুন।');
    }
    const old = await txn.getFirstAsync('SELECT * FROM funds WHERE id = ?', [id]);
    await txn.runAsync('DELETE FROM funds WHERE id = ?', [id]);
    await writeAudit(txn, 'fund', id, 'delete', { name: old?.name }, null);
  });
}
