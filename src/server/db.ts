import "server-only";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
/**
 * The database of the dashboard: one SQLite file, DATA_DIR/phoenix.db (without DATA_DIR: the folder "data" next to package.json).
 * It holds the forms, the call times, the requests and the login. The folder must survive a restart and a new version of the site, and needs a backup.
 */
const dir = () => process.env.DATA_DIR || join(/* turbopackIgnore: true */ process.cwd(), "data"), file = () => join(/* turbopackIgnore: true */ dir(), "phoenix.db");
const kept = globalThis as unknown as { phoenixDb?: DatabaseSync };
export function db() {
  if (kept.phoenixDb) return kept.phoenixDb; mkdirSync(dir(), { recursive: true }); const d = new DatabaseSync(file(), { timeout: 5000 });
  d.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, ends INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, kind TEXT NOT NULL, created TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, answers TEXT NOT NULL, call_at TEXT, call_mins INTEGER, status TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '') STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS one_call ON requests (call_at) WHERE call_at IS NOT NULL AND status <> 'cancelled';
    CREATE INDEX IF NOT EXISTS newest ON requests (created);`);
  return (kept.phoenixDb = d);
}
/** Reading a page must never create the file: while the site is being built there is none. */
export const hasDb = () => !!kept.phoenixDb || existsSync(file());
