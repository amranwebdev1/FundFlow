import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppError } from '../utils/errors';
import { toEnDigits } from '../utils/money';

// লকের সব তথ্য নিরাপদ স্টোরেজে। ডাটাবেসে বা ব্যাকআপে যায় না।
const K = {
  enabled: 'ff_pin_enabled', hash: 'ff_pin_hash', salt: 'ff_pin_salt', len: 'ff_pin_len',
  rhash: 'ff_rec_hash', rsalt: 'ff_rec_salt', bio: 'ff_bio_enabled', delay: 'ff_lock_delay',
  fails: 'ff_pin_fails', until: 'ff_lock_until',
};
const ROUNDS = 400;
const FREE_TRIES = 5;
const WAIT_TIERS = [30, 60, 300, 900];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ৩২টি, 0/O/1/I বাদ

const get = (k) => SecureStore.getItemAsync(k);
const put = (k, v) => SecureStore.setItemAsync(k, String(v));
const drop = (k) => SecureStore.deleteItemAsync(k);

async function randomHex(n) {
  const b = await Crypto.getRandomBytesAsync(n);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

async function hashSecret(secret, salt) {
  let h = `${salt}:${secret}`;
  for (let i = 0; i < ROUNDS; i++) {
    h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${h}${salt}`);
  }
  return h;
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export const cleanPin = (raw) => toEnDigits(String(raw || '')).replace(/\s/g, '');

export function pinProblem(pin, length) {
  if (!new RegExp(`^\\d{${length}}$`).test(pin)) return `পিন ঠিক ${length}টি অঙ্কের হতে হবে।`;
  if (/^(\d)\1+$/.test(pin)) return 'সব অঙ্ক একই রকম পিন দুর্বল। অন্য পিন দিন।';
  if ('0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'ক্রমানুসারে সাজানো পিন (যেমন 1234) দুর্বল। অন্য পিন দিন।';
  return null;
}

async function clearAll() {
  for (const k of Object.values(K)) {
    try {
      await drop(k);
    } catch (e) {
      // না থাকলেও সমস্যা নেই
    }
  }
}

async function lockoutRemaining() {
  const until = Number((await get(K.until)) || 0);
  return Math.max(0, until - Date.now());
}

async function registerFail() {
  const f = Number((await get(K.fails)) || 0) + 1;
  await put(K.fails, f);
  let ms = 0;
  if (f >= FREE_TRIES) {
    ms = WAIT_TIERS[Math.min(f - FREE_TRIES, WAIT_TIERS.length - 1)] * 1000;
    await put(K.until, Date.now() + ms);
  }
  return { fails: f, ms, attemptsLeft: Math.max(0, FREE_TRIES - f) };
}

async function resetFails() {
  await put(K.fails, 0);
  try {
    await drop(K.until);
  } catch (e) {
    // থাকতে নাও পারে
  }
}

export async function getSecurityState() {
  const enabled = (await get(K.enabled)) === '1' && Boolean(await get(K.hash));
  return {
    pinEnabled: enabled,
    pinLength: Number((await get(K.len)) || 4),
    bioEnabled: enabled && (await get(K.bio)) === '1',
    delaySec: Number((await get(K.delay)) || 30),
  };
}

export async function getLockoutMs() {
  return lockoutRemaining();
}

async function newRecoveryCode() {
  const bytes = await Crypto.getRandomBytesAsync(12);
  const raw = Array.from(bytes, (b) => CODE_CHARS[b & 31]).join('');
  const salt = await randomHex(16);
  await put(K.rsalt, salt);
  await put(K.rhash, await hashSecret(raw, salt));
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

// ফেরত: রিকভারি কোড (একবারই দেখানোর জন্য)
export async function setupPin(pin, length) {
  const problem = pinProblem(pin, length);
  if (problem) throw new AppError('WEAK', problem);
  const salt = await randomHex(16);
  await put(K.salt, salt);
  await put(K.hash, await hashSecret(pin, salt));
  await put(K.len, length);
  await put(K.enabled, '1');
  if (!(await get(K.delay))) await put(K.delay, 30);
  await resetFails();
  return newRecoveryCode();
}

// ফেরত: { ok, lockedMs?, attemptsLeft? }
export async function verifyPin(pin) {
  const wait = await lockoutRemaining();
  if (wait > 0) return { ok: false, lockedMs: wait };
  const salt = await get(K.salt);
  const hash = await get(K.hash);
  if (!salt || !hash) return { ok: false, error: 'পিন সেট করা নেই।' };
  if (safeEqual(await hashSecret(pin, salt), hash)) {
    await resetFails();
    return { ok: true };
  }
  const r = await registerFail();
  return { ok: false, attemptsLeft: r.attemptsLeft, lockedMs: r.ms };
}

export async function changePin(oldPin, newPin, length) {
  const v = await verifyPin(oldPin);
  if (!v.ok) return v;
  const problem = pinProblem(newPin, length);
  if (problem) throw new AppError('WEAK', problem);
  const salt = await randomHex(16);
  await put(K.salt, salt);
  await put(K.hash, await hashSecret(newPin, salt));
  await put(K.len, length);
  return { ok: true };
}

export async function disableLock(pin) {
  const v = await verifyPin(pin);
  if (!v.ok) return v;
  await clearAll();
  return { ok: true };
}

export async function regenerateRecovery(pin) {
  const v = await verifyPin(pin);
  if (!v.ok) return v;
  return { ok: true, code: await newRecoveryCode() };
}

// পিন ভুলে গেলে: সঠিক রিকভারি কোডে লক বন্ধ হয়ে যায়
export async function recoverWithCode(rawCode) {
  const wait = await lockoutRemaining();
  if (wait > 0) return { ok: false, lockedMs: wait };
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const salt = await get(K.rsalt);
  const hash = await get(K.rhash);
  if (!salt || !hash) return { ok: false, error: 'রিকভারি কোড সেট করা নেই।' };
  if (code.length === 12 && safeEqual(await hashSecret(code, salt), hash)) {
    await clearAll();
    return { ok: true };
  }
  const r = await registerFail();
  return { ok: false, attemptsLeft: r.attemptsLeft, lockedMs: r.ms };
}

export async function setLockDelay(sec) {
  await put(K.delay, sec);
}

export async function biometricStatus() {
  try {
    const hardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = hardware ? await LocalAuthentication.isEnrolledAsync() : false;
    return { available: hardware && enrolled, hardware, enrolled };
  } catch (e) {
    return { available: false, hardware: false, enrolled: false };
  }
}

export async function authenticateBiometric(message) {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: message || 'FundFlow খুলতে যাচাই করুন',
      cancelLabel: 'বাতিল',
      disableDeviceFallback: true,
    });
    return r.success === true;
  } catch (e) {
    return false;
  }
}

export async function setBiometricEnabled(on) {
  await put(K.bio, on ? '1' : '0');
}
