// Session token fallback for preview/iframe environments where cookies may be blocked.
// Primary: in-memory. Secondary: sessionStorage (tab-scoped, cleared on tab close).
// Tertiary: window global (survives Vite HMR module reloads when storage is blocked).
// NEVER stored in localStorage.
const SS_KEY = 'netcafe_admin_session_token';
const WIN_KEY = '__netcafe_admin_session_token__';
let sessionToken = null;
try { if (typeof window !== 'undefined' && window[WIN_KEY]) sessionToken = window[WIN_KEY]; } catch {}

function readWindowToken() {
  try { return (typeof window !== 'undefined' && window[WIN_KEY]) || null; } catch { return null; }
}
function writeWindowToken(token) {
  try { if (typeof window !== 'undefined') { if (token) window[WIN_KEY] = token; else delete window[WIN_KEY]; } } catch {}
}
function readStoredToken() {
  try { return sessionStorage.getItem(SS_KEY) || null; } catch { return null; }
}
function writeStoredToken(token) {
  try {
    if (token) sessionStorage.setItem(SS_KEY, token);
    else sessionStorage.removeItem(SS_KEY);
  } catch {}
}

export function setSessionToken(token) {
  sessionToken = token || null;
  writeStoredToken(sessionToken);
  writeWindowToken(sessionToken);
}
export function clearSessionToken() {
  sessionToken = null;
  writeStoredToken(null);
  writeWindowToken(null);
}
export function getSessionToken() {
  return sessionToken || readStoredToken() || readWindowToken();
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getSessionToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    // Custom header fallback for environments that strip Authorization.
    headers['X-Admin-Session'] = token;
  }
  const res = await fetch(path, {
    credentials: 'include',
    headers,
    ...options,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { ok: false, code: 'INVALID_RESPONSE', message: text || 'Invalid server response' }; }
  if (!res.ok) {
    if (res.status === 401) {
      // Stale/missing session token; clear in-memory fallback.
      clearSessionToken();
    }
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    err.data = data;
    throw err;
  }
  return data;
}

export const adminApi = {
  status: () => request('/api/admin/status'),
  login: async (password) => {
    const data = await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
    if (data?.sessionToken) setSessionToken(data.sessionToken);
    return data;
  },
  logout: async () => {
    try {
      return await request('/api/admin/logout', { method: 'POST', body: '{}' });
    } finally {
      clearSessionToken();
    }
  },
  me: () => request('/api/admin/me'),
  changePassword: async (currentPassword, newPassword) => {
    const data = await request('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, sessionToken: getSessionToken() || undefined }),
    });
    // Server revokes sessions after password change; clear in-memory token.
    clearSessionToken();
    return data;
  },
  listTemplates: () => request('/api/admin/templates'),
  saveTemplate: (template) => request('/api/admin/templates', { method: 'POST', body: JSON.stringify(template) }),
  activateTemplate: (id) => request(`/api/admin/templates/${encodeURIComponent(id)}/activate`, { method: 'POST', body: '{}' }),
  archiveTemplate: (id) => request(`/api/admin/templates/${encodeURIComponent(id)}/archive`, { method: 'POST', body: '{}' }),
  rollbackTemplate: (id) => request(`/api/admin/templates/${encodeURIComponent(id)}/rollback`, { method: 'POST', body: '{}' }),
  audit: () => request('/api/admin/audit'),
};

export async function fetchActiveTemplates() {
  const res = await fetch('/api/templates/active', { credentials: 'same-origin' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  return data?.templates || [];
}

export async function fetchPublicTemplates(category) {
  const qs = category ? `?category=${encodeURIComponent(category)}` : '';
  const res = await fetch(`/api/templates/public${qs}`, { credentials: 'same-origin' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  return data?.templates || [];
}
