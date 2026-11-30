import { getDb } from '../database/database';
import { listAudit, writeAudit } from '../database/repositories/auditRepo';
import { TX } from '../constants/transactionTypes';
import { newId } from '../utils/id';
import { dateStrToIso, isValidDateStr, localIso, todayStr } from '../utils/date';
import { AppError } from '../utils/errors';
import { optionalText, requireAmount } from '../validation';
import { assertUsableFund, balanceOf, overdraftAllowed, overdraftError } from './transactionService';

const TRANSFER_SELECT = `
SELECT tr.*, ff.name AS from_name, tf.name AS to_name
FROM transfers tr
JOIN funds ff ON ff.id = tr.from_fund_id
JOIN funds tf ON tf.id = tr.to_fund_id`;

export async function createTransfer(input) {
  const amount = requireAmount(input.amount, 'ট্রান্সফারের পরিমাণ');
  const note = optionalText(input.note, 500);
  if (!input.fromFundId || !input.toFundId) throw new AppError('REQUIRED', 'দুটি ফান্ডই নির্বাচন করুন।');
  if (input.fromFundId === input.toFundId) throw new AppError('SAME_FUND', 'একই ফান্ডে ট্রান্সফার করা যাবে না।');
  if (!isValidDateStr(input.date)) throw new AppError('DATE', 'তারিখ সঠিক নয়।');
  if (input.date > todayStr()) throw new AppError('DATE', 'ভবিষ্যতের তারিখে ট্রান্সফার করা যাবে না।');

  const db = await getDb();
  const id = newId('trf');
  const outId = newId('tx');
  const inId = newId('tx');
  const now = localIso();
  const occurredAt = dateStrToIso(input.date);

  await db.withExclusiveTransactionAsync(async (txn) => {
    await assertUsableFund(txn, input.fromFundId);
    await assertUsableFund(txn, input.toFundId);
    const from = await txn.getFirstAsync('SELECT name FROM funds WHERE id = ?', [input.fromFundId]);
    const to = await txn.getFirstAsync('SELECT name FROM funds WHERE id = ?', [input.toFundId]);

    const bal = await balanceOf(txn, input.fromFundId);
    if (bal - amount < 0 && !(await overdraftAllowed(txn))) throw overdraftError();

    await txn.runAsync(
      `INSERT INTO transfers (id, from_fund_id, to_fund_id, amount, note, occurred_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
      [id, input.fromFundId, input.toFundId, amount, note, occurredAt, now]
    );
    const insertTx = (txId, type, direction, fundId, description) =>
      txn.runAsync(
        `INSERT INTO transactions
           (id, type, direction, fund_id, amount, description, notes, occurred_at, transfer_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [txId, type, direction, fundId, amount, description, note, occurredAt, id, now, now]
      );
    await insertTx(outId, TX.TRANSFER_OUT, 'debit', input.fromFundId, `ট্রান্সফার: ${to.name}-এ`);
    await insertTx(inId, TX.TRANSFER_IN, 'credit', input.toFundId, `ট্রান্সফার: ${from.name} থেকে`);

    await writeAudit(txn, 'transfer', id, 'create', null, {
      from_fund_id: input.fromFundId, to_fund_id: input.toFundId, amount,
    });
  });
  return id;
}

export async function reverseTransfer(transferId, reason) {
  const why = optionalText(reason, 300);
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const t = await txn.getFirstAsync('SELECT * FROM transfers WHERE id = ?', [transferId]);
    if (!t) throw new AppError('NOT_FOUND', 'ট্রান্সফার পাওয়া যায়নি।');
    if (t.status !== 'active') throw new AppError('REVERSED', 'এই ট্রান্সফার ইতিমধ্যে বাতিল।');

    const txs = await txn.getAllAsync('SELECT * FROM transactions WHERE transfer_id = ?', [transferId]);
    const inTx = txs.find((x) => x.type === TX.TRANSFER_IN);
    if (inTx && inTx.status === 'active') {
      const others = await balanceOf(txn, t.to_fund_id, inTx.id);
      if (others < 0 && !(await overdraftAllowed(txn))) {
        throw new AppError('OVERDRAFT', 'প্রাপক ফান্ড টাকা খরচ করে ফেলেছে। বাতিল করলে তার ব্যালেন্স ঋণাত্মক হয়ে যাবে।');
      }
    }

    const now = localIso();
    await txn.runAsync(`UPDATE transfers SET status = 'reversed' WHERE id = ?`, [transferId]);
    for (const x of txs) {
      if (x.status !== 'active') continue;
      await txn.runAsync(`UPDATE transactions SET status = 'reversed', updated_at = ? WHERE id = ?`, [now, x.id]);
      await writeAudit(txn, 'transaction', x.id, 'reverse',
        { status: 'active', amount: x.amount }, { status: 'reversed', reason: 'ট্রান্সফার বাতিল' });
    }
    await writeAudit(txn, 'transfer', transferId, 'reverse',
      { status: 'active', amount: t.amount }, { status: 'reversed', reason: why });
  });
}

export async function listTransfers({ fundId = null, status = null, from = null, to = null } = {}) {
  const db = await getDb();
  const where = [];
  const params = [];
  if (fundId) { where.push('(tr.from_fund_id = ? OR tr.to_fund_id = ?)'); params.push(fundId, fundId); }
  if (status) { where.push('tr.status = ?'); params.push(status); }
  if (from) { where.push('tr.occurred_at >= ?'); params.push(from); }
  if (to) { where.push('tr.occurred_at <= ?'); params.push(to); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return db.getAllAsync(
    `${TRANSFER_SELECT} ${clause} ORDER BY tr.occurred_at DESC, tr.created_at DESC`,
    params
  );
}

export async function getTransfer(id) {
  const db = await getDb();
  const t = await db.getFirstAsync(`${TRANSFER_SELECT} WHERE tr.id = ?`, [id]);
  if (!t) return null;
  const txs = await db.getAllAsync('SELECT id, type FROM transactions WHERE transfer_id = ?', [id]);
  const audit = await listAudit('transfer', id);
  return {
    ...t,
    out_tx_id: txs.find((x) => x.type === TX.TRANSFER_OUT)?.id || null,
    in_tx_id: txs.find((x) => x.type === TX.TRANSFER_IN)?.id || null,
    audit,
  };
}
