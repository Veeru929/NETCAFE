import { ensureAdminBootstrapped, getAdminStatus, loginAdmin, authenticateRequest, logoutRequest, changeAdminPassword, makeSessionCookie, clearSessionCookie, getClientIp } from './auth.mjs';
import { countRecentLoginAttempts, recordLoginAttempt, listTemplateVariants, getTemplateVariant, upsertTemplateVariant, addAuditLog, listAuditLog, uid, initDb } from './db.mjs';
import { CARD_TYPES } from '../src/lib/cardConfig.js';

const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const LOGIN_MAX_ATTEMPTS = 10;

function json(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

async function readBody(req) {
  return await new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) { // 2MB limit (templates are config only)
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); }
      catch { reject(new Error('INVALID_JSON')); }
    });
    req.on('error', reject);
  });
}

function isSecure(req) {
  const proto = req.headers['x-forwarded-proto'];
  if (proto) {
    // x-forwarded-proto can be a comma-separated list in some proxies
    const first = String(proto).split(',')[0].trim().toLowerCase();
    if (first === 'https') return true;
    // if explicitly http, continue checking other signals
  }
  // Direct TLS connection (rare in this app, but safe fallback)
  if (req.socket?.encrypted) return true;
  // Preview/prod hosts are HTTPS even when an internal proxy hop is plain HTTP.
  const xfHost = String(req.headers['x-forwarded-host'] || '').toLowerCase();
  const host = String(req.headers['host'] || '').toLowerCase();
  const origin = String(req.headers['origin'] || '').toLowerCase();
  const hostLike = xfHost || host;
  if (hostLike.endsWith('.e2b.app') || hostLike.endsWith('.vercel.app')) return true;
  if (origin.startsWith('https://')) {
    // Only trust https origin as a secure signal when it's not localhost.
    try {
      const u = new URL(origin);
      if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return true;
    } catch {}
  }
  return false;
}

async function requireAdmin(req, res, { allowMustChangePassword = false, fallbackToken = null } = {}) {
  const auth = await authenticateRequest(req, fallbackToken);
  if (!auth) {
    json(res, 401, { ok: false, code: 'UNAUTHORIZED', message: 'Admin login required.' });
    return null;
  }
  if (!allowMustChangePassword && auth?.admin?.mustChangePassword) {
    json(res, 403, { ok: false, code: 'PASSWORD_CHANGE_REQUIRED', message: 'Password change required before accessing admin operations.' });
    return null;
  }
  return auth;
}

function validateTemplatePayload(body) {
  const errors = [];
  const category = String(body.category || '').trim();
  const known = CARD_TYPES.find(c => c.id === category);
  if (!known) errors.push('Invalid category');
  const name = String(body.name || '').trim();
  if (!name) errors.push('Template name is required');
  const issuer = String(body.issuer || '').trim();
  const version = String(body.version || '').trim();
  if (!version) errors.push('Version/name is required');

  const crop = body.crop || {};
  const front = crop.front;
  const back = crop.back;
  const singleSided = !!body.singleSided || body.backPage === null || body.backPage === '' || body.backPage === 0;
  function checkRect(r, label, required = true) {
    if (!r || typeof r !== 'object') { if (required) errors.push(`${label} rect is required`); return; }
    for (const k of ['x', 'y', 'w', 'h']) {
      const v = r[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) errors.push(`${label}.${k} must be a number`);
      if (v < 0 || v > 1.5) errors.push(`${label}.${k} out of range`);
    }
    if (typeof r.w === 'number' && typeof r.h === 'number') {
      if (r.w <= 0.01 || r.h <= 0.01) errors.push(`${label} is too small`);
      if (r.w > 1.2 || r.h > 1.2) errors.push(`${label} is too large`);
      if (typeof r.x === 'number' && typeof r.y === 'number') {
        if (r.x + r.w > 1.02 || r.y + r.h > 1.02) errors.push(`${label} extends outside page`);
      }
    }
  }
  checkRect(front, 'front', true);
  checkRect(back, 'back', !singleSided);

  const frontPage = Number(body.frontPage ?? 1);
  const backPageRaw = (body.backPage === null || body.backPage === '' || body.backPage === 0) ? null : Number(body.backPage ?? 1);
  const backPage = backPageRaw == null ? null : backPageRaw;
  if (!Number.isFinite(frontPage) || frontPage < 1 || frontPage > 50) errors.push('frontPage invalid');
  if (!singleSided && (backPage == null || !Number.isFinite(backPage) || backPage < 1 || backPage > 50)) errors.push('backPage invalid');

  const pageWidth = Number(body.pageWidth ?? 0);
  const pageHeight = Number(body.pageHeight ?? 0);
  if (!Number.isFinite(pageWidth) || pageWidth <= 0) errors.push('pageWidth required');
  if (!Number.isFinite(pageHeight) || pageHeight <= 0) errors.push('pageHeight required');

  const status = String(body.status || 'draft');
  const allowed = ['draft', 'tested', 'verified', 'active', 'archived'];
  if (!allowed.includes(status)) errors.push('Invalid status');

  return {
    errors, normalized: {
      category,
      name,
      issuer,
      version,
      layoutDescription: String(body.layoutDescription || '').slice(0, 500),
      pageFormat: String(body.pageFormat || 'A4').slice(0, 40),
      pageOrientation: body.pageOrientation === 'landscape' ? 'landscape' : 'portrait',
      pageCount: Number(body.pageCount || 1),
      frontPage,
      backPage: backPage ?? frontPage,
      pageWidth,
      pageHeight,
      rotation: Number(body.rotation || 0) || 0,
      singleSided: !!singleSided,
      crop: {
        front: (front && typeof front === 'object') ? { x: Number(front.x), y: Number(front.y), w: Number(front.w), h: Number(front.h) } : null,
        back: (!singleSided && back && typeof back === 'object') ? { x: Number(back.x), y: Number(back.y), w: Number(back.w), h: Number(back.h) } : null,
      },
      output: {
        widthMm: Number(body.output?.widthMm ?? 85.6),
        heightMm: Number(body.output?.heightMm ?? 53.98),
      },
      matching: {
        notes: String(body.matching?.notes || '').slice(0, 500),
      },
      status,
    }
  };
}

async function computeCategoryStats() {
  const templates = await listTemplateVariants();
  const byCat = {};
  for (const c of CARD_TYPES) {
    const items = templates.filter(t => t.category === c.id);
    const active = items.find(t => t.status === 'active') || null;
    byCat[c.id] = {
      category: c.id,
      name: c.name,
      issuer: c.label || '',
      variantCount: items.length,
      activeVariantId: active?.id || null,
      activeVariantName: active?.name || active?.version || null,
      latestModifiedAt: items.length ? items.map(t => t.updatedAt || t.createdAt).sort().slice(-1)[0] : null,
      statuses: {
        draft: items.filter(t => t.status === 'draft').length,
        tested: items.filter(t => t.status === 'tested').length,
        verified: items.filter(t => t.status === 'verified').length,
        active: items.filter(t => t.status === 'active').length,
        archived: items.filter(t => t.status === 'archived').length,
      },
    };
  }
  return { templates, byCat };
}

export async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const secure = isSecure(req);

  try {
    // Ensure DB schema exists (no-op after first call in Postgres mode)
    await initDb();

    // Public: active templates for customer processing (no secrets)
    if (method === 'GET' && path === '/api/templates/active') {
      const templates = (await listTemplateVariants()).filter(t => t.status === 'active');
      return json(res, 200, {
        ok: true, templates: templates.map(t => ({
          id: t.id, category: t.category, name: t.name, issuer: t.issuer, version: t.version,
          layoutDescription: t.layoutDescription, pageFormat: t.pageFormat, pageOrientation: t.pageOrientation,
          pageCount: t.pageCount, frontPage: t.frontPage, backPage: t.backPage,
          pageWidth: t.pageWidth, pageHeight: t.pageHeight, rotation: t.rotation,
          singleSided: !!t.singleSided,
          crop: t.crop, output: t.output, matching: t.matching, status: t.status,
          updatedAt: t.updatedAt, createdAt: t.createdAt,
        }))
      });
    }

    // Public: approved templates for a category (active+verified+tested) for manual selection when multiple variants exist.
    if (method === 'GET' && path === '/api/templates/public') {
      const category = String(url.searchParams.get('category') || '').trim();
      const allowed = new Set(['active','verified','tested']);
      let templates = (await listTemplateVariants()).filter(t => allowed.has(t.status));
      if (category) templates = templates.filter(t => t.category === category);
      return json(res, 200, {
        ok: true, templates: templates.map(t => ({
          id: t.id, category: t.category, name: t.name, issuer: t.issuer, version: t.version,
          layoutDescription: t.layoutDescription, pageFormat: t.pageFormat, pageOrientation: t.pageOrientation,
          pageCount: t.pageCount, frontPage: t.frontPage, backPage: t.backPage,
          pageWidth: t.pageWidth, pageHeight: t.pageHeight, rotation: t.rotation,
          singleSided: !!t.singleSided,
          crop: t.crop, output: t.output, matching: t.matching, status: t.status,
          updatedAt: t.updatedAt, createdAt: t.createdAt,
        }))
      });
    }

    // Auth endpoints
    if (method === 'GET' && path === '/api/admin/status') {
      await ensureAdminBootstrapped();
      const status = await getAdminStatus();
      const auth = await authenticateRequest(req);
      return json(res, 200, { ok: true, ...status, authenticated: !!auth, mustChangePassword: auth?.admin?.mustChangePassword ?? status.mustChangePassword });
    }

    if (method === 'POST' && path === '/api/admin/login') {
      const body = await readBody(req);
      const ip = getClientIp(req) || 'unknown';
      await recordLoginAttempt(ip);
      const recent = await countRecentLoginAttempts(ip, LOGIN_WINDOW_MS);
      if (recent > LOGIN_MAX_ATTEMPTS) {
        await addAuditLog({ action: 'login_rate_limited', actor: 'admin', ip });
        return json(res, 429, { ok: false, code: 'RATE_LIMITED', message: 'Too many login attempts. Please wait a few minutes and try again.' });
      }
      const result = await loginAdmin(String(body.password || ''), { ip, userAgent: req.headers['user-agent'] || '' });
      if (!result.ok) {
        const status = result.code === 'NOT_CONFIGURED' ? 503 : 401;
        return json(res, status, result);
      }
      console.log('[login] success', { mustChangePassword: !!result.mustChangePassword, secure, origin: req.headers?.origin || null, host: req.headers?.host || null, xfp: req.headers?.['x-forwarded-proto'] || null, xfh: req.headers?.['x-forwarded-host'] || null, ua: String(req.headers?.['user-agent']||'').slice(0,40) });
      return json(res, 200, {
        ok: true,
        mustChangePassword: result.mustChangePassword,
        expiresAt: result.expiresAt,
        // Returned for in-memory bearer fallback when preview/iframe environments block cookies.
        // The HttpOnly session cookie remains the primary credential.
        sessionToken: result.token,
      }, {
        'Set-Cookie': makeSessionCookie(result.token, { secure }),
      });
    }

    if (method === 'POST' && path === '/api/admin/logout') {
      await logoutRequest(req);
      return json(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie({ secure }) });
    }

    if (method === 'GET' && path === '/api/admin/me') {
      const auth = await authenticateRequest(req);
      if (!auth) return json(res, 401, { ok: false, code: 'UNAUTHORIZED', authenticated: false });
      return json(res, 200, { ok: true, authenticated: true, mustChangePassword: !!auth.admin.mustChangePassword, sessionExpiresAt: auth.session.expires_at });
    }

    if (method === 'POST' && path === '/api/admin/change-password') {
      // Restricted first-login session is allowed here (this is the only admin mutation
      // endpoint that must work before password change is completed).
      const body = await readBody(req);
      const hasCookie = Boolean((req.headers?.cookie || '').includes('netcafe_admin_session='));
      const hasAuth = Boolean(req.headers?.authorization);
      const hasXSession = Boolean(req.headers?.['x-admin-session']);
      const hasBodyToken = Boolean(body?.sessionToken);
      console.log('[change-password] auth-signals', { hasCookie, hasAuth, hasXSession, hasBodyToken, origin: req.headers?.origin || null, host: req.headers?.host || null, xfh: req.headers?.['x-forwarded-host'] || null, xfp: req.headers?.['x-forwarded-proto'] || null });
      const auth = await requireAdmin(req, res, { allowMustChangePassword: true, fallbackToken: body?.sessionToken }); if (!auth) {
        console.log('[change-password] REJECTED no valid session');
        return;
      }
      const result = await changeAdminPassword({ currentPassword: body.currentPassword, newPassword: body.newPassword }, req);
      if (!result.ok) {
        const status = result.code === 'INVALID_CREDENTIALS' ? 401 : 400;
        return json(res, status, result);
      }
      // force re-login after password change
      return json(res, 200, { ok: true, mustChangePassword: false, message: 'Password changed. Please log in again.' }, {
        'Set-Cookie': clearSessionCookie({ secure }),
      });
    }

    // Admin-only template routes
    if (path === '/api/admin/templates' && method === 'GET') {
      const auth = await requireAdmin(req, res); if (!auth) return;
      const { templates, byCat } = await computeCategoryStats();
      return json(res, 200, {
        ok: true,
        categories: CARD_TYPES.map(c => ({ id: c.id, name: c.name, label: c.label, issuer: c.label, description: c.description, hasBack: c.hasBack, color: c.color, icon: c.icon, passwordHint: c.passwordHint })),
        templates,
        stats: byCat,
      });
    }

    if (path === '/api/admin/templates' && method === 'POST') {
      const auth = await requireAdmin(req, res); if (!auth) return;
      const body = await readBody(req);
      const { errors, normalized } = validateTemplatePayload(body);
      if (errors.length) return json(res, 400, { ok: false, code: 'VALIDATION_ERROR', errors });

      const now = new Date().toISOString();
      const isNew = !body.id;
      const existing = body.id ? await getTemplateVariant(String(body.id)) : null;

      // Activation guard: never activate an incomplete or untested template.
      // "Incomplete" is blocked by validation above. "Untested" means draft.
      if (normalized.status === 'active') {
        const prevStatus = existing?.status || null;
        if (!existing || prevStatus === 'draft') {
          return json(res, 400, {
            ok: false,
            code: 'ACTIVATION_REQUIRES_TEST',
            message: 'Template must be tested before activation. Save as Draft, run Test Template, then Save as Tested/Activate.',
          });
        }
      }

      const wasTested = !!(existing?.testedAt) || ['tested','verified','active'].includes(existing?.status) || ['tested','verified','active'].includes(normalized.status);
      const record = {
        id: existing?.id || uid('tpl_'),
        ...normalized,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        createdBy: existing?.createdBy || 'admin',
        updatedBy: 'admin',
        versionHistory: existing?.versionHistory || [],
        testedAt: wasTested ? (existing?.testedAt || (['tested','verified','active'].includes(normalized.status) ? now : null)) : (existing?.testedAt || null),
        archivedFromStatus: normalized.status === 'archived' ? (existing?.archivedFromStatus || existing?.status || null) : (existing?.archivedFromStatus || null),
      };

      // If activating this template, deactivate other active templates for same category
      if (record.status === 'active') {
        const all = await listTemplateVariants();
        for (const t of all) {
          if (t.id !== record.id && t.category === record.category && t.status === 'active') {
            await upsertTemplateVariant({ ...t, status: 'verified', updatedAt: now, updatedBy: 'admin' });
          }
        }
      }

      await upsertTemplateVariant(record);
      await addAuditLog({ action: isNew ? 'template_created' : 'template_updated', actor: 'admin', templateId: record.id, category: record.category, status: record.status, name: record.name });
      return json(res, 200, { ok: true, template: record });
    }

    // Template actions by id
    const mAction = path.match(/^\/api\/admin\/templates\/([^/]+)\/(activate|archive|rollback)$/);
    if (mAction && method === 'POST') {
      const auth = await requireAdmin(req, res); if (!auth) return;
      const id = decodeURIComponent(mAction[1]);
      const action = mAction[2];
      const existing = await getTemplateVariant(id);
      if (!existing) return json(res, 404, { ok: false, code: 'NOT_FOUND', message: 'Template not found.' });
      const now = new Date().toISOString();
      const canActivate = (() => {
        if (['tested','verified','active'].includes(existing.status)) return true;
        if (existing.status === 'archived') {
          // Allow restore only if it was previously tested/verified/active.
          const from = existing.archivedFromStatus;
          if (['tested','verified','active'].includes(from)) return true;
          if (existing.testedAt) return true;
          return false;
        }
        return false; // draft or unknown
      })();
      if (action === 'activate') {
        if (!canActivate) {
          return json(res, 400, {
            ok: false,
            code: 'ACTIVATION_REQUIRES_TEST',
            message: 'This template cannot be activated because it has not been tested. Test the template first, then save it as Tested before activation.',
          });
        }
        const all = await listTemplateVariants();
        for (const t of all) {
          if (t.id !== existing.id && t.category === existing.category && t.status === 'active') {
            await upsertTemplateVariant({ ...t, status: 'verified', updatedAt: now, updatedBy: 'admin' });
          }
        }
        const updated = { ...existing, status: 'active', updatedAt: now, updatedBy: 'admin' };
        await upsertTemplateVariant(updated);
        await addAuditLog({ action: 'template_activated', actor: 'admin', templateId: id, category: existing.category });
        return json(res, 200, { ok: true, template: updated });
      }
      if (action === 'archive') {
        const updated = { ...existing, status: 'archived', archivedFromStatus: existing.status, updatedAt: now, updatedBy: 'admin' };
        await upsertTemplateVariant(updated);
        await addAuditLog({ action: 'template_archived', actor: 'admin', templateId: id, category: existing.category });
        return json(res, 200, { ok: true, template: updated });
      }
      if (action === 'rollback') {
        // rollback means: make this the active one for its category.
        // Never activate an untested draft.
        if (!canActivate) {
          return json(res, 400, {
            ok: false,
            code: 'ACTIVATION_REQUIRES_TEST',
            message: 'This template cannot be restored as active because it has not been tested.',
          });
        }
        const all = await listTemplateVariants();
        for (const t of all) {
          if (t.id !== existing.id && t.category === existing.category && t.status === 'active') {
            await upsertTemplateVariant({ ...t, status: 'verified', updatedAt: now, updatedBy: 'admin' });
          }
        }
        const updated = { ...existing, status: 'active', updatedAt: now, updatedBy: 'admin' };
        await upsertTemplateVariant(updated);
        await addAuditLog({ action: 'template_rollback_activated', actor: 'admin', templateId: id, category: existing.category });
        return json(res, 200, { ok: true, template: updated });
      }
    }

    // Delete template
    const mDelete = path.match(/^\/api\/admin\/templates\/([^/]+)$/);
    if (mDelete && method === 'DELETE') {
      const auth = await requireAdmin(req, res); if (!auth) return;
      const id = decodeURIComponent(mDelete[1]);
      const existing = await getTemplateVariant(id);
      if (!existing) return json(res, 404, { ok: false, code: 'NOT_FOUND', message: 'Template not found.' });
      // soft-delete by archiving (safer)
      const updated = { ...existing, status: 'archived', updatedAt: new Date().toISOString(), updatedBy: 'admin' };
      await upsertTemplateVariant(updated);
      await addAuditLog({ action: 'template_archived_delete', actor: 'admin', templateId: id, category: existing.category });
      return json(res, 200, { ok: true, template: updated });
    }

    // Audit log
    if (method === 'GET' && path === '/api/admin/audit') {
      const auth = await requireAdmin(req, res); if (!auth) return;
      return json(res, 200, { ok: true, entries: await listAuditLog(200) });
    }

    return json(res, 404, { ok: false, code: 'NOT_FOUND', message: 'API route not found.' });
  } catch (err) {
    if (err.message === 'BODY_TOO_LARGE') return json(res, 413, { ok: false, code: 'BODY_TOO_LARGE', message: 'Request body too large.' });
    if (err.message === 'INVALID_JSON') return json(res, 400, { ok: false, code: 'INVALID_JSON', message: 'Invalid JSON body.' });
    console.error('API error:', err);
    return json(res, 500, { ok: false, code: 'SERVER_ERROR', message: 'Internal server error.' });
  }
}
