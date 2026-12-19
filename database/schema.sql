-- PhishDesk – Aditya Campus Shield
-- Relational Database Schema (SQLite 3 / Node 22 node:sqlite; portable to PostgreSQL)
-- Scope: Participating Aditya Degree Colleges across Andhra Pradesh and Telangana.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS states (
  code TEXT PRIMARY KEY CHECK (code IN ('AP', 'TS')),
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS campuses (
  id TEXT PRIMARY KEY,
  state_code TEXT NOT NULL REFERENCES states(code) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  district TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  duration_years INTEGER NOT NULL DEFAULT 3 CHECK (duration_years BETWEEN 1 AND 5),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approved_domains (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL UNIQUE,
  campus_id TEXT REFERENCES campuses(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approved_student_ids (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE,
  campus_id TEXT REFERENCES campuses(id) ON DELETE SET NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  student_year TEXT NOT NULL DEFAULT '',
  claimed_by_user_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  student_id TEXT UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'reviewer', 'admin')),
  password_hash TEXT NOT NULL,
  state_code TEXT REFERENCES states(code) ON DELETE SET NULL,
  campus_id TEXT REFERENCES campuses(id) ON DELETE SET NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  student_year TEXT,
  verification_method TEXT NOT NULL DEFAULT 'admin_created',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS threat_reports (
  id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  state_code TEXT NOT NULL REFERENCES states(code) ON DELETE RESTRICT,
  campus_id TEXT NOT NULL REFERENCES campuses(id) ON DELETE RESTRICT,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  student_year TEXT,
  scam_category TEXT NOT NULL,
  submitted_url TEXT NOT NULL DEFAULT '',
  normalized_url TEXT NOT NULL DEFAULT '',
  url_hash TEXT NOT NULL DEFAULT '',
  message_text TEXT NOT NULL DEFAULT '',
  sender_info TEXT NOT NULL DEFAULT '',
  preliminary_score INTEGER NOT NULL DEFAULT 0,
  preliminary_level TEXT NOT NULL DEFAULT 'Low Risk',
  preliminary_summary TEXT NOT NULL DEFAULT '[]',
  sensitive_warning_acknowledged INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('Submitted', 'Under Review', 'Verified', 'Closed')),
  verdict TEXT CHECK (verdict IN ('Safe', 'Suspicious', 'Confirmed Scam') OR verdict IS NULL),
  reviewer_explanation TEXT NOT NULL DEFAULT '',
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS report_evidence (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES threat_reports(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152),
  sha256_hex TEXT NOT NULL,
  uploaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviewer_decisions (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES threat_reports(id) ON DELETE CASCADE,
  reviewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  verdict TEXT CHECK (verdict IN ('Safe', 'Suspicious', 'Confirmed Scam') OR verdict IS NULL),
  explanation TEXT NOT NULL,
  alert_published INTEGER NOT NULL DEFAULT 0,
  decided_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campus_alerts (
  id TEXT PRIMARY KEY,
  source_report_id TEXT NOT NULL REFERENCES threat_reports(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  safety_advice TEXT NOT NULL,
  scam_category TEXT NOT NULL,
  state_code TEXT NOT NULL REFERENCES states(code) ON DELETE RESTRICT,
  campus_id TEXT REFERENCES campuses(id) ON DELETE SET NULL,
  branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
  defanged_indicator TEXT NOT NULL DEFAULT '',
  url_hash TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL CHECK (severity IN ('High', 'Critical')),
  status TEXT NOT NULL CHECK (status IN ('published', 'archived')),
  published_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scan_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  input_type TEXT NOT NULL CHECK (input_type IN ('url', 'message', 'combined')),
  defanged_preview TEXT NOT NULL,
  risk_score INTEGER NOT NULL,
  risk_level TEXT NOT NULL,
  finding_count INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS safety_tips (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_campuses_state ON campuses(state_code, active);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON threat_reports(reporter_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_url_hash ON threat_reports(url_hash);
CREATE INDEX IF NOT EXISTS idx_reports_status ON threat_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_campus ON threat_reports(state_code, campus_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_alerts_filters ON campus_alerts(status, state_code, campus_id, branch_id, scam_category);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
