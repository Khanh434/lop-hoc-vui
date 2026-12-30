import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';

export type DbHandle = DatabaseSync;

export function runTransaction<T>(db: DbHandle, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const res = fn();
    db.exec('COMMIT');
    return res;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

let baseDataDir = path.join(process.cwd(), 'data');

export function getDataDir(): string {
  return baseDataDir;
}

export function createDatabase(dbPath?: string): DbHandle {
  const resolvedPath =
    dbPath ||
    process.env.LAN_QUIZ_DB_PATH ||
    path.join(process.cwd(), 'data', 'lan-quiz.db');

  if (resolvedPath !== ':memory:') {
    baseDataDir = path.dirname(resolvedPath);
    fs.mkdirSync(baseDataDir, { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');

  initSchema(db);
  return db;
}

function initSchema(db: DbHandle): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      school_year TEXT NOT NULL DEFAULT '',
      join_code TEXT NOT NULL UNIQUE,
      allow_self_enroll INTEGER NOT NULL DEFAULT 1,
      avatar_url TEXT,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      student_code TEXT,
      player_token TEXT NOT NULL UNIQUE,
      total_points INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_students_class_id ON students(class_id);
    CREATE INDEX IF NOT EXISTS idx_students_token ON students(player_token);

    CREATE TABLE IF NOT EXISTS game_sessions (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'LOBBY',
      started_at TEXT,
      ended_at TEXT,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS session_players (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      snapshot_name TEXT NOT NULL,
      points_before INTEGER NOT NULL DEFAULT 0,
      session_points INTEGER NOT NULL DEFAULT 0,
      points_after INTEGER NOT NULL DEFAULT 0,
      status_label TEXT NOT NULL DEFAULT '',
      joined_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      connection_status TEXT NOT NULL DEFAULT 'ONLINE',
      UNIQUE(session_id, student_id),
      FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS score_transactions (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'MINIAPP',
      delta_points INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      session_id TEXT,
      game_id TEXT NOT NULL,
      title TEXT NOT NULL,
      badge TEXT NOT NULL DEFAULT '🏆',
      created_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS session_logs (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      game_id TEXT NOT NULL,
      title TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE
    );
  `);

  const migrations = [
    `ALTER TABLE classes ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE classes ADD COLUMN avatar_url TEXT`,
    `ALTER TABLE session_players ADD COLUMN status_label TEXT NOT NULL DEFAULT ''`,
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  }
}

const miniappDbs = new Map<string, DbHandle>();

export function getMiniappDatabase(gameId: string, isInMemory = false): DbHandle {
  const safeId = gameId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('gameId không hợp lệ');

  const existing = miniappDbs.get(safeId);
  if (existing) return existing;

  const dbPath = isInMemory
    ? ':memory:'
    : path.join(baseDataDir, 'miniapp-data', `${safeId}.db`);

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const mdb = new DatabaseSync(dbPath);
  mdb.exec('PRAGMA journal_mode = WAL');
  mdb.exec(`
    CREATE TABLE IF NOT EXISTS kv_store (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  miniappDbs.set(safeId, mdb);
  return mdb;
}

export function closeAllMiniappDatabases(): void {
  for (const db of miniappDbs.values()) {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
  miniappDbs.clear();
}
