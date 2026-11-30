import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { newId } from '../utils/id';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';
import { toEnDigits } from '../utils/money';
import { normalizePhone } from '../utils/phone';
import { optionalText, requireText } from '../validation';

const PERSON_SELECT = `
SELECT p.*,
  COALESCE((
    SELECT SUM(l.principal - COALESCE(
      (SELECT SUM(r.amount) FROM repayments r WHERE r.loan_id = l.id AND r.status = 'active'), 0))
    FROM loans l WHERE l.person_id = p.id AND l.status <> 'cancelled'
  ), 0) AS outstanding
FROM people p`;

function cleanInput(input) {
  const fullName = requireText(input.fullName, 'নাম');
  const phone = normalizePhone(input.phone);
  if (!phone.ok) throw new AppError('PHONE', phone.error);
  const wa = normalizePhone(input.whatsapp);
  if (!wa.ok) throw new AppError('WHATSAPP', wa.error);
  const email = optionalText(input.email, 100);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('EMAIL', 'সঠিক ইমেইল ঠিকানা দিন।');
  }
  return {
    fullName,
    phone: phone.value,
    whatsapp: wa.value,
    email,
    address: optionalText(input.address, 200),
    notes: optionalText(input.notes, 1000),
  };
}

export async function listPeople({ search = '', status = 'active' } = {}) {
  const db = await getDb();
  const where = [];
  const params = [];
  if (status && status !== 'all') { where.push('p.status = ?'); params.push(status); }
  const q = toEnDigits(search).trim();
  if (q) {
    where.push('(p.full_name LIKE ? OR p.phone LIKE ? OR p.whatsapp LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return db.getAllAsync(`${PERSON_SELECT} ${clause} ORDER BY p.full_name COLLATE NOCASE`, params);
}

export async function getPerson(id) {
  const db = await getDb();
  const p = await db.getFirstAsync(`${PERSON_SELECT} WHERE p.id = ?`, [id]);
  if (!p) return null;
  const used = await db.getFirstAsync(
    `SELECT
       (SELECT COUNT(*) FROM transactions WHERE person_id = ?) +
       (SELECT COUNT(*) FROM loans WHERE person_id = ?) +
       (SELECT COUNT(*) FROM repayments WHERE person_id = ?) AS n`,
    [id, id, id]
  );
  return { ...p, usage: used.n };
}

export async function createPerson(input) {
  const c = cleanInput(input);
  const db = await getDb();
  const id = newId('per');
  const now = localIso();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO people (id, full_name, phone, whatsapp, email, address, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      [id, c.fullName, c.phone, c.whatsapp, c.email, c.address, c.notes, now, now]
    );
    await writeAudit(txn, 'person', id, 'create', null, { full_name: c.fullName });
  });
  return id;
}

export async function updatePerson(id, input) {
  const c = cleanInput(input);
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const old = await txn.getFirstAsync('SELECT * FROM people WHERE id = ?', [id]);
    if (!old) throw new AppError('NOT_FOUND', 'ব্যক্তি পাওয়া যায়নি।');
    await txn.runAsync(
      `UPDATE people SET full_name = ?, phone = ?, whatsapp = ?, email = ?, address = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [c.fullName, c.phone, c.whatsapp, c.email, c.address, c.notes, localIso(), id]
    );
    await writeAudit(
      txn, 'person', id, 'update',
      { full_name: old.full_name, phone: old.phone, whatsapp: old.whatsapp, email: old.email, address: old.address, notes: old.notes },
      { full_name: c.fullName, phone: c.phone, whatsapp: c.whatsapp, email: c.email, address: c.address, notes: c.notes }
    );
  });
}

async function setStatus(id, status) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const old = await txn.getFirstAsync('SELECT status FROM people WHERE id = ?', [id]);
    if (!old) throw new AppError('NOT_FOUND', 'ব্যক্তি পাওয়া যায়নি।');
    await txn.runAsync('UPDATE people SET status = ?, updated_at = ? WHERE id = ?', [status, localIso(), id]);
    await writeAudit(txn, 'person', id, status === 'archived' ? 'archive' : 'restore', { status: old.status }, { status });
  });
}

export const archivePerson = (id) => setStatus(id, 'archived');
export const restorePerson = (id) => setStatus(id, 'active');

// শুধু যার কোনো লেনদেন/ঋণ/কিস্তি নেই তাকেই মোছা যাবে
export async function deleteUnusedPerson(id) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const used = await txn.getFirstAsync(
      `SELECT
         (SELECT COUNT(*) FROM transactions WHERE person_id = ?) +
         (SELECT COUNT(*) FROM loans WHERE person_id = ?) +
         (SELECT COUNT(*) FROM repayments WHERE person_id = ?) AS n`,
      [id, id, id]
    );
    if (used.n > 0) {
      throw new AppError('HAS_HISTORY', 'এই ব্যক্তির লেনদেনের ইতিহাস আছে, তাই মোছা যাবে না। আর্কাইভ করুন।');
    }
    const old = await txn.getFirstAsync('SELECT * FROM people WHERE id = ?', [id]);
    await txn.runAsync('DELETE FROM people WHERE id = ?', [id]);
    await writeAudit(txn, 'person', id, 'delete', { full_name: old?.full_name }, null);
  });
}
