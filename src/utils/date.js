import { toBnDigits } from './money';

const pad = (n) => String(n).padStart(2, '0');

// দেখানোর ধরন: dmy = দিন/মাস/বছর, ymd = বছর-মাস-দিন, mdy = মাস/দিন/বছর
let DATE_FORMAT = 'dmy';
export function setDateFormat(f) {
  DATE_FORMAT = ['dmy', 'ymd', 'mdy'].includes(f) ? f : 'dmy';
}

function datePart(iso) {
  const y = iso.slice(0, 4);
  const m = iso.slice(5, 7);
  const d = iso.slice(8, 10);
  if (DATE_FORMAT === 'ymd') return `${y}-${m}-${d}`;
  if (DATE_FORMAT === 'mdy') return `${m}/${d}/${y}`;
  return `${d}/${m}/${y}`;
}

// আঞ্চলিক সময়, "YYYY-MM-DDTHH:mm:ss"। এই ফরম্যাটে স্ট্রিং তুলনা করলেই তারিখের ক্রম মেলে।
export function localIso(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const todayStr = () => localIso().slice(0, 10);

export function isValidDateStr(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

// আজকের তারিখ হলে বর্তমান সময়, নইলে দুপুর ১২টা
export function dateStrToIso(s) {
  return s === todayStr() ? localIso() : `${s}T12:00:00`;
}

export function formatDateTime(iso, numerals = 'bn') {
  if (!iso) return '';
  const out = `${datePart(iso)} ${iso.slice(11, 16)}`;
  return numerals === 'bn' ? toBnDigits(out) : out;
}

export function formatDate(iso, numerals = 'bn') {
  if (!iso) return '';
  const out = datePart(iso);
  return numerals === 'bn' ? toBnDigits(out) : out;
}

// সপ্তাহ শুরু শনিবার
export function getRange(period, custom) {
  if (period === 'custom') {
    return { from: `${custom.from}T00:00:00`, to: `${custom.to}T23:59:59` };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let from = today;
  if (period === 'week') {
    from = new Date(today);
    from.setDate(today.getDate() - ((today.getDay() + 1) % 7));
  } else if (period === 'month') {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (period === 'year') {
    from = new Date(now.getFullYear(), 0, 1);
  }
  return {
    from: `${localIso(from).slice(0, 10)}T00:00:00`,
    to: `${localIso(today).slice(0, 10)}T23:59:59`,
  };
}
