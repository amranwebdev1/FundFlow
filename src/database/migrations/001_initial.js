export default {
  version: 1,
  name: 'initial_schema',
  sql: `
CREATE TABLE funds (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'custom',
  color TEXT,
  icon TEXT,
  opening_balance INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_funds_name ON funds(name COLLATE NOCASE);

CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_people_name ON people(full_name);
CREATE INDEX idx_people_phone ON people(phone);
CREATE INDEX idx_people_whatsapp ON people(whatsapp);

CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'expense',
  is_default INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE transfers (
  id TEXT PRIMARY KEY NOT NULL,
  from_fund_id TEXT NOT NULL REFERENCES funds(id),
  to_fund_id TEXT NOT NULL REFERENCES funds(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT,
  occurred_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reversed')),
  created_at TEXT NOT NULL,
  CHECK (from_fund_id <> to_fund_id)
);

CREATE TABLE loans (
  id TEXT PRIMARY KEY NOT NULL,
  person_id TEXT NOT NULL REFERENCES people(id),
  fund_id TEXT NOT NULL REFERENCES funds(id),
  principal INTEGER NOT NULL CHECK (principal > 0),
  interest_rate REAL NOT NULL DEFAULT 0,
  loan_date TEXT NOT NULL,
  due_date TEXT,
  description TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','partially_repaid','fully_repaid','overdue','cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_loans_person ON loans(person_id);
CREATE INDEX idx_loans_fund ON loans(fund_id);

CREATE TABLE repayments (
  id TEXT PRIMARY KEY NOT NULL,
  loan_id TEXT NOT NULL REFERENCES loans(id),
  person_id TEXT NOT NULL REFERENCES people(id),
  fund_id TEXT NOT NULL REFERENCES funds(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  paid_at TEXT NOT NULL,
  payment_method TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reversed')),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_repayments_loan ON repayments(loan_id);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('credit','debit')),
  fund_id TEXT NOT NULL REFERENCES funds(id),
  person_id TEXT REFERENCES people(id),
  category_id TEXT REFERENCES categories(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT,
  notes TEXT,
  payment_method TEXT,
  occurred_at TEXT NOT NULL,
  reference_id TEXT,
  transfer_id TEXT REFERENCES transfers(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reversed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_tx_fund_date ON transactions(fund_id, occurred_at);
CREATE INDEX idx_tx_person ON transactions(person_id);
CREATE INDEX idx_tx_type ON transactions(type);
CREATE INDEX idx_tx_reference ON transactions(reference_id);
CREATE INDEX idx_tx_transfer ON transactions(transfer_id);

CREATE TABLE attachments (
  id TEXT PRIMARY KEY NOT NULL,
  transaction_id TEXT NOT NULL REFERENCES transactions(id),
  file_uri TEXT NOT NULL,
  mime_type TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);

INSERT INTO categories (id, name_bn, name_en, type, is_default, created_at) VALUES
 ('cat_food','খাবার','Food','expense',1,datetime('now')),
 ('cat_transport','যাতায়াত','Transport','expense',1,datetime('now')),
 ('cat_shopping','কেনাকাটা','Shopping','expense',1,datetime('now')),
 ('cat_rent','ভাড়া','Rent','expense',1,datetime('now')),
 ('cat_medical','চিকিৎসা','Medical','expense',1,datetime('now')),
 ('cat_education','শিক্ষা','Education','expense',1,datetime('now')),
 ('cat_business','ব্যবসা','Business','expense',1,datetime('now')),
 ('cat_utilities','ইউটিলিটি','Utilities','expense',1,datetime('now')),
 ('cat_other','অন্যান্য','Other','expense',1,datetime('now'));

INSERT INTO settings (key, value) VALUES
 ('language','bn'),
 ('numerals','bn'),
 ('theme','system'),
 ('hide_balances','0'),
 ('allow_overdraft','0'),
 ('currency','BDT');
`,
};
