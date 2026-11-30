import { File } from 'expo-file-system';

// ফাইল থেকে টেক্সট পড়া: প্রথমে File API, না হলে fetch
export async function readTextFromUri(uri) {
  try {
    const text = await new File(uri).text();
    if (typeof text === 'string') return text;
  } catch (e) {
    // নিচে fetch দিয়ে চেষ্টা
  }
  const res = await fetch(uri);
  return res.text();
}

export function utf8Length(str) {
  let n = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

export function formatSize(bytes, numerals = 'bn') {
  const kb = bytes / 1024;
  const out = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  return numerals === 'bn' ? out.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : out;
}
