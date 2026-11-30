import { File, Paths } from 'expo-file-system';
import { getDb } from '../database/database';
import { LATEST_SCHEMA_VERSION, MIN_RESTORABLE_VERSION } from '../database/migrations';
import { readSetting, saveSetting } from '../database/repositories/settingsRepo';
import { writeAudit } from '../database/repositories/auditRepo';
import { newId } from '../utils/id';
import { localIso } from '../utils/date';
import { AppError } from '../utils/errors';
import { fileInfo, probe } from '../utils/fileCheck';
import { readTextFromUri, utf8Length } from '../utils/fileText';

// সন্নিবেশের ক্রম (সংযোগ মেনে)। মোছার সময় উল্টো ক্রম।
const TABLES = ['categories', 'funds', 'people', 'transfers', 'loans', 'transactions', 'repayments', 'attachments', 'audit_logs', 'settings'];
const HISTORY_KEY = 'backup_history';
const MAX_HISTORY = 20;
const MAX_TEXT = 60_000_000;

// দুর্ঘটনাজনিত নষ্ট বা পরিবর্তন ধরার জন্য চেকসাম (নিরাপত্তার জন্য ক্রিপ্টো-হ্যাশ নয়)
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

const computeChecksum = (tables) => cyrb53(JSON.stringify(tables));

async function readTables(db) {
  const tables = {};
  for (const t of TABLES) {
    const where = t === 'settings' ? `WHERE key <> '${HISTORY_KEY}' ORDER BY key` : 'ORDER BY id';
    tables[t] = await db.getAllAsync(`SELECT * FROM ${t} ${where}`);
  }
  return tables;
}

const countsOf = (tables) => Object.fromEntries(TABLES.map((t) => [t, tables[t].length]));

export async function getCurrentCounts() {
  const db = await getDb();
  const out = {};
  for (const t of TABLES) {
    const r = await db.getFirstAsync(`SELECT COUNT(*) AS n FROM ${t}${t === 'settings' ? ` WHERE key <> '${HISTORY_KEY}'` : ''}`);
    out[t] = r.n;
  }
  return out;
}

function validateIntegrity(tables) {
  const need = (cond, msg) => {
    if (!cond) throw new AppError('INTEGRITY', `ব্যাকআপের ডেটা অসম্পূর্ণ বা অসামঞ্জস্যপূর্ণ: ${msg}`);
  };
  const ids = (t) => new Set(tables[t].map((r) => r?.id));
  for (const t of TABLES) {
    for (const r of tables[t]) {
      need(r && typeof r === 'object' && !Array.isArray(r), `"${t}" টেবিলে ভুল সারি`);
      if (t !== 'settings') need(typeof r.id === 'string' && r.id, `"${t}" টেবিলে আইডি নেই`);
    }
  }
  const fund = ids('funds');
  const people = ids('people');
  const cats = ids('categories');
  const loans = ids('loans');
  const trfs = ids('transfers');
  const txs = ids('transactions');
  const posInt = (n) => Number.isInteger(n) && n > 0;

  for (const r of tables.funds) need(Number.isInteger(r.opening_balance) && r.opening_balance >= 0, `ফান্ড ${r.id}-এর প্রারম্ভিক ব্যালেন্স`);
  for (const r of tables.transfers) {
    need(posInt(r.amount), `ট্রান্সফার ${r.id}-এর পরিমাণ`);
    need(fund.has(r.from_fund_id) && fund.has(r.to_fund_id), `ট্রান্সফার ${r.id}-এর ফান্ড নেই`);
  }
  for (const r of tables.loans) {
    need(posInt(r.principal), `ঋণ ${r.id}-এর মূলধন`);
    need(people.has(r.person_id) && fund.has(r.fund_id), `ঋণ ${r.id}-এর ব্যক্তি বা ফান্ড নেই`);
  }
  for (const r of tables.transactions) {
    need(posInt(r.amount), `লেনদেন ${r.id}-এর পরিমাণ`);
    need(r.direction === 'credit' || r.direction === 'debit', `লেনদেন ${r.id}-এর দিক`);
    need(fund.has(r.fund_id), `লেনদেন ${r.id}-এর ফান্ড নেই`);
    need(!r.person_id || people.has(r.person_id), `লেনদেন ${r.id}-এর ব্যক্তি নেই`);
    need(!r.category_id || cats.has(r.category_id), `লেনদেন ${r.id}-এর ক্যাটেগরি নেই`);
    need(!r.transfer_id || trfs.has(r.transfer_id), `লেনদেন ${r.id}-এর ট্রান্সফার নেই`);
  }
  for (const r of tables.repayments) {
    need(posInt(r.amount), `কিস্তি ${r.id}-এর পরিমাণ`);
    need(loans.has(r.loan_id) && people.has(r.person_id) && fund.has(r.fund_id), `কিস্তি ${r.id}-এর ঋণ, ব্যক্তি বা ফান্ড নেই`);
  }
  for (const r of tables.attachments) need(txs.has(r.transaction_id), `সংযুক্তি ${r.id}-এর লেনদেন নেই`);
}

export function parseBackup(text) {
  if (typeof text !== 'string' || !text.trim()) throw new AppError('EMPTY', 'ফাইলটি খালি।');
  if (text.length > MAX_TEXT) throw new AppError('BIG', 'ফাইলটি অস্বাভাবিক বড়।');
  let doc;
  try {
    doc = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new AppError('JSON', 'ফাইলটি সঠিক JSON নয়। এটি FundFlow-এর ব্যাকআপ নয় বা নষ্ট হয়ে গেছে।');
  }
  if (!doc || doc.app !== 'FundFlow' || doc.format !== 1 || !doc.tables || typeof doc.tables !== 'object') {
    throw new AppError('FORMAT', 'এটি FundFlow-এর ব্যাকআপ ফাইল নয়।');
  }
  if (typeof doc.schema_version !== 'number') throw new AppError('VERSION', 'ব্যাকআপে ডাটাবেস সংস্করণ নেই।');
  if (doc.schema_version > LATEST_SCHEMA_VERSION) {
    throw new AppError('VERSION', `এই ব্যাকআপ অ্যাপের নতুন সংস্করণে (ডাটাবেস v${doc.schema_version}) তৈরি। এই অ্যাপ v${LATEST_SCHEMA_VERSION} পর্যন্ত বোঝে।`);
  }
  if (doc.schema_version < MIN_RESTORABLE_VERSION) {
    throw new AppError('VERSION', `এই ব্যাকআপ পুরনো ডাটাবেস সংস্করণের (v${doc.schema_version})। আপগ্রেড করে রিস্টোর এখনো সমর্থিত নয়।`);
  }
  for (const t of TABLES) {
    if (!Array.isArray(doc.tables[t])) throw new AppError('FORMAT', `ব্যাকআপে "${t}" টেবিল নেই।`);
  }
  if (computeChecksum(doc.tables) !== doc.checksum) {
    throw new AppError('CHECKSUM', 'ফাইলটি পরিবর্তিত বা নষ্ট হয়েছে (চেকসাম মেলেনি)। রিস্টোর করা নিরাপদ নয়।');
  }
  validateIntegrity(doc.tables);
  return {
    doc,
    meta: {
      created_at: doc.created_at,
      schema_version: doc.schema_version,
      kind: doc.kind || 'manual',
      counts: countsOf(doc.tables),
      checksum: doc.checksum,
    },
  };
}

async function readHistory(db) {
  try {
    const raw = await readSetting(db, HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

async function dropFile(uri) {
  try {
    const f = new File(uri);
    if (await probe(f, 'exists')) await f.delete();
  } catch (e) {
    // ফাইল না থাকলেও সমস্যা নেই
  }
}

export async function listBackups() {
  const db = await getDb();
  return readHistory(db);
}

export async function deleteBackup(id) {
  const db = await getDb();
  const list = await readHistory(db);
  const entry = list.find((e) => e.id === id);
  if (!entry) return;
  await dropFile(entry.uri);
  await saveSetting(HISTORY_KEY, JSON.stringify(list.filter((e) => e.id !== id)));
}

export async function createBackup({ kind = 'manual' } = {}) {
  const db = await getDb();
  const tables = await readTables(db);
  const created = localIso();
  const doc = {
    app: 'FundFlow',
    format: 1,
    schema_version: LATEST_SCHEMA_VERSION,
    created_at: created,
    kind,
    checksum: computeChecksum(tables),
    counts: countsOf(tables),
    tables,
  };
  const text = JSON.stringify(doc);
  const filename = `fundflow_backup_${created.replace(/[-:T]/g, '')}_${Math.random().toString(36).slice(2, 5)}.json`;

  const file = new File(Paths.document, filename);
  try {
    if (await probe(file, 'exists')) await file.delete();
  } catch (e) {
    // নতুন নাম, তাই সাধারণত দরকার পড়ে না
  }
  await file.create();
  await file.write(text);

  // লিখে ফেলার পর আবার পড়ে যাচাই: তবেই "তৈরি হয়েছে"
  try {
    parseBackup(await readTextFromUri(file.uri));
  } catch (e) {
    await dropFile(file.uri);
    throw new AppError('VERIFY', `ব্যাকআপ ফাইল যাচাই ব্যর্থ: ${e.message}`);
  }

  const info = await fileInfo(file.uri);
  const entry = {
    id: newId('bak'),
    filename,
    uri: file.uri,
    created_at: created,
    size: info.size || utf8Length(text),
    kind,
    counts: doc.counts,
  };
  const list = await readHistory(db);
  const next = [entry, ...list];
  for (const old of next.slice(MAX_HISTORY)) await dropFile(old.uri);
  await saveSetting(HISTORY_KEY, JSON.stringify(next.slice(0, MAX_HISTORY)));
  return entry;
}

export async function readBackupText(entry) {
  const text = await readTextFromUri(entry.uri);
  if (!text) throw new AppError('MISSING', 'ব্যাকআপ ফাইলটি পাওয়া যায়নি।');
  return text;
}

// রিস্টোরের আগের পূর্বরূপ: যাচাই + বর্তমান ডেটার সাথে তুলনা
export async function previewBackup(text, size) {
  const { doc, meta } = parseBackup(text);
  const db = await getDb();
  const currentChecksum = computeChecksum(await readTables(db));
  return {
    meta: { ...meta, size: size || utf8Length(text) },
    same: currentChecksum === doc.checksum,
    current: await getCurrentCounts(),
  };
}

export async function restoreFromText(text) {
  const { doc } = parseBackup(text);
  const db = await getDb();

  // ডুপ্লিকেট আমদানি আটকানো
  if (computeChecksum(await readTables(db)) === doc.checksum) {
    throw new AppError('DUPLICATE', 'এই ব্যাকআপের ডেটা বর্তমান ডেটার সাথে হুবহু একই। রিস্টোরের দরকার নেই।');
  }

  // আগে বর্তমান ডেটার সুরক্ষা ব্যাকআপ: এটি ব্যর্থ হলে রিস্টোর শুরুই হয় না
  const safety = await createBackup({ kind: 'safety' });

  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const t of [...TABLES].reverse()) {
      if (t === 'settings') await txn.runAsync(`DELETE FROM settings WHERE key <> '${HISTORY_KEY}'`);
      else await txn.runAsync(`DELETE FROM ${t}`);
    }
    for (const t of TABLES) {
      const info = await txn.getAllAsync(`PRAGMA table_info(${t})`);
      const allowed = new Set(info.map((c) => c.name));
      for (const row of doc.tables[t]) {
        if (t === 'settings' && row.key === HISTORY_KEY) continue;
        const keys = Object.keys(row);
        const bad = keys.find((k) => !allowed.has(k));
        if (bad) throw new AppError('COLUMN', `"${t}" টেবিলে অজানা কলাম: ${bad}`);
        await txn.runAsync(
          `INSERT INTO ${t} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
          keys.map((k) => row[k])
        );
      }
    }
    await writeAudit(txn, 'backup', doc.checksum, 'restore', { safety_backup: safety.filename }, { backup_created_at: doc.created_at });
  });
  return { safety };
}
