import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import './Layout.css'

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/id-maker', label: 'Make ID Card' },
  { to: '/downloads', label: 'Document Downloads' },
  { to: '/photocutter', label: 'Passport Photo Studio' },
  { to: '/pdf-tools', label: 'PDF Tools' },
  { to: '/guides', label: 'Help & Guides' },
  { to: '/about', label: 'About Us' },
]

const ACCENTS = [
  { id: 'teal', label: 'Teal', color: '#0f766e' },
  { id: 'indigo', label: 'Indigo', color: '#4f46e5' },
  { id: 'rose', label: 'Rose', color: '#be123c' },
  { id: 'amber', label: 'Amber', color: '#b45309' },
]

function getInitialTheme() {
  try {
    return localStorage.getItem('netcafe-theme') || 'light'
  } catch { return 'light' }
}
function getInitialAccent() {
  try {
    return localStorage.getItem('netcafe-accent') || 'teal'
  } catch { return 'teal' }
}

export default function Layout() {
  const [theme, setTheme] = useState(getInitialTheme)
  const [accent, setAccent] = useState(getInitialAccent)
  const [menuOpen, setMenuOpen] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const themeRef = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()
  const adminTapRef = useRef(0)

  const openAdmin = () => { navigate('/admin/login') }
  const onAdminKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openAdmin();
    }
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try { localStorage.setItem('netcafe-theme', theme) } catch {}
  }, [theme])

  useEffect(() => {
    if (accent === 'teal') {
      document.documentElement.removeAttribute('data-accent')
    } else {
      document.documentElement.setAttribute('data-accent', accent)
    }
    try { localStorage.setItem('netcafe-accent', accent) } catch {}
  }, [accent])

  useEffect(() => { setMenuOpen(false); setThemeOpen(false) }, [location.pathname])

  useEffect(() => {
    function onDoc(e) {
      if (themeRef.current && !themeRef.current.contains(e.target)) setThemeOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>

      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="NETCAFE home">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="32" height="32" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="2" y="2" width="28" height="28" rx="9" fill="currentColor" className="brand-mark-bg"/>
                <rect x="9" y="9" width="14" height="9.5" rx="1.8" fill="none" stroke="#fff" strokeWidth="1.4"/>
                <path d="M11.5 21.5h9" stroke="#fff" strokeWidth="1.4" strokeLinecap="round"/>
                <circle cx="16" cy="13.8" r="2.1" fill="#fff" fillOpacity="0.9"/>
                <path d="M12.5 18.5c0-1.7 1.6-2.8 3.5-2.8s3.5 1.1 3.5 2.8" stroke="#fff" strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
            </span>
            <span className="brand-name">NET<span className="brand-accent">CAFE</span></span>
          </Link>

          <button className="mobile-menu-toggle" aria-label="Toggle menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>
            <span></span><span></span><span></span>
          </button>

          <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Primary">
            {NAV_LINKS.map(l => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              >
                {l.label}
              </NavLink>
            ))}
            <div className="nav-mobile-cta">
              <Link to="/id-maker" className="btn btn-primary btn-sm">Make ID Card</Link>
            </div>
          </nav>

          <div className="header-actions">
            <div className="theme-picker" ref={themeRef}>
              <button
                className="icon-btn theme-trigger"
                aria-label="Theme settings"
                aria-expanded={themeOpen}
                onClick={() => setThemeOpen(v => !v)}
                title="Themes"
              >
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                <span className="theme-trigger-label">Theme</span>
              </button>
              {themeOpen && (
                <div className="theme-popover">
                  <div className="theme-popover-title">Appearance</div>
                  <div className="theme-mode-row">
                    <button className={`theme-mode-btn ${theme === 'light' ? 'active' : ''}`} onClick={() => setTheme('light')}>
                      <SunIcon /> Light
                    </button>
                    <button className={`theme-mode-btn ${theme === 'dark' ? 'active' : ''}`} onClick={() => setTheme('dark')}>
                      <MoonIcon /> Dark
                    </button>
                  </div>
                  <div className="theme-popover-title" style={{marginTop: 14}}>Accent color</div>
                  <div className="accent-row">
                    {ACCENTS.map(a => (
                      <button
                        key={a.id}
                        className={`accent-swatch ${accent === a.id ? 'active' : ''}`}
                        style={{ '--swatch': a.color }}
                        onClick={() => setAccent(a.id)}
                        aria-label={a.label}
                        title={a.label}
                      >
                        {accent === a.id && <CheckIcon />}
                      </button>
                    ))}
                  </div>
                  <p className="theme-popover-note">Your theme preference is saved on this device.</p>
                </div>
              )}
            </div>
            <Link to="/id-maker" className="btn btn-primary btn-sm header-cta">Make ID Card</Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="site-main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand-col">
            <div className="footer-brand">
              <span className="brand-mark small" aria-hidden="true">
                <svg viewBox="0 0 32 32" width="28" height="28" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="2" y="2" width="28" height="28" rx="9" fill="currentColor" className="brand-mark-bg"/>
                  <rect x="9" y="9" width="14" height="9.5" rx="1.8" fill="none" stroke="#fff" strokeWidth="1.4"/>
                  <path d="M11.5 21.5h9" stroke="#fff" strokeWidth="1.4" strokeLinecap="round"/>
                  <circle cx="16" cy="13.8" r="2.1" fill="#fff" fillOpacity="0.9"/>
                </svg>
              </span>
              <span className="brand-name">NET<span className="brand-accent">CAFE</span></span>
            </div>
            <p className="footer-tagline">Free online ID card cropper & 300 DPI print studio for Indian documents. Fast, private, and built for everyday CSC work.</p>
            <div className="footer-badges">
              <span className="pill pill-muted">100% Free</span>
              <span className="pill pill-muted">No Login</span>
              <span className="pill pill-muted">Client-side</span>
            </div>
          </div>

          <div className="footer-links-col">
            <h4 className="footer-heading">Popular Tools</h4>
            <ul className="footer-links">
              <li><Link to="/aadhaar">Aadhaar Card Crop</Link></li>
              <li><Link to="/pan">PAN Card Crop</Link></li>
              <li><Link to="/voter">Voter ID (e-EPIC)</Link></li>
              <li><Link to="/ayushman">Ayushman Card</Link></li>
              <li><Link to="/multi-card">5-in-1 Batch Print</Link></li>
              <li><Link to="/photocutter">Passport Photo Studio</Link></li>
            </ul>
          </div>

          <div className="footer-links-col">
            <h4 className="footer-heading">More Services</h4>
            <ul className="footer-links">
              <li><Link to="/id-maker">Make ID Card</Link></li>
              <li><Link to="/downloads">Document Downloads</Link></li>
              <li><Link to="/pdf-tools">PDF Tools</Link></li>
              <li><Link to="/smart-cropper-online">Smart Cropper Online</Link></li>
              <li><Link to="/driving-licence">Driving Licence</Link></li>
              <li><Link to="/guides">Printing Guides</Link></li>
            </ul>
          </div>

          <div className="footer-links-col">
            <h4 className="footer-heading">Company</h4>
            <ul className="footer-links">
              <li><Link to="/about">About NETCAFE</Link></li>
              <li><Link to="/privacy">Privacy Policy</Link></li>
              <li><Link to="/contact">Contact</Link></li>
              <li><Link to="/guides/cr80-print-settings">CR80 Print Settings</Link></li>
            </ul>
          </div>
        </div>

        <div className="container footer-bottom">
          <p className="footer-disclaimer">
            <strong>Disclaimer:</strong> NETCAFE is an independent document layout and print-formatting utility. It is <strong>not</strong> affiliated with UIDAI, NSDL, UTIITSL, ECI, NHA, MoRTH, or any Government of India ministry. Always verify details against your official government document before printing.
          </p>
          <div className="footer-bottom-row">
            <p>© {new Date().getFullYear()} NETCAFE. Built for CSC VLEs, cyber cafes & citizens.</p>
            <div className="footer-bottom-actions" aria-label="Footer actions">
              <Link to="/contact" className="footer-admin-btn" aria-label="Contact">Contact</Link>
              <button
                type="button"
                className="footer-admin-btn footer-admin-btn-discreet"
                aria-label="Admin Access"
                title="Admin Access"
                onClick={openAdmin}
                onKeyDown={onAdminKeyDown}
              >
                Admin Access
              </button>
              <span className="footer-bottom-note">Made with care • Works in your browser</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.22 4.22l1.77 1.77M17.01 17.01l1.77 1.77M2 12h2.5M19.5 12H22M4.22 19.78l1.77-1.77M17.01 6.99l1.77-1.77"/>
    </svg>
  )
}
function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3c.2 0 .4 0 .6.02A7 7 0 0 0 21 12.17c0 .21.01.41 0 .62z"/>
    </svg>
  )
}
function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  )
}
