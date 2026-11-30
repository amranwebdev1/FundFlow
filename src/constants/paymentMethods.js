export const PAYMENT_METHODS = [
  { value: 'cash', label: 'নগদ টাকা' },
  { value: 'bkash', label: 'বিকাশ' },
  { value: 'nagad', label: 'নগদ (অ্যাপ)' },
  { value: 'rocket', label: 'রকেট' },
  { value: 'bank', label: 'ব্যাংক' },
  { value: 'other', label: 'অন্যান্য' },
];

export const paymentMethodLabel = (v) =>
  PAYMENT_METHODS.find((m) => m.value === v)?.label || '';
