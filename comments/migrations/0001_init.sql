CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  is_admin INTEGER NOT NULL DEFAULT 0,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  post TEXT NOT NULL,
  parent_id INTEGER REFERENCES comments(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  anchor TEXT,                 -- JSON {quote, prefix, suffix, start} for comments on selected text
  body TEXT NOT NULL DEFAULT '',
  audio_key TEXT,
  audio_type TEXT,
  audio_seconds REAL,
  transcript TEXT,
  transcript_status TEXT,      -- pending | done | failed
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  edited_at TEXT,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX comments_post ON comments(post);

-- Previous versions of edited comments (only Calum can read them).
CREATE TABLE comment_edits (
  id INTEGER PRIMARY KEY,
  comment_id INTEGER NOT NULL REFERENCES comments(id),
  body TEXT NOT NULL,
  replaced_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE reactions (
  comment_id INTEGER NOT NULL REFERENCES comments(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  emoji TEXT NOT NULL,
  PRIMARY KEY (comment_id, user_id, emoji)
);
