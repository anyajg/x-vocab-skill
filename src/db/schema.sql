PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS app_state (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  open_id    TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  locale     TEXT NOT NULL DEFAULT 'zh-CN'
);

CREATE TABLE IF NOT EXISTS known_words (
  open_id    TEXT NOT NULL REFERENCES users(open_id) ON DELETE CASCADE,
  lemma      TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (open_id, lemma)
);
CREATE INDEX IF NOT EXISTS idx_known_lemma ON known_words(lemma);

CREATE TABLE IF NOT EXISTS learning_words (
  open_id        TEXT NOT NULL REFERENCES users(open_id) ON DELETE CASCADE,
  lemma          TEXT NOT NULL,
  display_word   TEXT NOT NULL,
  meaning_zh     TEXT,
  collocations   TEXT,
  example        TEXT,
  source_tweet_id TEXT,
  source_url     TEXT,
  created_at     INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (open_id, lemma)
);
CREATE INDEX IF NOT EXISTS idx_learning_open_id ON learning_words(open_id);

CREATE TABLE IF NOT EXISTS ignored_words (
  open_id    TEXT NOT NULL REFERENCES users(open_id) ON DELETE CASCADE,
  lemma      TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (open_id, lemma)
);

CREATE TABLE IF NOT EXISTS processed_tweets (
  tweet_id     TEXT PRIMARY KEY,
  author       TEXT NOT NULL,
  text         TEXT NOT NULL,
  created_ts   INTEGER NOT NULL,
  url          TEXT,
  enrichments  TEXT NOT NULL DEFAULT '[]',
  processed_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_processed_created_ts ON processed_tweets(created_ts);
