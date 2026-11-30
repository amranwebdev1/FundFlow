import { File, Paths } from 'expo-file-system';
import { getDb } from '../database/database';
import { writeAudit } from '../database/repositories/auditRepo';
import { copyToDocuments } from '../utils/fileCopy';
import { probe } from '../utils/fileCheck';
import { newId } from '../utils/id';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';

export const MAX_RECEIPTS = 3;

// ডাটাবেসে শুধু ফাইলের নাম, পূর্ণ ঠিকানা প্রতিবার হিসাব হয় (ডিভাইস বদলালেও নিরাপদ)
export const receiptUri = (name) => new File(Paths.document, name).uri;

function extOf(mime, uri) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  const fromUri = String(uri || '').split('?')[0].split('.').pop().toLowerCase();
  return ['jpg', 'jpeg', 'png', 'webp'].includes(fromUri) ? (fromUri === 'jpeg' ? 'jpg' : fromUri) : 'jpg';
}

export async function listReceipts(transactionId) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    'SELECT * FROM attachments WHERE transaction_id = ? ORDER BY created_at, id',
    [transactionId]
  );
  return rows.map((r) => ({ ...r, uri: receiptUri(r.file_uri) }));
}

export async function addReceipt(transactionId, srcUri, mime) {
  const db = await getDb();
  const id = newId('att');
  const name = `receipt_${id}.${extOf(mime, srcUri)}`;

  const count = await db.getFirstAsync('SELECT COUNT(*) AS n FROM attachments WHERE transaction_id = ?', [transactionId]);
  if (count.n >= MAX_RECEIPTS) throw new AppError('LIMIT', `সর্বোচ্চ ${MAX_RECEIPTS}টি ছবি রাখা যায়।`);

  await copyToDocuments(srcUri, name);
  try {
    await db.withExclusiveTransactionAsync(async (txn) => {
      const tx = await txn.getFirstAsync('SELECT id FROM transactions WHERE id = ?', [transactionId]);
      if (!tx) throw new AppError('NOT_FOUND', 'লেনদেন পাওয়া যায়নি।');
      await txn.runAsync(
        'INSERT INTO attachments (id, transaction_id, file_uri, mime_type, created_at) VALUES (?, ?, ?, ?, ?)',
        [id, transactionId, name, mime || 'image/jpeg', localIso()]
      );
      await writeAudit(txn, 'transaction', transactionId, 'receipt_add', null, { file: name });
    });
  } catch (e) {
    try {
      const f = new File(Paths.document, name);
      if (await probe(f, 'exists')) await f.delete();
    } catch (cleanup) {
      // মুছতে না পারলেও মূল ত্রুটিই দেখানো হবে
    }
    throw e;
  }
  return id;
}

export async function removeReceipt(attachmentId) {
  const db = await getDb();
  let name = null;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync('SELECT * FROM attachments WHERE id = ?', [attachmentId]);
    if (!row) throw new AppError('NOT_FOUND', 'ছবি পাওয়া যায়নি।');
    name = row.file_uri;
    await txn.runAsync('DELETE FROM attachments WHERE id = ?', [attachmentId]);
    await writeAudit(txn, 'transaction', row.transaction_id, 'receipt_remove', { file: name }, null);
  });
  try {
    const f = new File(Paths.document, name);
    if (await probe(f, 'exists')) await f.delete();
  } catch (e) {
    // ফাইল না থাকলেও রেকর্ড মোছা হয়ে গেছে
  }
}
