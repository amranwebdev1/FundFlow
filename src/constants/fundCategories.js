export const FUND_CATEGORIES = [
  { value: 'personal', label: 'ব্যক্তিগত' },
  { value: 'business', label: 'ব্যবসা' },
  { value: 'family', label: 'পরিবার' },
  { value: 'friends', label: 'বন্ধু' },
  { value: 'community', label: 'কমিউনিটি' },
  { value: 'custom', label: 'অন্যান্য' },
];

export const FUND_COLORS = ['#047857', '#2563EB', '#EA580C', '#7C3AED', '#DC2626', '#0891B2', '#CA8A04', '#475569'];

export const fundCategoryLabel = (v) =>
  FUND_CATEGORIES.find((c) => c.value === v)?.label || 'অন্যান্য';
