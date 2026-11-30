// সংরক্ষিত status-এর ওপর ভরসা না করে প্রতিবার হিসাব করা অবস্থা
export function deriveLoanStatus(loan, today) {
  if (loan.status === 'cancelled') return 'cancelled';
  const repaid = loan.repaid || 0;
  if (loan.principal - repaid <= 0) return 'fully_repaid';
  if (loan.due_date && loan.due_date.slice(0, 10) < today) return 'overdue';
  if (repaid > 0) return 'partially_repaid';
  return 'active';
}
