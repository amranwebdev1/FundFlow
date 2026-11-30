import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { createBackup, getCurrentCounts } from './backupService';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';

const DEFAULT_CATEGORIES = [
  ['cat_food', 'খাবার', 'Food'], ['cat_transport', 'যাতায়াত', 'Transport'], ['cat_shopping', 'কেনাকাটা', 'Shopping'],
  ['cat_rent', 'ভাড়া', 'Rent'], ['cat_medical', 'চিকিৎসা', 'Medical'], ['cat_education', 'শিক্ষা', 'Education'],
  ['cat_business', 'ব্যবসা', 'Business'], ['cat_utilities', 'ইউটিলিটি', 'Utilities'], ['cat_other', 'অন্যান্য', 'Other'],
];

// সব আর্থিক ডেটা মোছা। সেটিংস, পিন লক ও ব্যাকআপ ফাইল থাকে।
export async function clearAllData() {
  // আগে সুরক্ষা ব্যাকআপ: না হলে কিছুই মোছা হয় না
  let safety;
  try {
    safety = await createBackup({ kind: 'safety' });
  } catch (e) {
    throw new AppError('BACKUP', `সুরক্ষা ব্যাকআপ নেওয়া যায়নি, তাই কিছু মোছা হয়নি। (${e.message})`);
  }
  const db = await getDb();
  const before = await getCurrentCounts();

  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const t of ['attachments', 'audit_logs', 'repayments', 'transactions', 'loans', 'transfers', 'people', 'funds', 'categories']) {
      await txn.runAsync(`DELETE FROM ${t}`);
    }
    const now = localIso();
    for (const [id, bn, en] of DEFAULT_CATEGORIES) {
      await txn.runAsync(
        `INSERT INTO categories (id, name_bn, name_en, type, is_default, status, created_at)
         VALUES (?, ?, ?, 'expense', 1, 'active', ?)`,
        [id, bn, en, now]
      );
    }
    await txn.runAsync(`DELETE FROM settings WHERE key = 'default_fund'`);
    await writeAudit(txn, 'data', 'all', 'wipe', { counts: before }, { safety_backup: safety.filename });
  });
  return { safety, before };
}
