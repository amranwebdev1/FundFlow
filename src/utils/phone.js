import { toEnDigits } from './money';

// ফলাফল: { ok, value, error }। ফাঁকা হলে ok=true, value=null।
export function normalizePhone(raw) {
  const s = toEnDigits(String(raw ?? '')).replace(/[\s\-().]/g, '');
  if (!s) return { ok: true, value: null };
  if (!/^\+?\d+$/.test(s)) {
    return { ok: false, error: 'নম্বরে শুধু অঙ্ক (এবং শুরুতে +) থাকতে পারে।' };
  }
  if (/^01[3-9]\d{8}$/.test(s)) return { ok: true, value: s };
  if (/^\+?8801[3-9]\d{8}$/.test(s)) return { ok: true, value: s };
  const digits = s.replace('+', '');
  if (s.startsWith('+') && digits.length >= 8 && digits.length <= 15) return { ok: true, value: s };
  return { ok: false, error: 'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678 বা +8801712345678)।' };
}

// wa.me-এর জন্য আন্তর্জাতিক ফরম্যাট, + ছাড়া
export function toWhatsAppNumber(value) {
  if (/^01[3-9]\d{8}$/.test(value)) return `880${value.slice(1)}`;
  return value.replace('+', '');
}
