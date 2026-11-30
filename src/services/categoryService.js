import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { newId } from '../utils/id';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';
import { requireText } from '../validation';

// নতুন খরচের ফর্মে শুধু সক্রিয় ক্যাটেগরি
export async function listCategories() {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT * FROM categories WHERE status = 'active' ORDER BY is_default DESC, created_at, name_bn`
  );
}

// ব্যবস্থাপনার পেজে সব ক্যাটেগরি, ব্যবহারের হিসাবসহ
export async function listCategoriesAdmin() {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT c.*, COUNT(t.id) AS n,
            COALESCE(SUM(CASE WHEN t.status = 'active' THEN t.amount END), 0) AS total
     FROM categories c LEFT JOIN transactions t ON t.category_id = c.id
     GROUP BY c.id
     ORDER BY c.status ASC, c.is_default DESC, c.created_at, c.name_bn`
  );
}

async function findDuplicate(db, name, exceptId = '') {
  return db.getFirstAsync(
    `SELECT id, status FROM categories
     WHERE id <> ? AND (name_bn = ? COLLATE NOCASE OR name_en = ? COLLATE NOCASE)`,
    [exceptId, name, name]
  );
}

export async function addCategory(name) {
  const n = requireText(name, 'ক্যাটেগরির নাম', 40);
  const db = await getDb();
  const dup = await findDuplicate(db, n);
  if (dup) {
    throw new AppError(
      'DUPLICATE',
      dup.status === 'active'
        ? 'এই নামে ক্যাটেগরি আগেই আছে।'
        : 'এই নামে একটি আর্কাইভ করা ক্যাটেগরি আছে। ক্যাটেগরি পেজ থেকে সেটি সক্রিয় করুন।'
    );
  }
  const id = newId('cat');
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO categories (id, name_bn, name_en, type, is_default, status, created_at)
       VALUES (?, ?, ?, 'expense', 0, 'active', ?)`,
      [id, n, n, localIso()]
    );
    await writeAudit(txn, 'category', id, 'create', null, { name: n });
  });
  return id;
}

export async function renameCategory(id, name) {
  const n = requireText(name, 'ক্যাটেগরির নাম', 40);
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const cat = await txn.getFirstAsync('SELECT * FROM categories WHERE id = ?', [id]);
    if (!cat) throw new AppError('NOT_FOUND', 'ক্যাটেগরি পাওয়া যায়নি।');
    if (cat.is_default) throw new AppError('DEFAULT', 'ডিফল্ট ক্যাটেগরির নাম বদলানো যায় না।');
    if (await findDuplicate(txn, n, id)) throw new AppError('DUPLICATE', 'এই নামে ক্যাটেগরি আগেই আছে।');
    await txn.runAsync('UPDATE categories SET name_bn = ?, name_en = ? WHERE id = ?', [n, n, id]);
    await writeAudit(txn, 'category', id, 'rename', { name: cat.name_bn }, { name: n });
  });
}

export async function setCategoryStatus(id, status) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const cat = await txn.getFirstAsync('SELECT * FROM categories WHERE id = ?', [id]);
    if (!cat) throw new AppError('NOT_FOUND', 'ক্যাটেগরি পাওয়া যায়নি।');
    if (status === 'archived') {
      const others = await txn.getFirstAsync(
        `SELECT COUNT(*) AS n FROM categories WHERE status = 'active' AND id <> ?`,
        [id]
      );
      if (others.n === 0) throw new AppError('LAST', 'শেষ সক্রিয় ক্যাটেগরি আর্কাইভ করা যাবে না।');
    }
    await txn.runAsync('UPDATE categories SET status = ? WHERE id = ?', [status, id]);
    await writeAudit(txn, 'category', id, status === 'archived' ? 'archive' : 'restore', { status: cat.status }, { status });
  });
}

// শুধু নিজের বানানো এবং একবারও ব্যবহার না হওয়া ক্যাটেগরি
export async function deleteCategory(id) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const cat = await txn.getFirstAsync('SELECT * FROM categories WHERE id = ?', [id]);
    if (!cat) throw new AppError('NOT_FOUND', 'ক্যাটেগরি পাওয়া যায়নি।');
    if (cat.is_default) throw new AppError('DEFAULT', 'ডিফল্ট ক্যাটেগরি মোছা যায় না।');
    const used = await txn.getFirstAsync('SELECT COUNT(*) AS n FROM transactions WHERE category_id = ?', [id]);
    if (used.n > 0) throw new AppError('USED', 'এই ক্যাটেগরি লেনদেনে ব্যবহৃত হয়েছে, তাই মোছা যায় না। আর্কাইভ করুন।');
    await txn.runAsync('DELETE FROM categories WHERE id = ?', [id]);
    await writeAudit(txn, 'category', id, 'delete', { name: cat.name_bn }, null);
  });
}
