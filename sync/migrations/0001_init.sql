-- sessions keeps a hash of each sign-in token. docs keeps memos and people as JSON, one row each.
-- seq grows with every write of an account, so a device asks only for what changed since it last looked.
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, sub TEXT NOT NULL, made INTEGER NOT NULL, used INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_used ON sessions (used);
CREATE TABLE IF NOT EXISTS docs (sub TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, last INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL, PRIMARY KEY (sub, id));
CREATE INDEX IF NOT EXISTS docs_seq ON docs (sub, seq);
-- How many times an account used transcription or summaries on a day.
CREATE TABLE IF NOT EXISTS usage (sub TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (sub, day));
