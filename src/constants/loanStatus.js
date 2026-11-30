export const LOAN_STATUS_LABELS = {
  active: 'চলমান',
  partially_repaid: 'আংশিক ফেরত',
  fully_repaid: 'সম্পূর্ণ ফেরত',
  overdue: 'মেয়াদোত্তীর্ণ',
  cancelled: 'বাতিল',
};

export const loanStatusLabel = (s) => LOAN_STATUS_LABELS[s] || s;

export function loanStatusColor(s, colors) {
  switch (s) {
    case 'active': return colors.loan;
    case 'partially_repaid': return colors.repayment;
    case 'fully_repaid': return colors.income;
    case 'overdue': return colors.expense;
    default: return colors.textMuted;
  }
}
