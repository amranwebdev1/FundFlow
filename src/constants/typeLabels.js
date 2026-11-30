export const TYPE_LABELS = {
  opening_balance: 'প্রারম্ভিক ব্যালেন্স',
  deposit: 'ডিপোজিট',
  expense: 'খরচ',
  loan_disbursement: 'ঋণ প্রদান',
  loan_repayment: 'ঋণ ফেরত',
  transfer_in: 'ট্রান্সফার (প্রাপ্তি)',
  transfer_out: 'ট্রান্সফার (প্রদান)',
  adjustment: 'সমন্বয়',
};

export const typeLabel = (t) => TYPE_LABELS[t] || t;

export function typeColor(t, colors) {
  switch (t) {
    case 'deposit': return colors.income;
    case 'expense': return colors.expense;
    case 'loan_disbursement': return colors.loan;
    case 'loan_repayment': return colors.repayment;
    default: return colors.textMuted;
  }
}
