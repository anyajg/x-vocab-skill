import Database from 'better-sqlite3';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

let instance: Database.Database | null = null;

export function initDb(databasePath: string): Database.Database {
  const fullPath = resolve(databasePath);
  mkdirSync(dirname(fullPath), { recursive: true });

  const db = new Database(fullPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));
  db.exec(readFileSync(schemaPath, 'utf8'));

  instance = db;
  return db;
}

export function getDb(): Database.Database {
  if (!instance) {
    throw new Error('Database not initialized — call initDb() first');
  }
  return instance;
}

export function closeDb(): void {
  instance?.close();
  instance = null;
}
