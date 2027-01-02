-- Additive storage for Seller Studio; existing authentication tables remain intact.
CREATE TABLE IF NOT EXISTS seller_workspaces (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seller_members (
  workspace_id TEXT NOT NULL, user_id TEXT NOT NULL, email TEXT NOT NULL,
  name TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  joined TEXT NOT NULL, PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS seller_records (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, kind TEXT NOT NULL,
  payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL, updated TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS seller_records_workspace ON seller_records(workspace_id,updated);
CREATE TABLE IF NOT EXISTS seller_invitations (
  hash TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, email TEXT NOT NULL,
  role TEXT NOT NULL, expires TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS seller_file_objects (key TEXT PRIMARY KEY, data BYTEA NOT NULL);
CREATE TABLE IF NOT EXISTS buyer_users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  password_hash TEXT NOT NULL, salt TEXT NOT NULL, created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS buyer_sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE,
  expires BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS buyer_sessions_user ON buyer_sessions(user_id);
CREATE TABLE IF NOT EXISTS buyer_state (
  user_id TEXT PRIMARY KEY REFERENCES buyer_users(id) ON DELETE CASCADE,
  payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0
);
-- Home Planner designs a buyer keeps in their account: the plan settings and the design edited in the 2D/3D editor, as JSON.
CREATE TABLE IF NOT EXISTS buyer_house_plans (
  id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated BIGINT NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS buyer_house_plans_user ON buyer_house_plans(user_id,updated);
CREATE TABLE IF NOT EXISTS buyer_enquiries (
  id TEXT PRIMARY KEY, buyer_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL, property_id TEXT NOT NULL, created TEXT NOT NULL,
  UNIQUE(buyer_id,request_id)
);
CREATE INDEX IF NOT EXISTS buyer_enquiries_user ON buyer_enquiries(buyer_id,created);
CREATE TABLE IF NOT EXISTS buyer_rate_limits (
  key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires BIGINT NOT NULL
);
