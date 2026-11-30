export const BOM = '\uFEFF';
const pad = (n) => String(n).padStart(2, '0');

// পয়সা -> "1250.50" (প্রতীক ছাড়া, ইংরেজি সংখ্যা)
export function moneyCell(p) {
  if (p === null || p === undefined || p === '') return '';
  const neg = p < 0;
  const a = Math.abs(p);
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${pad(a % 100)}`;
}

export const dtCell = (iso) => (iso ? iso.slice(0, 16).replace('T', ' ') : '');
export const dateCell = (iso) => (iso ? iso.slice(0, 10) : '');

export function escapeCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // সূত্র হিসেবে চলে যাওয়া আটকানো (সংখ্যা/ফোন নম্বরের মতো মান বাদে)
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d\s.\-]*$/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers, rows) {
  const lines = [headers, ...rows].map((r) => r.map(escapeCell).join(','));
  return `${BOM}${lines.join('\r\n')}\r\n`;
}
