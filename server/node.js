// Node entry point (Railway or any Docker host). Same app as the Cloudflare
// Worker; the database is a SQLite file instead of Cloudflare D1.
import { serve } from '@hono/node-server';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import app from '../worker/index.js';

const DB_PATH = process.env.DB_PATH || './data/kilowott.db';
mkdirSync(dirname(DB_PATH), { recursive: true });
const sqlite = new DatabaseSync(DB_PATH);
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
sqlite.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
// Columns added after a database was first created.
for (const sql of ['ALTER TABLE users ADD COLUMN notif_seen_at TEXT']) { try { sqlite.exec(sql); } catch { /* already there */ } }

// Minimal D1-compatible wrapper: prepare().bind().first()/all()/run() and batch().
const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
function statement(sql, params = []) {
  return {
    bind: (...p) => statement(sql, p.map(norm)),
    first: async () => { const r = sqlite.prepare(sql).get(...params); return r ? { ...r } : null; },
    all: async () => ({ results: sqlite.prepare(sql).all(...params).map((r) => ({ ...r })) }),
    run: async () => { const r = sqlite.prepare(sql).run(...params); return { success: true, meta: { changes: Number(r.changes) } }; },
    _exec: () => sqlite.prepare(sql).run(...params),
  };
}
const DB = {
  prepare: (sql) => statement(sql),
  batch: async (stmts) => {
    sqlite.exec('BEGIN');
    try { const out = stmts.map((s) => s._exec()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  },
};

const env = { ...process.env, DB };
const ctx = { waitUntil: (p) => Promise.resolve(p).catch((e) => console.error(e)), passThroughOnException() {} };
const port = Number(process.env.PORT || 3000);
serve({ fetch: (req) => app.fetch(req, env, ctx), port }, () => console.log(`Kilowott onboarding on :${port}`));
