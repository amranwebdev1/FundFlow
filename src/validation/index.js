import { AppError } from '../utils/errors';

export function requireText(value, label, max = 100) {
  const v = String(value ?? '').trim();
  if (!v) throw new AppError('REQUIRED', `${label} দিতে হবে।`);
  if (v.length > max) throw new AppError('TOO_LONG', `${label} সর্বোচ্চ ${max} অক্ষরের হতে পারে।`);
  return v;
}

export function optionalText(value, max = 500) {
  const v = String(value ?? '').trim();
  if (v.length > max) throw new AppError('TOO_LONG', `লেখা সর্বোচ্চ ${max} অক্ষরের হতে পারে।`);
  return v || null;
}

export function requireAmount(n, label = 'পরিমাণ') {
  if (!Number.isInteger(n) || n <= 0) {
    throw new AppError('INVALID_AMOUNT', `${label} শূন্যের বেশি হতে হবে।`);
  }
  if (n > 9_000_000_000_000) throw new AppError('INVALID_AMOUNT', `${label} অনেক বেশি বড়।`);
  return n;
}

export function requireOpeningBalance(n) {
  if (!Number.isInteger(n) || n < 0) {
    throw new AppError('INVALID_AMOUNT', 'প্রারম্ভিক ব্যালেন্স ঋণাত্মক হতে পারবে না।');
  }
  if (n > 9_000_000_000_000) throw new AppError('INVALID_AMOUNT', 'প্রারম্ভিক ব্যালেন্স অনেক বেশি বড়।');
  return n;
}
