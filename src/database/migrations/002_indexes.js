// শুধু ইনডেক্স যোগ: ডেটার কাঠামো বদলায় না, তাই v1 ব্যাকআপও রিস্টোর করা যায়
export default {
  version: 2,
  name: 'performance_indexes',
  sql: `
CREATE INDEX IF NOT EXISTS idx_tx_status ON transactions(status);
CREATE INDEX IF NOT EXISTS idx_tx_occurred ON transactions(occurred_at);
CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_tx_person_type ON transactions(person_id, type, status);
CREATE INDEX IF NOT EXISTS idx_rep_person ON repayments(person_id);
CREATE INDEX IF NOT EXISTS idx_rep_fund ON repayments(fund_id);
CREATE INDEX IF NOT EXISTS idx_rep_paid ON repayments(paid_at);
CREATE INDEX IF NOT EXISTS idx_trf_occurred ON transfers(occurred_at);
CREATE INDEX IF NOT EXISTS idx_trf_from ON transfers(from_fund_id);
CREATE INDEX IF NOT EXISTS idx_trf_to ON transfers(to_fund_id);
CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status);
CREATE INDEX IF NOT EXISTS idx_loans_date ON loans(loan_date);
CREATE INDEX IF NOT EXISTS idx_att_tx ON attachments(transaction_id);
CREATE INDEX IF NOT EXISTS idx_cat_status ON categories(status);
`,
};
