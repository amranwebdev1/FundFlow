export const TX = {
  DEPOSIT: 'deposit',
  EXPENSE: 'expense',
  LOAN_DISBURSEMENT: 'loan_disbursement',
  LOAN_REPAYMENT: 'loan_repayment',
  TRANSFER_IN: 'transfer_in',
  TRANSFER_OUT: 'transfer_out',
  ADJUSTMENT: 'adjustment',
};

// ক্রেডিট = ফান্ডে টাকা বাড়ে, ডেবিট = কমে
export const DIRECTION = {
  [TX.DEPOSIT]: 'credit',
  [TX.EXPENSE]: 'debit',
  [TX.LOAN_DISBURSEMENT]: 'debit',
  [TX.LOAN_REPAYMENT]: 'credit',
  [TX.TRANSFER_IN]: 'credit',
  [TX.TRANSFER_OUT]: 'debit',
  // ADJUSTMENT: দিক ব্যবহারকারী নির্ধারণ করবে
};
