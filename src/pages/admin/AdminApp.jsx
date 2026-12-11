import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { adminApi } from '../../lib/adminApi';
import './admin.css';
import TemplateEditor from './TemplateEditor';

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', path: '/admin' },
  { id: 'templates', label: 'Document Templates', path: '/admin/templates' },
  { id: 'editor', label: 'Calibration Editor', path: '/admin/editor' },
  { id: 'history', label: 'Template History', path: '/admin/history' },
  { id: 'settings', label: 'Settings', path: '/admin/settings' },
];

function sectionFromPath(pathname) {
  if (pathname.startsWith('/admin/templates')) return 'templates';
  if (pathname.startsWith('/admin/editor') || pathname.startsWith('/admin/calibration')) return 'editor';
  if (pathname.startsWith('/admin/history')) return 'history';
  if (pathname.startsWith('/admin/settings')) return 'settings';
  if (pathname.startsWith('/admin/change-password')) return 'change-password';
  return 'dashboard';
}

export default function AdminApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(null);
  const [me, setMe] = useState(null);
  const [section, setSection] = useState(sectionFromPath(location.pathname));
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [data, setData] = useState({ categories: [], templates: [], stats: {} });
  const [dataError, setDataError] = useState('');
  const [audit, setAudit] = useState([]);
  const [notice, setNotice] = useState('');
  const [editorSeed, setEditorSeed] = useState(null); // { categoryId, template }

  useEffect(() => {
    setSection(sectionFromPath(location.pathname));
  }, [location.pathname]);

  async function refreshStatus({ downgradeOnError = false } = {}) {
    try {
      const s = await adminApi.status();
      setStatus(s);
      if (s.authenticated) {
        try {
          const m = await adminApi.me();
          setMe(m);
        } catch {
          // status said authenticated but /me failed transiently; keep status.
          setMe(prev => prev?.authenticated ? prev : { authenticated: true, mustChangePassword: !!s.mustChangePassword });
        }
      } else {
        setMe(null);
      }
      return s;
    } catch (e) {
      // Do not nuke a just-established session on a transient network/check error.
      if (downgradeOnError) {
        setStatus({ ok: false, configured: false, authenticated: false, error: e.message });
        setMe(null);
      }
      return null;
    }
  }

  async function refreshData() {
    try {
      const d = await adminApi.listTemplates();
      setData({ categories: d.categories || [], templates: d.templates || [], stats: d.stats || {} });
      setDataError('');
    } catch (e) {
      setDataError(e.message || 'Failed to load admin data');
    }
  }

  async function refreshAudit() {
    try {
      const a = await adminApi.audit();
      setAudit(a.entries || []);
    } catch {
      // non-fatal
    }
  }

  useEffect(() => {
    (async () => {
      setLoading(true);
      await refreshStatus({ downgradeOnError: true });
      setLoading(false);
    })();
  }, []);

  // Route guard: redirect based on auth state
  useEffect(() => {
    if (loading) return;
    const isLoginRoute = location.pathname.startsWith('/admin/login');
    const isChangePasswordRoute = location.pathname.startsWith('/admin/change-password');
    if (!status?.authenticated && !isLoginRoute) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (status?.authenticated && status?.mustChangePassword && !isChangePasswordRoute) {
      navigate('/admin/change-password', { replace: true });
      return;
    }
    if (status?.authenticated && !status?.mustChangePassword && (isLoginRoute || isChangePasswordRoute)) {
      navigate('/admin', { replace: true });
    }
  }, [loading, status?.authenticated, status?.mustChangePassword, location.pathname, navigate]);

  useEffect(() => {
    if (status?.authenticated && !status?.mustChangePassword) {
      refreshData();
      refreshAudit();
    }
  }, [status?.authenticated, status?.mustChangePassword]);

  const onLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const result = await adminApi.login(loginPassword);
      setLoginPassword('');
      setLoginError('');
      const mustChange = !!(result?.mustChangePassword);
      // Set authenticated state from the successful server-verified login response.
      // The server has already verified the password and created a valid HttpOnly session cookie.
      setStatus(s => ({ ...(s || {}), configured: true, ok: true, authenticated: true, mustChangePassword: mustChange }));
      setMe({ authenticated: true, mustChangePassword: mustChange });
      setNotice('');
      navigate(mustChange ? '/admin/change-password' : '/admin', { replace: true });
    } catch (err) {
      setLoginError(err.message || 'Login failed');
    } finally {
      setLoginBusy(false);
    }
  };

  const onLogout = async () => {
    try { await adminApi.logout(); } catch {}
    setMe(null);
    setStatus(s => ({ ...(s||{}), authenticated: false }));
    setData({ categories: [], templates: [], stats: {} });
    setAudit([]);
    setSection('dashboard');
    navigate('/admin/login', { replace: true });
  };

  const openEditor = (categoryId, template = null) => {
    setEditorSeed({ categoryId, template });
    setSection('editor');
    navigate('/admin/editor');
  };

  const onTemplateSaved = async (msg) => {
    setNotice(msg || 'Template saved.');
    await refreshData();
    await refreshAudit();
  };

  if (loading) {
    return <div className="admin-login-wrap"><div className="admin-login-card">Loading admin...</div></div>;
  }

  // Login screen (also shown for direct /admin access when not authenticated)
  const isLoginRoute = location.pathname.startsWith('/admin/login');
  if (!status?.authenticated) {
    return (
      <div className="admin-login-wrap">
        <div className="admin-login-card">
          <div className="admin-login-brand">
            <div style={{width:36,height:36,borderRadius:10,background:'#0f766e',display:'flex',alignItems:'center',justifyContent:'center',color:'#fff',fontWeight:800}}>N</div>
            <div>
              <div style={{fontWeight:800,color:'#0f172a'}}>NETCAFE</div>
              <div style={{fontSize:12,color:'#64748b'}}>Administrator access</div>
            </div>
          </div>
          <h1 className="admin-login-title">Admin login</h1>
          <p className="admin-login-sub">Sign in to manage document templates, calibration, and settings. This area is for authorized administrators only.</p>

          {!status?.configured && (
            <div className="admin-warn" style={{marginTop:16}}>
              Admin is not configured on this server. Set <span className="admin-kbd">NETCAFE_ADMIN_INITIAL_PASSWORD</span> in the server environment and restart the API server.
            </div>
          )}

          {notice && <div className="admin-success" style={{marginTop:16}}>{notice}</div>}
          {loginError && <div className="admin-error">{loginError}</div>}

          <form className="admin-form" onSubmit={onLogin} style={{marginTop:18}}>
            <div className="admin-field">
              <label htmlFor="admin-password">Administrator password</label>
              <input id="admin-password" type="password" autoComplete="current-password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} placeholder="Enter admin password" required />
            </div>
            <button className="admin-btn primary" type="submit" disabled={loginBusy || !status?.configured}>
              {loginBusy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p style={{marginTop:16,fontSize:12,color:'#64748b',lineHeight:1.6}}>
            Security note: authentication is verified server-side. Session uses an HttpOnly cookie. Footer Admin Access is a convenience link only, not a security boundary.
          </p>
          <p style={{marginTop:10,fontSize:12}}><Link to="/" style={{color:'#0f766e'}}>← Back to NETCAFE</Link></p>
        </div>
      </div>
    );
  }

  // Must change password
  if (status?.mustChangePassword || me?.mustChangePassword) {
    return <ChangePasswordScreen
      onDone={async (msg) => {
        // Password change revokes the session server-side and clears the cookie.
        // Force local state to logged-out, then route to login with a clear notice.
        setMe(null);
        setStatus(s => ({ ...(s || {}), authenticated: false, mustChangePassword: false }));
        setNotice(msg || 'Password changed. Please sign in again.');
        navigate('/admin/login', { replace: true });
      }}
      onSessionLost={async (msg) => {
        // Stale/missing session (e.g. preview cookie blocked on an old page load).
        // Force clean re-login so a fresh login establishes cookie+session correctly.
        try { await adminApi.logout(); } catch {}
        setMe(null);
        setStatus(s => ({ ...(s || {}), authenticated: false, mustChangePassword: false }));
        setNotice(msg || 'Your admin session was not available. Please sign in again.');
        navigate('/admin/login', { replace: true });
      }}
      onLogout={onLogout}
    />;
  }

  return (
    <div className="admin-shell">
      <div className="admin-topbar">
        <div className="admin-brand">
          <div style={{width:30,height:30,borderRadius:8,background:'#14b8a6',display:'flex',alignItems:'center',justifyContent:'center',color:'#042f2e',fontWeight:900}}>N</div>
          <span>NETCAFE Admin</span>
          <span className="admin-brand-badge">Template Manager</span>
        </div>
        <div className="admin-topbar-actions">
          <Link to="/" className="admin-btn ghost" style={{color:'#cbd5e1', borderColor:'transparent'}}>View site</Link>
          <button className="admin-btn ghost" style={{color:'#cbd5e1'}} onClick={onLogout}>Log out</button>
        </div>
      </div>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <nav className="admin-nav" aria-label="Admin sections">
            {SECTIONS.map(s => (
              <button key={s.id} className={section===s.id ? 'active' : ''} onClick={()=>{ setSection(s.id); navigate(s.path); }}>{s.label}</button>
            ))}
          </nav>
          <div style={{marginTop:20,padding:'14px',background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:12,fontSize:12,color:'#64748b',lineHeight:1.6}}>
            <strong style={{color:'#334155'}}>Admin note</strong><br/>
            Template changes affect customer cropping after activation. Uploaded samples are used for calibration only and are not stored on the server.
          </div>
        </aside>
        <main className="admin-main">
          {notice && <div className="admin-success">{notice}</div>}
          {dataError && <div className="admin-error">{dataError}</div>}

          {section === 'dashboard' && <Dashboard data={data} onOpenEditor={openEditor} onGoTemplates={()=>{ setSection('templates'); navigate('/admin/templates'); }} />}
          {section === 'templates' && <TemplateDirectory data={data} onRefresh={refreshData} onOpenEditor={openEditor} onNotice={setNotice} />}
          {section === 'editor' && <TemplateEditor seed={editorSeed} categories={data.categories} onSaved={onTemplateSaved} onCancel={()=>setSection('templates')} />}
          {section === 'history' && <TemplateHistory templates={data.templates} audit={audit} onRefresh={async()=>{await refreshData(); await refreshAudit();}} onOpenEditor={openEditor} onNotice={setNotice} />}
          {section === 'settings' && <AdminSettings onLogout={onLogout} onNotice={setNotice} />}
        </main>
      </div>
    </div>
  );
}

function ChangePasswordScreen({ onDone, onLogout, onSessionLost }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (newPassword !== confirm) { setErr('New password and confirmation do not match.'); return; }
    if (newPassword.length < 8) { setErr('New password must be at least 8 characters.'); return; }
    setBusy(true);
    try {
      await adminApi.changePassword(currentPassword, newPassword);
      await onDone();
    } catch (e) {
      // Stale/missing session (common when an old preview page was loaded before the
      // cookie/bearer fix, or when the session expired). Force a clean re-login.
      if (e?.status === 401 && onSessionLost) {
        await onSessionLost('Your admin session was not available. Please sign in again, then change the password.');
        return;
      }
      setErr(e.message || 'Failed to change password');
    } finally { setBusy(false); }
  };
  return (
    <div className="admin-login-wrap">
      <div className="admin-login-card">
        <h1 className="admin-login-title">Change password</h1>
        <p className="admin-login-sub">The initial administrator password must be changed before using the admin panel.</p>
        {err && <div className="admin-error">{err}</div>}
        <form className="admin-form" onSubmit={submit} style={{marginTop:18}}>
          <div className="admin-field">
            <label htmlFor="cur-pw">Current password</label>
            <input id="cur-pw" type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required />
          </div>
          <div className="admin-field">
            <label htmlFor="new-pw">New password</label>
            <input id="new-pw" type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required minLength={8} />
          </div>
          <div className="admin-field">
            <label htmlFor="new-pw2">Confirm new password</label>
            <input id="new-pw2" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={8} />
          </div>
          <button className="admin-btn primary" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Change password'}</button>
        </form>
        <p style={{marginTop:12}}><button className="admin-btn ghost" onClick={onLogout}>Log out</button></p>
      </div>
    </div>
  );
}

function Dashboard({ data, onOpenEditor, onGoTemplates }) {
  const templates = data.templates || [];
  const categories = data.categories || [];
  const activeCount = templates.filter(t => t.status === 'active').length;
  const draftCount = templates.filter(t => t.status === 'draft').length;
  const needsVerification = templates.filter(t => t.status === 'draft' || t.status === 'tested').length;
  const recent = [...templates].sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).slice(0,8);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Dashboard</h1>
          <p className="admin-page-sub">Overview of document template configuration used by customer ID tools.</p>
        </div>
        <button className="admin-btn primary" onClick={onGoTemplates}>Manage templates</button>
      </div>

      <div className="admin-grid-4">
        <div className="admin-card admin-stat"><div className="admin-stat-label">Document categories</div><div className="admin-stat-value">{categories.length}</div><div className="admin-stat-note">From existing NetCafe config</div></div>
        <div className="admin-card admin-stat"><div className="admin-stat-label">Template variants</div><div className="admin-stat-value">{templates.length}</div><div className="admin-stat-note">Saved admin-configured variants</div></div>
        <div className="admin-card admin-stat"><div className="admin-stat-label">Active templates</div><div className="admin-stat-value">{activeCount}</div><div className="admin-stat-note">Used by customer processing</div></div>
        <div className="admin-card admin-stat"><div className="admin-stat-label">Needs verification</div><div className="admin-stat-value">{needsVerification}</div><div className="admin-stat-note">{draftCount} draft, {needsVerification-draftCount} tested</div></div>
      </div>

      <div className="admin-card">
        <div className="admin-card-pad" style={{borderBottom:'1px solid #e2e8f0'}}>
          <h2 style={{margin:0,fontSize:18}}>Recently modified templates</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Category</th><th>Template</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead>
            <tbody>
              {recent.length === 0 && <tr><td colSpan={5} className="admin-muted">No admin templates saved yet. Add a template to replace unreliable auto-cropping for a document.</td></tr>}
              {recent.map(t => (
                <tr key={t.id}>
                  <td>{labelCategory(t.category, categories)}</td>
                  <td><strong>{t.name || t.version}</strong><div className="admin-muted" style={{fontSize:12}}>{t.issuer || ''}</div></td>
                  <td><StatusPill status={t.status} /></td>
                  <td className="admin-muted">{fmtDate(t.updatedAt)}</td>
                  <td><button className="admin-btn sm" onClick={()=>onOpenEditor(t.category, t)}>Edit / Test</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TemplateDirectory({ data, onRefresh, onOpenEditor, onNotice }) {
  const templates = data.templates || [];
  const categories = data.categories || [];
  const [busyId, setBusyId] = useState('');
  const [err, setErr] = useState('');

  const grouped = useMemo(() => {
    return categories.map(c => {
      const items = templates.filter(t => t.category === c.id).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
      const active = items.find(t => t.status === 'active') || null;
      return { ...c, items, active };
    });
  }, [categories, templates]);

  const doAction = async (id, action) => {
    setErr(''); setBusyId(id+action);
    try {
      if (action === 'activate') await adminApi.activateTemplate(id);
      if (action === 'archive') await adminApi.archiveTemplate(id);
      if (action === 'rollback') await adminApi.rollbackTemplate(id);
      await onRefresh();
      onNotice(`Template ${action}d.`);
    } catch (e) { setErr(e.message || 'Action failed'); }
    finally { setBusyId(''); }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Document Templates</h1>
          <p className="admin-page-sub">All 14 document categories. Add variants, test, activate, or roll back. Customer tools use the active variant per category.</p>
        </div>
        <button className="admin-btn primary" onClick={()=>onOpenEditor(categories[0]?.id || 'aadhaar', null)}>+ Add new template</button>
      </div>
      {err && <div className="admin-error">{err}</div>}

      <div style={{display:'grid', gap:16}}>
        {grouped.map(cat => (
          <div className="admin-card" key={cat.id}>
            <div className="admin-card-pad" style={{display:'flex',justifyContent:'space-between',gap:16,alignItems:'flex-start',flexWrap:'wrap',borderBottom:'1px solid #e2e8f0'}}>
              <div>
                <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
                  <h2 style={{margin:0,fontSize:20}}>{cat.name}</h2>
                  <span className="admin-pill gray">{cat.items.length} variant{cat.items.length===1?'':'s'}</span>
                  {cat.active ? <span className="admin-pill green">Active: {cat.active.name || cat.active.version}</span> : <span className="admin-pill amber">No active admin template</span>}
                </div>
                <div className="admin-muted" style={{fontSize:13,marginTop:6}}>{cat.issuer || cat.label || ''}</div>
              </div>
              <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                <button className="admin-btn sm primary" onClick={()=>onOpenEditor(cat.id, null)}>+ Add variant</button>
              </div>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Template / Version</th><th>Status</th><th>Front page</th><th>Back page</th><th>Updated</th><th>Actions</th></tr></thead>
                <tbody>
                  {cat.items.length === 0 && <tr><td colSpan={6} className="admin-muted">No saved admin template. Customer processing will use built-in detection/registry fallback until an active admin template is saved.</td></tr>}
                  {cat.items.map(t => (
                    <tr key={t.id}>
                      <td><strong>{t.name || t.version}</strong><div className="admin-muted" style={{fontSize:12}}>{t.version ? `Version: ${t.version}` : ''}{t.layoutDescription ? ` • ${t.layoutDescription}` : ''}</div></td>
                      <td><StatusPill status={t.status} /></td>
                      <td>{t.frontPage}</td>
                      <td>{t.backPage}</td>
                      <td className="admin-muted">{fmtDate(t.updatedAt)}</td>
                      <td>
                        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                          <button className="admin-btn sm" onClick={()=>onOpenEditor(cat.id, t)}>Edit / Test</button>
                          {t.status !== 'active' && t.status !== 'draft' && <button className="admin-btn sm" disabled={busyId===t.id+'activate'} onClick={()=>doAction(t.id,'activate')}>Activate</button>}
                          {t.status === 'draft' && <span className="admin-muted" style={{fontSize:12,alignSelf:'center'}}>Test before activation</span>}
                          {t.status !== 'archived' && t.status !== 'active' && <button className="admin-btn sm" disabled={busyId===t.id+'archive'} onClick={()=>doAction(t.id,'archive')}>Archive</button>}
                          {t.status === 'archived' && t.status !== 'draft' && <button className="admin-btn sm" disabled={busyId===t.id+'rollback'} onClick={()=>doAction(t.id,'rollback')}>Restore/Activate</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TemplateHistory({ templates, audit, onRefresh, onOpenEditor, onNotice }) {
  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Template History</h1>
          <p className="admin-page-sub">Saved versions and admin activity. Old versions remain available for rollback.</p>
        </div>
        <button className="admin-btn" onClick={onRefresh}>Refresh</button>
      </div>

      <div className="admin-card" style={{marginBottom:16}}>
        <div className="admin-card-pad" style={{borderBottom:'1px solid #e2e8f0'}}><h2 style={{margin:0,fontSize:18}}>Template versions</h2></div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Category</th><th>Name</th><th>Status</th><th>Created</th><th>Updated</th><th>Action</th></tr></thead>
            <tbody>
              {templates.length === 0 && <tr><td colSpan={6} className="admin-muted">No templates saved yet.</td></tr>}
              {[...templates].sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).map(t => (
                <tr key={t.id}>
                  <td>{t.category}</td>
                  <td><strong>{t.name || t.version}</strong></td>
                  <td><StatusPill status={t.status} /></td>
                  <td className="admin-muted">{fmtDate(t.createdAt)}</td>
                  <td className="admin-muted">{fmtDate(t.updatedAt)}</td>
                  <td><button className="admin-btn sm" onClick={()=>onOpenEditor(t.category, t)}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-card">
        <div className="admin-card-pad" style={{borderBottom:'1px solid #e2e8f0'}}><h2 style={{margin:0,fontSize:18}}>Admin activity log</h2></div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Time</th><th>Action</th><th>Category</th><th>Template</th></tr></thead>
            <tbody>
              {audit.length === 0 && <tr><td colSpan={4} className="admin-muted">No activity yet.</td></tr>}
              {audit.map(a => (
                <tr key={a.id}>
                  <td className="admin-muted">{fmtDate(a.ts)}</td>
                  <td>{a.action}</td>
                  <td>{a.category || '—'}</td>
                  <td className="admin-muted" style={{fontSize:12}}>{a.templateId || a.name || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminSettings({ onLogout, onNotice }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (newPassword !== confirm) { setErr('New password and confirmation do not match.'); return; }
    if (newPassword.length < 8) { setErr('New password must be at least 8 characters.'); return; }
    setBusy(true);
    try {
      await adminApi.changePassword(currentPassword, newPassword);
      onNotice('Password changed. Please sign in again.');
      await onLogout();
    } catch (e) {
      if (e?.status === 401) {
        onNotice('Your admin session was not available. Please sign in again.');
        await onLogout();
        return;
      }
      setErr(e.message || 'Failed to change password');
    } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Settings</h1>
          <p className="admin-page-sub">Administrator security and template-management settings.</p>
        </div>
      </div>

      <div className="admin-card admin-card-pad" style={{maxWidth:720}}>
        <h2 style={{marginTop:0,fontSize:18}}>Change administrator password</h2>
        <p className="admin-muted" style={{fontSize:14,lineHeight:1.6}}>Password is verified server-side and stored as a secure hash. Changing password revokes active sessions.</p>
        {err && <div className="admin-error">{err}</div>}
        <form className="admin-form" onSubmit={submit}>
          <div className="admin-field"><label>Current password</label><input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required autoComplete="current-password" /></div>
          <div className="admin-form-row">
            <div className="admin-field"><label>New password</label><input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required minLength={8} autoComplete="new-password" /></div>
            <div className="admin-field"><label>Confirm new password</label><input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" /></div>
          </div>
          <div><button className="admin-btn primary" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Change password'}</button></div>
        </form>
      </div>

      <div className="admin-card admin-card-pad" style={{maxWidth:720, marginTop:16}}>
        <h2 style={{marginTop:0,fontSize:18}}>Template defaults / policy</h2>
        <ul style={{margin:0,paddingLeft:18,color:'#475569',lineHeight:1.8,fontSize:14}}>
          <li>Default output: CR80 85.6 × 53.98 mm (ID-1) unless a template specifies otherwise.</li>
          <li>Only admin-configured templates with status <strong>Active</strong> are used by customer tools for that category.</li>
          <li>Template configuration is stored centrally on the server (DB/file adapter). Uploaded sample files are not stored.</li>
          <li>Customer tools fall back to built-in detection only when no active admin template exists; ambiguous cases require manual review.</li>
        </ul>
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    active: ['green', 'Active'],
    verified: ['blue', 'Verified'],
    tested: ['amber', 'Tested'],
    draft: ['gray', 'Draft'],
    archived: ['red', 'Archived'],
  };
  const [cls, label] = map[status] || ['gray', status || 'Unknown'];
  return <span className={`admin-pill ${cls}`}>{label}</span>;
}

function fmtDate(v) {
  if (!v) return '—';
  try { return new Date(v).toLocaleString(); } catch { return String(v); }
}
function labelCategory(id, categories) {
  return categories.find(c=>c.id===id)?.name || id;
}
