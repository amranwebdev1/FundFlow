import { File } from 'expo-file-system';

async function probe(file, prop) {
  const v = file[prop];
  return typeof v === 'function' ? await file[prop]() : v;
}

// ফেরত: 0 = ফাইল নেই/খালি, সংখ্যা = আকার, null = আকার জানা যায়নি (ব্যর্থ ধরা হয় না)
export async function fileSize(uri) {
  try {
    const f = new File(uri);
    const exists = await probe(f, 'exists');
    if (exists === false) return 0;
    const size = await probe(f, 'size');
    return typeof size === 'number' ? size : null;
  } catch (e) {
    return null;
  }
}

// বিস্তারিত অবস্থা: কোন যাচাই কী উত্তর দিল তা সহ
export async function fileInfo(uri) {
  const out = { exists: undefined, size: null, error: null };
  try {
    const f = new File(uri);
    try {
      out.exists = await probe(f, 'exists');
    } catch (e) {
      out.error = `exists: ${e?.message || e}`;
    }
    try {
      const s = await probe(f, 'size');
      if (typeof s === 'number') out.size = s;
    } catch (e) {
      out.error = `${out.error ? `${out.error}; ` : ''}size: ${e?.message || e}`;
    }
  } catch (e) {
    out.error = e?.message || String(e);
  }
  const ok = out.exists !== false && (out.size === null || out.size > 0);
  return {
    ...out,
    ok,
    detail: `exists=${String(out.exists)}, size=${String(out.size)}${out.error ? `, err=${out.error}` : ''}`,
  };
}

export { probe };
