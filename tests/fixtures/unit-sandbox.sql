-- TEST ONLY: explicit SQLite contract, not a translated production migration.
CREATE TABLE tb_group (
  id INTEGER PRIMARY KEY,
  nama_group TEXT NOT NULL
);
CREATE TABLE auth_accounts (
  id INTEGER PRIMARY KEY,
  login_id TEXT NOT NULL UNIQUE,
  role_key TEXT NOT NULL CHECK (role_key IN ('unit', 'hr'))
);
CREATE TABLE auth_account_group_scope (
  account_id INTEGER NOT NULL REFERENCES auth_accounts(id),
  group_id INTEGER NOT NULL REFERENCES tb_group(id),
  PRIMARY KEY (account_id, group_id)
);
CREATE TABLE tb_karyawan (
  id INTEGER PRIMARY KEY,
  nama TEXT NOT NULL
);
CREATE TABLE tb_employee_group (
  karyawan_id INTEGER PRIMARY KEY REFERENCES tb_karyawan(id),
  group_id INTEGER NOT NULL REFERENCES tb_group(id)
);
CREATE TABLE machine_identity (
  sn TEXT NOT NULL,
  pin TEXT NOT NULL,
  employee_id INTEGER NOT NULL REFERENCES tb_karyawan(id),
  PRIMARY KEY (sn, pin)
);
CREATE TABLE raw_scans (
  id INTEGER PRIMARY KEY,
  sn TEXT NOT NULL,
  pin TEXT NOT NULL,
  scanned_at TEXT NOT NULL,
  FOREIGN KEY (sn, pin) REFERENCES machine_identity(sn, pin),
  UNIQUE (sn, pin, scanned_at)
);
CREATE TRIGGER raw_scans_no_update BEFORE UPDATE ON raw_scans
BEGIN SELECT RAISE(ABORT, 'Raw scans are immutable'); END;
CREATE TRIGGER raw_scans_no_delete BEFORE DELETE ON raw_scans
BEGIN SELECT RAISE(ABORT, 'Raw scans are immutable'); END;
CREATE TABLE schedule_proposals (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES tb_group(id),
  month TEXT NOT NULL,
  requester_account_id INTEGER NOT NULL REFERENCES auth_accounts(id),
  base_version INTEGER NOT NULL CHECK (base_version >= 0),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  status TEXT NOT NULL CHECK (status IN ('submitted', 'approved', 'published', 'rejected')),
  approver_account_id INTEGER REFERENCES auth_accounts(id)
);
CREATE TRIGGER proposals_frozen BEFORE UPDATE OF payload, group_id, month,
  requester_account_id, base_version ON schedule_proposals
BEGIN SELECT RAISE(ABORT, 'Submitted snapshot is immutable'); END;
CREATE TABLE published_schedule (
  group_id INTEGER NOT NULL REFERENCES tb_group(id),
  month TEXT NOT NULL,
  version INTEGER NOT NULL,
  proposal_id INTEGER NOT NULL REFERENCES schedule_proposals(id),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (group_id, month)
);
CREATE TABLE attendance_clarifications (
  id INTEGER PRIMARY KEY,
  requester_account_id INTEGER NOT NULL REFERENCES auth_accounts(id),
  group_id INTEGER NOT NULL REFERENCES tb_group(id),
  employee_id INTEGER NOT NULL REFERENCES tb_karyawan(id),
  work_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'approved', 'rejected')),
  reviewer_account_id INTEGER REFERENCES auth_accounts(id),
  decision_note TEXT
);
CREATE TABLE sandbox_audit (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES auth_accounts(id),
  group_id INTEGER NOT NULL REFERENCES tb_group(id),
  action TEXT NOT NULL,
  entity_id INTEGER NOT NULL
);
