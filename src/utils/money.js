const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export const toBnDigits = (s) => String(s).replace(/\d/g, (d) => BN[d]);
export const toEnDigits = (s) =>
  String(s).replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));

// "১২৩.৫" বা "123.50" -> 12350 (পয়সা)। ভুল ইনপুটে null।
export function parseToPaisa(input) {
  const s = toEnDigits(String(input ?? '').trim()).replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return parseInt(whole, 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
}

// বাংলাদেশি গ্রুপিং: 12,34,567
export function formatMoney(paisa, { numerals = 'bn', hidden = false, symbol = true } = {}) {
  if (hidden) return `${symbol ? '৳ ' : ''}••••`;
  const neg = paisa < 0;
  const abs = Math.abs(paisa);
  const whole = String(Math.floor(abs / 100));
  const frac = abs % 100;
  let s = whole;
  if (whole.length > 3) {
    const last3 = whole.slice(-3);
    const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    s = `${rest},${last3}`;
  }
  if (frac) s += `.${String(frac).padStart(2, '0')}`;
  if (numerals === 'bn') s = toBnDigits(s);
  return `${neg ? '-' : ''}${symbol ? '৳' : ''}${s}`;
}

// 12350 -> "123.5", 12300 -> "123" (ফর্মে দেখানোর জন্য)
export function paisaToInput(p) {
  const w = Math.floor(p / 100);
  const f = p % 100;
  return f ? `${w}.${String(f).padStart(2, '0').replace(/0$/, '')}` : String(w);
}
