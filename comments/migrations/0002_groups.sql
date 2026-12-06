-- Group invite links: one link for a whole group of friends. Each person who opens it
-- picks a name and gets their own personal token (a row in users).
CREATE TABLE groups (
  id INTEGER PRIMARY KEY,
  label TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  max_members INTEGER NOT NULL DEFAULT 50,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
ALTER TABLE users ADD COLUMN group_id INTEGER REFERENCES groups(id);
