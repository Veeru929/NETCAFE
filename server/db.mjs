/**
 * DB adapter for NETCAFE admin/templates.
 *
 * - If DATABASE_URL (or POSTGRES_URL / NETCAFE_DATABASE_URL) is set: uses Neon/Postgres
 *   via @neondatabase/serverless (HTTP). Schema is auto-created (idempotent).
 * - Otherwise: falls back to local JSON file (dev/sandbox only, NOT for Vercel serverless).
 *
 * All exported functions are async so callers work with either backend.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { neon } from '@neondatabase/serverless';

const DB_PATH = process.env.NETCAFE_DB_PATH || path.join(process.cwd(), 'server', 'data', 'netcafe-admin.json');

function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || process.env.NETCAFE_DATABASE_URL || '';
}

export function isPostgresEnabled() {
  return Boolean(getDatabaseUrl());
}

export function uid(prefix = '') {
  return prefix + crypto.randomUUID();
}

/* ----------------------------- JSON backend ----------------------------- */

function ensureDir() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}

function emptyDb() {
  return {
    meta: { version: 1, createdAt: new Date().toISOString() },
    admin_auth: null,
    sessions: [],
    login_attempts: [],
    template_variants: [],
    audit_log: [],
  };
}

function loadDb() {
  ensureDir();
  if (!fs.existsSync(DB_PATH)) {
    const db = emptyDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    return db;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch {
    const bak = DB_PATH + '.bak.' + Date.now();
    try { fs.copyFileSync(DB_PATH, bak); } catch {}
    const db = emptyDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    return db;
  }
}

function saveDb(db) {
  ensureDir();
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function withJson(fn) {
  const db = loadDb();
  const result = fn(db);
  saveDb(db);
  return result;
}

/* ---------------------------- Postgres backend --------------------------- */

let _sql = null;
let _schemaReady = null;

function getSql() {
  if (!_sql) {
    const url = getDatabaseUrl();
    if (!url) throw new Error('DATABASE_URL is not configured');
    _sql = neon(url);
  }
  return _sql;
}

async function ensureSchema() {
  if (_schemaReady) return _schemaReady;
  _schemaReady = (async () => {
    const sql = getSql();
    await sql`create table if not exists admin_auth (
      id text primary key,
      password_hash text not null,
      password_algo text not null default 'scrypt',
      must_change_password boolean not null default true,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )`;
    await sql`create table if not exists admin_sessions (
      id text primary key,
      token_hash text not null unique,
      created_at timestamptz not null default now(),
      expires_at timestamptz not null,
      ip text,
      user_agent text,
      revoked_at timestamptz
    )`;
    await sql`create index if not exists idx_admin_sessions_token_hash on admin_sessions(token_hash)`;
    await sql`create table if not exists admin_login_attempts (
      id bigserial primary key,
      ip text not null,
      ts timestamptz not null default now()
    )`;
    await sql`create index if not exists idx_admin_login_attempts_ip_ts on admin_login_attempts(ip, ts desc)`;
    await sql`create table if not exists template_variants (
      id text primary key,
      category text not null,
      status text not null default 'draft',
      data jsonb not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )`;
    await sql`create index if not exists idx_template_variants_category on template_variants(category)`;
    await sql`create index if not exists idx_template_variants_status on template_variants(status)`;
    await sql`create table if not exists admin_audit_log (
      id text primary key,
      ts timestamptz not null default now(),
      action text not null,
      actor text,
      ip text,
      template_id text,
      category text,
      detail jsonb
    )`;
    await sql`create index if not exists idx_admin_audit_log_ts on admin_audit_log(ts desc)`;
  })().catch(err => {
    // allow retry on next call if schema init failed
    _schemaReady = null;
    throw err;
  });
  return _schemaReady;
}

export async function initDb() {
  if (isPostgresEnabled()) {
    await ensureSchema();
    return { ok: true, backend: 'postgres' };
  }
  loadDb();
  return { ok: true, backend: 'json', path: DB_PATH };
}

function rowToTemplate(row) {
  const data = row.data || {};
  // Ensure key fields are present from columns (source of truth)
  return {
    ...data,
    id: row.id,
    category: row.category,
    status: row.status,
    createdAt: data.createdAt || row.created_at?.toISOString?.() || row.created_at || null,
    updatedAt: data.updatedAt || row.updated_at?.toISOString?.() || row.updated_at || null,
  };
}

/* ----------------------------- Public API ------------------------------- */

export async function getAdminAuth() {
  if (!isPostgresEnabled()) return loadDb().admin_auth;
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`select id, password_hash, password_algo, must_change_password, created_at, updated_at from admin_auth limit 1`;
  if (!rows.length) return null;
  const r = rows[0];
  return {
    id: r.id,
    password_hash: r.password_hash,
    password_algo: r.password_algo,
    must_change_password: r.must_change_password,
    created_at: r.created_at?.toISOString?.() || r.created_at,
    updated_at: r.updated_at?.toISOString?.() || r.updated_at,
  };
}

export async function setAdminAuth(auth) {
  if (!isPostgresEnabled()) {
    return withJson(db => { db.admin_auth = auth; return db.admin_auth; });
  }
  await ensureSchema();
  const sql = getSql();
  await sql`
    insert into admin_auth (id, password_hash, password_algo, must_change_password, created_at, updated_at)
    values (${auth.id}, ${auth.password_hash}, ${auth.password_algo || 'scrypt'}, ${!!auth.must_change_password}, ${auth.created_at}, ${auth.updated_at})
    on conflict (id) do update set
      password_hash = excluded.password_hash,
      password_algo = excluded.password_algo,
      must_change_password = excluded.must_change_password,
      updated_at = excluded.updated_at
  `;
  // Keep a single admin row (by design this app has one admin)
  await sql`delete from admin_auth where id <> ${auth.id}`;
  return auth;
}

export async function createSession(session) {
  if (!isPostgresEnabled()) {
    return withJson(db => {
      db.sessions.push(session);
      const cutoff = Date.now() - 1000 * 60 * 60 * 24 * 30;
      db.sessions = db.sessions.filter(s => new Date(s.expires_at).getTime() > cutoff);
      return session;
    });
  }
  await ensureSchema();
  const sql = getSql();
  await sql`
    insert into admin_sessions (id, token_hash, created_at, expires_at, ip, user_agent, revoked_at)
    values (${session.id}, ${session.token_hash}, ${session.created_at}, ${session.expires_at}, ${session.ip || null}, ${session.user_agent || null}, ${session.revoked_at || null})
  `;
  // prune old sessions (best-effort)
  await sql`delete from admin_sessions where expires_at < now() - interval '30 days'`;
  return session;
}

export async function getSessionByTokenHash(tokenHash) {
  if (!isPostgresEnabled()) {
    const db = loadDb();
    return db.sessions.find(s => s.token_hash === tokenHash && !s.revoked_at) || null;
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    select id, token_hash, created_at, expires_at, ip, user_agent, revoked_at
    from admin_sessions
    where token_hash = ${tokenHash} and revoked_at is null
    limit 1
  `;
  if (!rows.length) return null;
  const r = rows[0];
  return {
    id: r.id,
    token_hash: r.token_hash,
    created_at: r.created_at?.toISOString?.() || r.created_at,
    expires_at: r.expires_at?.toISOString?.() || r.expires_at,
    ip: r.ip,
    user_agent: r.user_agent,
    revoked_at: r.revoked_at ? (r.revoked_at?.toISOString?.() || r.revoked_at) : null,
  };
}

export async function revokeSessionByTokenHash(tokenHash) {
  if (!isPostgresEnabled()) {
    return withJson(db => {
      const s = db.sessions.find(x => x.token_hash === tokenHash);
      if (s) s.revoked_at = new Date().toISOString();
      return s || null;
    });
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    update admin_sessions set revoked_at = now()
    where token_hash = ${tokenHash} and revoked_at is null
    returning id, token_hash, created_at, expires_at, ip, user_agent, revoked_at
  `;
  return rows[0] || null;
}

export async function revokeAllSessions() {
  if (!isPostgresEnabled()) {
    return withJson(db => {
      const now = new Date().toISOString();
      for (const s of db.sessions) { if (!s.revoked_at) s.revoked_at = now; }
      return true;
    });
  }
  await ensureSchema();
  const sql = getSql();
  await sql`update admin_sessions set revoked_at = now() where revoked_at is null`;
  return true;
}

export async function recordLoginAttempt(ip) {
  if (!isPostgresEnabled()) {
    return withJson(db => {
      db.login_attempts.push({ ip, ts: Date.now() });
      if (db.login_attempts.length > 1000) db.login_attempts = db.login_attempts.slice(-1000);
      return true;
    });
  }
  await ensureSchema();
  const sql = getSql();
  await sql`insert into admin_login_attempts (ip, ts) values (${ip}, now())`;
  // best-effort prune
  await sql`delete from admin_login_attempts where ts < now() - interval '7 days'`;
  return true;
}

export async function countRecentLoginAttempts(ip, windowMs) {
  if (!isPostgresEnabled()) {
    const db = loadDb();
    const since = Date.now() - windowMs;
    return db.login_attempts.filter(a => a.ip === ip && a.ts >= since).length;
  }
  await ensureSchema();
  const sql = getSql();
  const sinceIso = new Date(Date.now() - windowMs).toISOString();
  const rows = await sql`select count(*)::int as count from admin_login_attempts where ip = ${ip} and ts >= ${sinceIso}`;
  return Number(rows[0]?.count || 0);
}

export async function listTemplateVariants() {
  if (!isPostgresEnabled()) {
    const db = loadDb();
    return db.template_variants || [];
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`select id, category, status, data, created_at, updated_at from template_variants order by updated_at desc`;
  return rows.map(rowToTemplate);
}

export async function getTemplateVariant(id) {
  if (!isPostgresEnabled()) {
    const db = loadDb();
    return (db.template_variants || []).find(t => t.id === id) || null;
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`select id, category, status, data, created_at, updated_at from template_variants where id = ${id} limit 1`;
  if (!rows.length) return null;
  return rowToTemplate(rows[0]);
}

export async function upsertTemplateVariant(record) {
  if (!isPostgresEnabled()) {
    return withJson(db => {
      db.template_variants = db.template_variants || [];
      const idx = db.template_variants.findIndex(t => t.id === record.id);
      if (idx >= 0) db.template_variants[idx] = record;
      else db.template_variants.push(record);
      return record;
    });
  }
  await ensureSchema();
  const sql = getSql();
  const data = { ...record };
  // Keep columns as source of truth for indexed fields
  await sql`
    insert into template_variants (id, category, status, data, created_at, updated_at)
    values (${record.id}, ${record.category}, ${record.status}, ${JSON.stringify(data)}, ${record.createdAt || new Date().toISOString()}, ${record.updatedAt || new Date().toISOString()})
    on conflict (id) do update set
      category = excluded.category,
      status = excluded.status,
      data = excluded.data,
      updated_at = excluded.updated_at
  `;
  return record;
}

export async function deleteTemplateVariant(id) {
  if (!isPostgresEnabled()) {
    return withJson(db => {
      const before = (db.template_variants || []).length;
      db.template_variants = (db.template_variants || []).filter(t => t.id !== id);
      return (db.template_variants.length < before);
    });
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`delete from template_variants where id = ${id} returning id`;
  return rows.length > 0;
}

export async function addAuditLog(entry) {
  const row = { id: uid('audit_'), ts: new Date().toISOString(), ...entry };
  if (!isPostgresEnabled()) {
    return withJson(db => {
      db.audit_log = db.audit_log || [];
      db.audit_log.push(row);
      if (db.audit_log.length > 500) db.audit_log = db.audit_log.slice(-500);
      return row;
    });
  }
  await ensureSchema();
  const sql = getSql();
  await sql`
    insert into admin_audit_log (id, ts, action, actor, ip, template_id, category, detail)
    values (${row.id}, ${row.ts}, ${row.action || null}, ${row.actor || null}, ${row.ip || null}, ${row.templateId || row.template_id || null}, ${row.category || null}, ${JSON.stringify(row)})
  `;
  return row;
}

export async function listAuditLog(limit = 100) {
  if (!isPostgresEnabled()) {
    const db = loadDb();
    return (db.audit_log || []).slice(-limit).reverse();
  }
  await ensureSchema();
  const sql = getSql();
  const rows = await sql`
    select id, ts, action, actor, ip, template_id, category, detail
    from admin_audit_log
    order by ts desc
    limit ${limit}
  `;
  return rows.map(r => {
    const detail = r.detail || {};
    return {
      ...detail,
      id: r.id,
      ts: r.ts?.toISOString?.() || r.ts,
      action: r.action,
      actor: r.actor,
      ip: r.ip,
      templateId: r.template_id || detail.templateId || null,
      category: r.category || detail.category || null,
    };
  });
}

export { DB_PATH };
