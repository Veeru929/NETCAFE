import crypto from 'crypto';
import { hash as argon2Hash, verify as argon2Verify, Algorithm } from '@node-rs/argon2';
import {
  getAdminAuth,
  setAdminAuth,
  createSession,
  getSessionByTokenHash,
  revokeSessionByTokenHash,
  revokeAllSessions,
  uid,
  addAuditLog,
} from './db.mjs';

const SESSION_COOKIE = 'netcafe_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 64;

async function hashPassword(password) {
  // Argon2id (preferred). Stored as standard $argon2id$... encoded hash.
  return await argon2Hash(String(password), {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

function verifyScryptPassword(password, stored) {
  const parts = String(stored).split('$');
  if (parts[0] !== 'scrypt' || parts.length !== 6) return false;
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  const salt = parts[4];
  const expected = Buffer.from(parts[5], 'hex');
  const actual = crypto.scryptSync(String(password), salt, expected.length, { N, r, p });
  return crypto.timingSafeEqual(actual, expected);
}

async function verifyPassword(password, stored) {
  try {
    const s = String(stored || '');
    if (s.startsWith('$argon2')) {
      return await argon2Verify(s, String(password));
    }
    if (s.startsWith('scrypt$')) {
      return verifyScryptPassword(password, s);
    }
    return false;
  } catch {
    return false;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export async function ensureAdminBootstrapped() {
  const existing = await getAdminAuth();
  if (existing && existing.password_hash) return existing;
  const initial = process.env.NETCAFE_ADMIN_INITIAL_PASSWORD;
  if (!initial) {
    // No initial password configured. Do NOT create a default.
    return null;
  }
  const now = new Date().toISOString();
  const auth = {
    id: uid('admin_'),
    password_hash: await hashPassword(initial),
    password_algo: 'argon2id',
    must_change_password: true,
    created_at: now,
    updated_at: now,
  };
  await setAdminAuth(auth);
  await addAuditLog({ action: 'admin_bootstrap', actor: 'system', detail: 'Initial admin password configured from environment; change required on first login.' });
  return auth;
}

export async function getAdminStatus() {
  const auth = await getAdminAuth();
  return {
    configured: !!(auth && auth.password_hash),
    mustChangePassword: !!(auth && auth.must_change_password),
  };
}

export async function loginAdmin(password, meta = {}) {
  const auth = await ensureAdminBootstrapped();
  if (!auth) {
    return { ok: false, code: 'NOT_CONFIGURED', message: 'Admin password is not configured. Set NETCAFE_ADMIN_INITIAL_PASSWORD on the server.' };
  }
  const ok = await verifyPassword(String(password || ''), auth.password_hash);
  if (!ok) {
    await addAuditLog({ action: 'login_failed', actor: 'admin', ip: meta.ip || null });
    return { ok: false, code: 'INVALID_CREDENTIALS', message: 'Incorrect password.' };
  }
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await createSession({
    id: uid('sess_'),
    token_hash: tokenHash,
    created_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    ip: meta.ip || null,
    user_agent: (meta.userAgent || '').slice(0, 300),
    revoked_at: null,
  });
  await addAuditLog({ action: 'login_success', actor: 'admin', ip: meta.ip || null });
  return {
    ok: true,
    token,
    expiresAt: expiresAt.toISOString(),
    mustChangePassword: !!auth.must_change_password,
  };
}

export async function authenticateRequest(req, fallbackToken = null) {
  const token = getSessionToken(req) || (fallbackToken ? String(fallbackToken).trim() : null);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = await getSessionByTokenHash(tokenHash);
  if (!session) return null;
  if (session.revoked_at) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) return null;
  const auth = await getAdminAuth();
  if (!auth) return null;
  return { session, admin: { id: auth.id, mustChangePassword: !!auth.must_change_password } };
}

export async function logoutRequest(req) {
  const token = getSessionToken(req);
  if (!token) return { ok: true };
  const tokenHash = hashToken(token);
  await revokeSessionByTokenHash(tokenHash);
  await addAuditLog({ action: 'logout', actor: 'admin' });
  return { ok: true };
}

export async function changeAdminPassword({ currentPassword, newPassword }, req) {
  const auth = await getAdminAuth();
  if (!auth) return { ok: false, code: 'NOT_CONFIGURED', message: 'Admin is not configured.' };
  if (!(await verifyPassword(String(currentPassword || ''), auth.password_hash))) {
    await addAuditLog({ action: 'password_change_failed', actor: 'admin', ip: getClientIp(req) });
    return { ok: false, code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect.' };
  }
  const pw = String(newPassword || '');
  if (pw.length < 8) return { ok: false, code: 'WEAK_PASSWORD', message: 'New password must be at least 8 characters.' };
  if (pw === String(currentPassword || '')) return { ok: false, code: 'SAME_PASSWORD', message: 'New password must be different from the current password.' };
  const now = new Date().toISOString();
  await setAdminAuth({ ...auth, password_hash: await hashPassword(pw), password_algo: 'argon2id', must_change_password: false, updated_at: now });
  // revoke existing sessions and force re-login
  await revokeAllSessions();
  await addAuditLog({ action: 'password_changed', actor: 'admin', ip: getClientIp(req) });
  return { ok: true, mustChangePassword: false };
}

export function getCookie(req, name = SESSION_COOKIE) {
  const header = req.headers?.cookie || '';
  const parts = header.split(';').map(s => s.trim()).filter(Boolean);
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq === -1) continue;
    const k = p.slice(0, eq).trim();
    const v = p.slice(eq + 1);
    if (k === name) return decodeURIComponent(v);
  }
  return null;
}

export function getBearerToken(req) {
  const h = req.headers?.authorization || req.headers?.Authorization || '';
  const m = String(h).match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

export function getHeaderToken(req) {
  // Custom header fallback for preview/proxy environments that may strip Authorization.
  const h = req.headers?.['x-admin-session'] || req.headers?.['x-session-token'] || '';
  const v = String(h || '').trim();
  return v || null;
}

export function getSessionToken(req) {
  // Prefer HttpOnly cookie (primary). Fall back to explicit token headers
  // for preview/iframe environments where third-party cookie restrictions may block cookies
  // or proxies may strip Authorization.
  return getCookie(req, SESSION_COOKIE) || getBearerToken(req) || getHeaderToken(req);
}

export function makeSessionCookie(token, { maxAgeSeconds = SESSION_TTL_MS / 1000, secure = false } = {}) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    // SameSite=None; Secure is required for HTTPS preview iframes (cross-site context).
    // SameSite=Lax is used for local HTTP development where Secure cannot be set.
    secure ? 'SameSite=None' : 'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeSeconds)}`,
  ];
  if (secure) {
    parts.push('Secure');
    // Partitioned (CHIPS) improves cookie delivery in embedded preview iframes.
    parts.push('Partitioned');
  }
  return parts.join('; ');
}

export function clearSessionCookie({ secure = false } = {}) {
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  return parts.join('; ');
}

export function getClientIp(req) {
  const xf = req.headers?.['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length > 0) return xf.split(',')[0].trim();
  return req.socket?.remoteAddress || null;
}

export { SESSION_COOKIE, SESSION_TTL_MS };
