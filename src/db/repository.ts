import { getDb } from './index.js';
import type {
  EnrichedWord,
  ExportWord,
  FeishuUser,
  Tweet,
  VocabProfile,
} from '../types.js';

interface UserRow {
  open_id: string;
  created_at: number;
  locale: string;
}

interface LemmaRow {
  lemma: string;
}

interface ProcessedTweetRow {
  enrichments: string;
}

interface ExportRow {
  display_word: string;
  meaning_zh: string | null;
  collocations: string | null;
  example: string | null;
}

export function upsertUser(openId: string, locale = 'zh-CN'): void {
  getDb()
    .prepare('INSERT INTO users (open_id, locale) VALUES (?, ?) ON CONFLICT(open_id) DO NOTHING')
    .run(openId, locale);
}

export function userExists(openId: string): boolean {
  return Boolean(getDb().prepare('SELECT 1 FROM users WHERE open_id = ?').get(openId));
}

export function getAllUsers(): FeishuUser[] {
  const rows = getDb()
    .prepare('SELECT open_id, created_at, locale FROM users ORDER BY created_at')
    .all() as UserRow[];
  return rows.map((row) => ({
    openId: row.open_id,
    createdAt: row.created_at,
    locale: row.locale,
  }));
}

export function getProfile(openId: string): VocabProfile {
  const db = getDb();
  const lemmas = (table: string): Set<string> => {
    const rows = db
      .prepare(`SELECT lemma FROM ${table} WHERE open_id = ?`)
      .all(openId) as LemmaRow[];
    return new Set(rows.map((row) => row.lemma));
  };
  return {
    known: lemmas('known_words'),
    learning: lemmas('learning_words'),
    ignored: lemmas('ignored_words'),
  };
}

export function seenTweet(tweetId: string): boolean {
  return Boolean(
    getDb().prepare('SELECT 1 FROM processed_tweets WHERE tweet_id = ?').get(tweetId),
  );
}

export function insertProcessedTweet(tweet: Tweet, enriched: EnrichedWord[]): void {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO processed_tweets
       (tweet_id, author, text, created_ts, url, enrichments)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      tweet.id,
      tweet.author,
      tweet.text,
      tweet.createdTimestamp,
      tweet.url,
      JSON.stringify(enriched),
    );
}

export function getEnrichments(tweetId: string): EnrichedWord[] {
  const row = getDb()
    .prepare('SELECT enrichments FROM processed_tweets WHERE tweet_id = ?')
    .get(tweetId) as ProcessedTweetRow | undefined;
  return row ? (JSON.parse(row.enrichments) as EnrichedWord[]) : [];
}

export function getMaxCreatedTs(): number {
  const row = getDb()
    .prepare('SELECT MAX(created_ts) AS ts FROM processed_tweets')
    .get() as { ts: number | null };
  return row.ts ?? 0;
}

export function getState(key: string): string | undefined {
  const row = getDb()
    .prepare('SELECT value FROM app_state WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value;
}

export function setState(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_state (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value);
}

export function markPushed(openId: string, word: EnrichedWord): void {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO learning_words
       (open_id, lemma, display_word, meaning_zh, collocations, example, source_tweet_id, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      openId,
      word.lemma,
      word.surface,
      word.meaning,
      JSON.stringify(word.collocations),
      word.example,
      word.sourceTweetId ?? null,
      word.sourceUrl ?? null,
    );
}

export function moveLearningToKnown(openId: string, lemma: string): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM learning_words WHERE open_id = ? AND lemma = ?').run(openId, lemma);
    db.prepare(
      'INSERT OR IGNORE INTO known_words (open_id, lemma) VALUES (?, ?)',
    ).run(openId, lemma);
  });
  tx();
}

export function markIgnored(openId: string, lemma: string): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM learning_words WHERE open_id = ? AND lemma = ?').run(openId, lemma);
    db.prepare(
      'INSERT OR IGNORE INTO ignored_words (open_id, lemma) VALUES (?, ?)',
    ).run(openId, lemma);
  });
  tx();
}

export function getExportWords(openId: string): ExportWord[] {
  const rows = getDb()
    .prepare(
      `SELECT display_word, meaning_zh, collocations, example
       FROM learning_words WHERE open_id = ? ORDER BY created_at`,
    )
    .all(openId) as ExportRow[];
  return rows.map((row) => ({
    word: row.display_word,
    meaning: row.meaning_zh ?? '',
    collocations: row.collocations ? (JSON.parse(row.collocations) as string[]) : [],
    example: row.example ?? '',
  }));
}
