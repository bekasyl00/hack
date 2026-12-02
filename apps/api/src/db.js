const fs = require('node:fs');
const path = require('node:path');
const { config } = require('dotenv');
const initSqlJs = require('sql.js');

const repoRoot = path.resolve(__dirname, '../../../');
config({ path: path.join(repoRoot, '.env') });

let database;
let initialized = false;
let dbPath = '';

function persist() {
  if (!initialized || !dbPath) return;
  fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  fs.writeFileSync(dbPath, database.export());
}

async function openDatabase(filePath = process.env.DATABASE_PATH ?? './data/everyday.sqlite') {
  dbPath = filePath === ':memory:' ? '' : path.isAbsolute(filePath) ? filePath : path.resolve(repoRoot, filePath);
  const SQL = await initSqlJs();
  database = dbPath && fs.existsSync(dbPath)
    ? new SQL.Database(new Uint8Array(fs.readFileSync(dbPath)))
    : new SQL.Database();
  initialized = true;
  migrateDatabase();
}

function migrateDatabase() {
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

function run(sql, params = []) {
  database.run(sql, params);
  persist();
}

function get(sql, params = []) {
  const stmt = database.prepare(sql);
  try {
    stmt.bind(params);
    return stmt.step() ? stmt.getAsObject() : undefined;
  } finally {
    stmt.free();
  }
}

function all(sql, params = []) {
  const stmt = database.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

function closeDatabase() {
  if (!initialized) return;
  persist();
  database.close();
  initialized = false;
}

module.exports = { openDatabase, migrateDatabase, run, get, all, closeDatabase };
