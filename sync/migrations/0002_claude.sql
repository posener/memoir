-- claude_codes: one-time codes, each good for a few minutes, that Claude trades for tokens right after the person allows it.
CREATE TABLE IF NOT EXISTS claude_codes (hash TEXT PRIMARY KEY, sub TEXT NOT NULL, challenge TEXT NOT NULL, redirect TEXT NOT NULL, until INTEGER NOT NULL);
-- claude_links: each connection to Claude. access and refresh are hashes of its current tokens, old is the refresh token
-- before the last trade, and turned is when that trade was.
CREATE TABLE IF NOT EXISTS claude_links (id TEXT PRIMARY KEY, sub TEXT NOT NULL, access TEXT NOT NULL, until INTEGER NOT NULL, refresh TEXT NOT NULL, old TEXT, turned INTEGER NOT NULL, made INTEGER NOT NULL, used INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS claude_links_access ON claude_links (access);
CREATE UNIQUE INDEX IF NOT EXISTS claude_links_refresh ON claude_links (refresh);
CREATE INDEX IF NOT EXISTS claude_links_old ON claude_links (old);
CREATE INDEX IF NOT EXISTS claude_links_sub ON claude_links (sub);
