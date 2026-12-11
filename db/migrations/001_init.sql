-- NETCAFE admin/template schema (Neon Postgres / Vercel Postgres compatible)
-- This schema is also auto-created by server/db.mjs on first use (idempotent).
-- Apply manually if you prefer explicit migrations.

create table if not exists admin_auth (
  id text primary key,
  password_hash text not null,
  password_algo text not null default 'scrypt',
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admin_sessions (
  id text primary key,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ip text,
  user_agent text,
  revoked_at timestamptz
);
create index if not exists idx_admin_sessions_token_hash on admin_sessions(token_hash);

create table if not exists admin_login_attempts (
  id bigserial primary key,
  ip text not null,
  ts timestamptz not null default now()
);
create index if not exists idx_admin_login_attempts_ip_ts on admin_login_attempts(ip, ts desc);

-- Template variants store the full config as JSONB for schema flexibility.
-- Indexed columns (category/status/updated_at) support common queries.
create table if not exists template_variants (
  id text primary key,
  category text not null,
  status text not null default 'draft',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_template_variants_category on template_variants(category);
create index if not exists idx_template_variants_status on template_variants(status);

create table if not exists admin_audit_log (
  id text primary key,
  ts timestamptz not null default now(),
  action text not null,
  actor text,
  ip text,
  template_id text,
  category text,
  detail jsonb
);
create index if not exists idx_admin_audit_log_ts on admin_audit_log(ts desc);

-- RLS guidance (Supabase): enable RLS on these tables and allow access only via service-role/server-side API.
-- Do NOT expose service role key to the browser.
