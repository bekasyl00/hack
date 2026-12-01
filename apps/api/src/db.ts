import fs from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';

const repoRoot = path.resolve(__dirname, '../../../');
config({ path: path.join(repoRoot, '.env') });

let database: Database;
let initialized = false;
let SQL: SqlJsStatic;
let dbPath = '';

function persist(): void {
  if (!initialized || !dbPath) return;
  fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  fs.writeFileSync(dbPath, database.export());
}

export async function openDatabase(filePath = process.env.DATABASE_PATH ?? './data/everyday.sqlite'): Promise<void> {
  dbPath = filePath === ':memory:' ? '' : path.isAbsolute(filePath) ? filePath : path.resolve(repoRoot, filePath);
  SQL = await initSqlJs();
  database = dbPath && fs.existsSync(dbPath) ? new SQL.Database(new Uint8Array(fs.readFileSync(dbPath))) : new SQL.Database();
  initialized = true;
  migrateDatabase();
}

export function migrateDatabase(): void {
  database.run(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS conversations_user_id ON conversations(user_id);
    CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN ('user','assistant')), text TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS messages_conversation_id ON messages(conversation_id, created_at);`);
  persist();
}

export function run(sql: string, params: unknown[] = []): void { database.run(sql, params as never[]); persist(); }
export function get<T>(sql: string, params: unknown[] = []): T | undefined {
  const stmt = database.prepare(sql);
  try { stmt.bind(params as never[]); return stmt.step() ? stmt.getAsObject() as T : undefined; }
  finally { stmt.free(); }
}
export function all<T>(sql: string, params: unknown[] = []): T[] {
  const stmt = database.prepare(sql);
  try { stmt.bind(params as never[]); const rows: T[] = []; while (stmt.step()) rows.push(stmt.getAsObject() as T); return rows; }
  finally { stmt.free(); }
}
export function closeDatabase(): void { if (initialized) { persist(); database.close(); initialized = false; } }
