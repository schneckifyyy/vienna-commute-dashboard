import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { AppConfig, config as defaultConfig } from './config.js';

export interface UserRow {
  id: number;
  username: string;
  password_hash: string | null;
  is_temp: number;
  expires_at: number | null;
  created_at: number;
}

export interface RouteRow {
  id: number;
  user_id: number;
  label: string;
  origin: string;
  destination: string;
}

export type DbInstance = Database.Database;

let activeDb: DbInstance | null = null;

export function initDatabase(cfg: AppConfig = defaultConfig): DbInstance {
  if (cfg.dbPath !== ':memory:') {
    const dir = path.dirname(cfg.dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(cfg.dbPath);

  // NFR-2: Foreign-Key-Constraints zwingend aktivieren (ON DELETE CASCADE)
  db.pragma('foreign_keys = ON');
  if (cfg.dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
  }

  // Abschnitt 5: Exaktes Datenbank-Schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password_hash TEXT,
      is_temp INTEGER DEFAULT 0,
      expires_at INTEGER,
      created_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_routes_user_id ON routes(user_id);
    CREATE INDEX IF NOT EXISTS idx_users_temp_expires ON users(is_temp, expires_at);
  `);

  // FR-3.1: Permanenten Admin-Account aus Umgebungsvariablen synchronisieren
  if (cfg.adminUser && cfg.adminPasswordHash) {
    const existing = db
      .prepare('SELECT id FROM users WHERE username = ?')
      .get(cfg.adminUser) as { id: number } | undefined;

    if (existing) {
      db.prepare(
        'UPDATE users SET password_hash = ?, is_temp = 0, expires_at = NULL WHERE id = ?'
      ).run(cfg.adminPasswordHash, existing.id);
    } else {
      db.prepare(
        'INSERT INTO users (username, password_hash, is_temp, expires_at) VALUES (?, ?, 0, NULL)'
      ).run(cfg.adminUser, cfg.adminPasswordHash);
    }
  }

  activeDb = db;
  return db;
}

export function getDb(): DbInstance {
  if (!activeDb) {
    return initDatabase();
  }
  return activeDb;
}

/**
 * FR-4.1: Löscht alle abgelaufenen temporären Gast-Accounts inkl. Routen (via ON DELETE CASCADE).
 */
export function cleanupExpiredTempUsers(
  db: DbInstance = getDb(),
  nowUnix: number = Math.floor(Date.now() / 1000)
): number {
  const result = db
    .prepare('DELETE FROM users WHERE is_temp = 1 AND expires_at IS NOT NULL AND expires_at <= ?')
    .run(nowUnix);
  return result.changes;
}
