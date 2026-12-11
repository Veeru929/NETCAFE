import http from 'http';
import fs from 'fs';
import path from 'path';
import { handleApi } from './routes.mjs';
import { ensureAdminBootstrapped } from './auth.mjs';
import { initDb, isPostgresEnabled, DB_PATH } from './db.mjs';

function loadEnvFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const content = fs.readFileSync(filePath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1);
      // strip optional surrounding quotes
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch (e) {
    console.warn('Failed to load env file:', filePath, e.message);
  }
}

const root = process.cwd();
loadEnvFile(path.join(root, '.env.local'));
loadEnvFile(path.join(root, '.env'));
loadEnvFile(path.join(root, 'server', '.env'));

const PORT = Number(process.env.ADMIN_API_PORT || process.env.PORT_API || 5174);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    return handleApi(req, res);
  }
  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, code: 'NOT_FOUND', message: 'Not found' }));
});

async function start() {
  try {
    await initDb();
  } catch (err) {
    console.error('[netcafe-admin-api] DB init failed:', err.message);
    console.error('[netcafe-admin-api] Continuing to start server; requests may fail until DB is reachable.');
  }

  let adminConfigured = false;
  try {
    const status = await ensureAdminBootstrapped();
    adminConfigured = !!status;
  } catch (err) {
    console.error('[netcafe-admin-api] Admin bootstrap check failed:', err.message);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[netcafe-admin-api] listening on http://0.0.0.0:${PORT}`);
    console.log(`[netcafe-admin-api] db backend: ${isPostgresEnabled() ? 'postgres (DATABASE_URL)' : `json (${DB_PATH})`}`);
    console.log(`[netcafe-admin-api] admin configured: ${adminConfigured ? 'yes' : 'no (set NETCAFE_ADMIN_INITIAL_PASSWORD)'}`);
  });
}

start().catch(err => {
  console.error('[netcafe-admin-api] fatal startup error:', err);
  process.exit(1);
});
