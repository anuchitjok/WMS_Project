import * as SQLite from 'expo-sqlite';

/**
 * The on-device database.
 *
 * It holds ONE thing: scans the worker has made that the server has not yet
 * accepted. It is deliberately not a copy of the warehouse — mirroring stock
 * on the handheld would mean deciding whose number is right when they differ,
 * and the server's is always right. Read screens cache through react-query and
 * say plainly when they are showing something stale.
 */
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS outbox (
  -- The idempotency key. It is the primary key here too, so the same scan
  -- cannot be queued twice, and the server recognises a replay as the same
  -- scan rather than a second one.
  client_scan_id TEXT PRIMARY KEY NOT NULL,
  workflow       TEXT NOT NULL,
  raw_value      TEXT NOT NULL,
  context        TEXT,
  label          TEXT,
  created_at     INTEGER NOT NULL,
  -- PENDING | SENDING | DONE | DUPLICATE | FAILED
  status         TEXT NOT NULL DEFAULT 'PENDING',
  attempts       INTEGER NOT NULL DEFAULT 0,
  last_attempt_at INTEGER,
  -- The server's own result code and message, kept verbatim for the worker.
  result_code    TEXT,
  message        TEXT
);
CREATE INDEX IF NOT EXISTS outbox_status_created ON outbox (status, created_at);
`;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('wms.db').then(async (db) => {
      await db.execAsync(SCHEMA);
      return db;
    });
  }
  return dbPromise;
}

/** Only for tests and for a sign-out that must leave nothing behind. */
export async function resetDb(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM outbox;');
}
