/**
 * Phase 10 admin auth flow checks (restricted first-login session).
 * Uses an isolated temp JSON DB. Does not touch the real DB or .env.
 * Run: node tests/scripts/test_admin_auth_flow.mjs
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import assert from 'assert';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'netcafe-auth-test-'));
const dbPath = path.join(tmpDir, 'test-db.json');
process.env.NETCAFE_DB_PATH = dbPath;
process.env.NETCAFE_ADMIN_INITIAL_PASSWORD = 'TestBootstrap970512!';
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.POSTGRES_PRISMA_URL;
delete process.env.NETCAFE_DATABASE_URL;

const { handleApi } = await import('../../server/routes.mjs');
const { initDb } = await import('../../server/db.mjs');

await initDb();

const server = http.createServer((req, res) => handleApi(req, res));
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

function cookieFrom(res) {
  const sc = res.headers.get('set-cookie') || '';
  return sc.split(';')[0];
}

async function api(method, p, { body, cookie, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers['Cookie'] = cookie;
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, cookie: cookieFrom(res), headers: res.headers };
}

const results = [];
function ok(name, cond, detail='') {
  results.push({ name, pass: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} - ${name}${detail ? ' :: ' + detail : ''}`);
  if (!cond) process.exitCode = 1;
}

try {
  // 1. status before login
  const s1 = await api('GET', '/api/admin/status');
  ok('status configured', s1.data.configured === true);
  ok('status mustChangePassword true', s1.data.mustChangePassword === true);
  ok('status unauthenticated', s1.data.authenticated === false);

  // 2. wrong password
  const badLogin = await api('POST', '/api/admin/login', { body: { password: 'wrong' } });
  ok('wrong password rejected 401', badLogin.status === 401);

  // 3. correct bootstrap password
  const login = await api('POST', '/api/admin/login', { body: { password: 'TestBootstrap970512!' } });
  ok('login 200', login.status === 200);
  ok('login mustChangePassword true', login.data.mustChangePassword === true);
  ok('login returns sessionToken', typeof login.data.sessionToken === 'string' && login.data.sessionToken.length > 20);
  ok('login sets HttpOnly cookie', login.cookie.includes('netcafe_admin_session='));
  const cookie = login.cookie;
  const token = login.data.sessionToken;

  // 4. session verification
  const me = await api('GET', '/api/admin/me', { cookie });
  ok('me authenticated', me.status === 200 && me.data.authenticated === true);
  ok('me mustChangePassword true', me.data.mustChangePassword === true);

  // 5. restricted session cannot access templates
  const tpl = await api('GET', '/api/admin/templates', { cookie });
  ok('restricted session blocked from templates (403)', tpl.status === 403 && tpl.data.code === 'PASSWORD_CHANGE_REQUIRED');

  const audit = await api('GET', '/api/admin/audit', { cookie });
  ok('restricted session blocked from audit (403)', audit.status === 403 && audit.data.code === 'PASSWORD_CHANGE_REQUIRED');

  // 6. missing/invalid session rejected for password change
  const noSess = await api('POST', '/api/admin/change-password', { body: { currentPassword: 'TestBootstrap970512!', newPassword: 'NewSecure123!' } });
  ok('missing session rejected 401', noSess.status === 401 && noSess.data.code === 'UNAUTHORIZED');

  const badSess = await api('POST', '/api/admin/change-password', { cookie: 'netcafe_admin_session=bad', body: { currentPassword: 'TestBootstrap970512!', newPassword: 'NewSecure123!' } });
  ok('invalid session rejected 401', badSess.status === 401 && badSess.data.code === 'UNAUTHORIZED');

  // 7. wrong current password
  const wrongCur = await api('POST', '/api/admin/change-password', { cookie, body: { currentPassword: 'nope', newPassword: 'NewSecure123!' } });
  ok('wrong current password rejected', wrongCur.status === 401 && wrongCur.data.code === 'INVALID_CREDENTIALS');

  // 8. weak password
  const weak = await api('POST', '/api/admin/change-password', { cookie, body: { currentPassword: 'TestBootstrap970512!', newPassword: 'short' } });
  ok('weak password rejected', weak.status === 400 && weak.data.code === 'WEAK_PASSWORD');

  // 9. valid password change with restricted session
  const changed = await api('POST', '/api/admin/change-password', { cookie, body: { currentPassword: 'TestBootstrap970512!', newPassword: 'NewSecure123!' } });
  ok('password change succeeds 200', changed.status === 200);
  ok('password change clears mustChangePassword', changed.data.mustChangePassword === false);
  ok('password change clears cookie', (changed.headers.get('set-cookie') || '').includes('Max-Age=0'));

  // 10. old password no longer works
  const oldPw = await api('POST', '/api/admin/login', { body: { password: 'TestBootstrap970512!' } });
  ok('old password rejected after change', oldPw.status === 401);

  // 11. new password works
  const login2 = await api('POST', '/api/admin/login', { body: { password: 'NewSecure123!' } });
  ok('new password login works', login2.status === 200 && login2.data.mustChangePassword === false);
  const cookie2 = login2.cookie;

  // 12. full admin session can access templates
  const tpl2 = await api('GET', '/api/admin/templates', { cookie: cookie2 });
  ok('full admin session can access templates', tpl2.status === 200 && tpl2.data.ok === true);

  // 13. bearer token fallback works
  const meBearer = await api('GET', '/api/admin/me', { token: login2.data.sessionToken });
  ok('bearer token fallback works', meBearer.status === 200 && meBearer.data.authenticated === true);

  // 14. logout
  const logout = await api('POST', '/api/admin/logout', { cookie: cookie2 });
  ok('logout 200', logout.status === 200);
  const meAfter = await api('GET', '/api/admin/me', { cookie: cookie2 });
  ok('session invalid after logout', meAfter.status === 401);

  // 15. expired session rejected (simulate by writing expired session)
  const login3 = await api('POST', '/api/admin/login', { body: { password: 'NewSecure123!' } });
  ok('login3 200', login3.status === 200);
  const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  for (const s of db.sessions) { s.expires_at = '2000-01-01T00:00:00.000Z'; }
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
  const expired = await api('GET', '/api/admin/me', { cookie: login3.cookie });
  ok('expired session rejected', expired.status === 401);

  const passed = results.filter(r => r.pass).length;
  console.log(`\n== SUMMARY == ${passed}/${results.length} passed`);
  if (passed !== results.length) process.exitCode = 1;
} finally {
  server.close();
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
