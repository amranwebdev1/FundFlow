import { File, Paths } from 'expo-file-system';
import { fileInfo, probe } from './fileCheck';

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(b64) {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = CHARS.indexOf(clean[i]);
    const b = CHARS.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? CHARS.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? CHARS.indexOf(clean[i + 3]) : -1;
    out[o++] = (a << 2) | (b >> 4);
    if (c >= 0) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) out[o++] = ((c & 3) << 6) | d;
  }
  return out.slice(0, o);
}

// ফাইলটি নির্দিষ্ট ফোল্ডারে কপি। প্রথমে সরাসরি কপি, না হলে fetch দিয়ে পড়ে লেখা।
export async function copyToDir(baseDir, uri, filename) {
  const dst = new File(baseDir, filename);
  try {
    if (await probe(dst, 'exists')) await dst.delete();
  } catch (e) {
    // পুরনো ফাইল মোছা না গেলেও চলবে
  }

  try {
    await new File(uri).copy(dst);
    const info = await fileInfo(dst.uri);
    if (info.ok && info.exists !== false && info.size !== 0) return dst.uri;
  } catch (e) {
    // নিচের পথে চেষ্টা
  }

  const res = await fetch(uri);
  const blob = await res.blob();
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
    r.readAsDataURL(blob);
  });
  const b64 = dataUrl.split(',')[1] || '';
  if (!b64) throw new Error('ফাইলের বিষয়বস্তু খালি।');
  await dst.create();
  await dst.write(base64ToBytes(b64));
  return dst.uri;
}

// Expo Go-র নিষেধাজ্ঞা এড়াতে (PDF শেয়ার ইত্যাদি)
export const copyToScopedCache = (uri, filename) => copyToDir(Paths.cache, uri, filename);

// স্থায়ী সংরক্ষণ (রশিদের ছবি)
export const copyToDocuments = (uri, filename) => copyToDir(Paths.document, uri, filename);
