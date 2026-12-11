import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CARD_TYPES, getCardsByCategory } from '../lib/cardConfig'
import './Home.css'

const CATEGORIES = [
  { id: 'all', name: 'All Tools (16)' },
  { id: 'national', name: 'National ID' },
  { id: 'health', name: 'Health & Welfare' },
  { id: 'labour', name: 'Labour & Employment' },
  { id: 'photo', name: 'Photo Studio' },
]

const QUICK_CARDS = [
  { to: '/id-maker', count: '14 Types', title: 'Single ID Card Maker', sub: 'Auto-crop front & back for printing', icon: 'id' },
  { to: '/multi-card', count: 'Up to 5', title: '5-in-1 Batch Printing', sub: 'Arrange multiple cards on one A4 sheet', icon: 'batch' },
  { to: '/smart-cropper-online', count: 'Smart Tool', title: 'Smart Cropper', sub: 'Choose document type and crop fast', icon: 'crop' },
  { to: '/downloads', count: '12 Services', title: 'Document Downloads', sub: 'Official government portal links', icon: 'gov' },
  { to: '/photocutter', count: '30 / 42', title: 'Passport Photo Studio', sub: 'A4 photo sheets ready to print', icon: 'photo' },
  { to: '/pdf-tools', count: 'Utilities', title: 'PDF Tools', sub: 'PDF utilities & document helpers', icon: 'pdf' },
]

const FAQS = [
  {
    q: 'What is the official print size of Indian ID cards in cm, inches, and mm?',
    a: 'All official Indian ID cards (Aadhaar, PAN, Voter ID, Ayushman Bharat PM-JAY, Driving Licence, Kisan Card, e-Shram, ABHA) follow the ISO/IEC 7810 ID-1 (CR80) standard: exactly 85.60 mm × 53.98 mm (8.56 cm × 5.40 cm or 3.370 × 2.125 inches). At 300 DPI print resolution, this equals 1011 × 638 pixels.'
  },
  {
    q: 'Is NETCAFE free to use? Do I need to sign up?',
    a: 'Yes. NETCAFE is 100% free to use with no login, no subscription, and no watermarks. You can crop ID cards, generate A4 print sheets, and create passport photo layouts instantly in your browser.'
  },
  {
    q: 'How can I print 5 different ID cards on a single A4 paper sheet?',
    a: 'Use the 5-in-1 Batch Print tool at /multi-card. Upload up to 5 mixed PDFs or images (such as Aadhaar, PAN, Voter ID, Ayushman, and Kisan Card), and NETCAFE arranges all cards neatly on one A4 page with 0.4 cm spacing to save photo paper.'
  },
  {
    q: 'How do I crop a password-protected e-Aadhaar or e-PAN PDF?',
    a: 'Upload the encrypted PDF in the Aadhaar or PAN tool. When prompted, enter the official password (first 4 uppercase letters of name + birth year for e-Aadhaar; DDMMYYYY for e-PAN). The password is used only in your browser session to unlock the file and is never saved.'
  },
  {
    q: 'Does NETCAFE keep my documents or photos?',
    a: 'No. NETCAFE processes your files locally in your browser. Your PDFs, photos, and entered passwords are not uploaded to a NETCAFE database. You stay in control of your files.'
  },
  {
    q: 'Why does my printed card come out smaller than the PVC pouch?',
    a: 'This usually happens when the printer scales the page. In your browser print dialog, set Paper Size to A4, Scale to 100% (Actual Size), and Margins to None/Default. Also turn on Background graphics for proper colors.'
  },
]

export default function Home() {
  const [activeCat, setActiveCat] = useState('all')
  const [openFaq, setOpenFaq] = useState(0)

  const tools = useMemo(() => {
    const list = getCardsByCategory(activeCat)
    return list
  }, [activeCat])

  return (
    <div className="home">
      {/* HERO */}
      <section className="hero">
        <div className="hero-bg" aria-hidden="true">
          <span className="hero-orb hero-orb-a"></span>
          <span className="hero-orb hero-orb-b"></span>
          <span className="hero-grid"></span>
        </div>
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="hero-eyebrow">
              <span className="eyebrow-dot" aria-hidden="true"></span>
              Your local net café, online
            </p>
            <h1 className="hero-title">
              <span className="hero-title-main">Your Complete <span className="text-accent">Digital Service Center</span></span>
            </h1>
            <p className="hero-lead">
              ID card printing, government document access, passport photos and essential digital services &mdash; all in one convenient place.
            </p>
            <div className="hero-actions">
              <Link to="/id-maker" className="btn btn-primary">
                Make ID Card
                <ArrowRightIcon />
              </Link>
              <Link to="/downloads" className="btn btn-outline">
                Download Documents
              </Link>
              <Link to="/photocutter" className="btn btn-outline">
                Passport Photo Studio
              </Link>
            </div>
            <div className="hero-secondary-action">
              <a href="#all-tools" className="hero-secondary-link">Explore All Services <ArrowRightIcon /></a>
            </div>
            <div className="hero-trust">
              <div className="hero-trust-item">
                <CheckCircleIcon />
                <span>Free to use</span>
              </div>
              <div className="hero-trust-item">
                <CheckCircleIcon />
                <span>Files stay in your browser</span>
              </div>
              <div className="hero-trust-item">
                <CheckCircleIcon />
                <span>Works on mobile & desktop</span>
              </div>
            </div>
          </div>

          <div className="hero-panel">
            <div className="hero-panel-card">
              <div className="hero-panel-head">
                <span className="hero-panel-dot"></span>
                <span className="hero-panel-dot"></span>
                <span className="hero-panel-dot"></span>
                <span className="hero-panel-head-title">A4 Print Sheet Preview</span>
              </div>
              <div className="hero-panel-body">
                <div className="sheet-mock">
                  <div className="sheet-mock-page">
                    <div className="sheet-mock-header">
                      <span>NETCAFE • CR80 85.6×54mm • 300 DPI</span>
                    </div>
                    <div className="sheet-mock-row">
                      <div className="sheet-mock-card">
                        <div className="sheet-mock-card-top">
                          <span className="mini-chip">FRONT</span>
                          <span className="mini-lines">
                            <span></span><span></span><span></span>
                          </span>
                        </div>
                        <div className="sheet-mock-card-body">
                          <div className="mini-photo"></div>
                          <div className="mini-text">
                            <span style={{width:'80%'}}></span>
                            <span style={{width:'65%'}}></span>
                            <span style={{width:'72%'}}></span>
                            <span style={{width:'50%'}}></span>
                          </div>
                        </div>
                        <div className="sheet-mock-card-footer">
                          <span className="mini-qr"></span>
                          <span className="mini-id">XXXX XXXX 1234</span>
                        </div>
                      </div>
                      <div className="sheet-mock-card">
                        <div className="sheet-mock-card-top back">
                          <span className="mini-chip">BACK</span>
                        </div>
                        <div className="sheet-mock-card-body back">
                          <div className="mini-text wide">
                            <span style={{width:'90%'}}></span>
                            <span style={{width:'84%'}}></span>
                            <span style={{width:'76%'}}></span>
                            <span style={{width:'60%'}}></span>
                            <span style={{width:'70%'}}></span>
                          </div>
                          <div className="mini-barcode"></div>
                        </div>
                      </div>
                    </div>
                    <div className="sheet-mock-footer">
                      <span>Print at 100% Actual Size</span>
                      <span className="sheet-mock-badge">A4 Ready</span>
                    </div>
                  </div>
                </div>
                <div className="hero-panel-stats">
                  <div className="hps">
                    <span className="hps-value">85.6×54</span>
                    <span className="hps-label">mm CR80</span>
                  </div>
                  <div className="hps">
                    <span className="hps-value">300</span>
                    <span className="hps-label">DPI Output</span>
                  </div>
                  <div className="hps">
                    <span className="hps-value">16+</span>
                    <span className="hps-label">ID Tools</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* QUICK CATEGORY CARDS */}
      <section className="quick-cats">
        <div className="container">
          <div className="quick-cats-grid">
            {QUICK_CARDS.map((c) => (
              <Link to={c.to} className="quick-cat-card" key={c.title}>
                <div className="quick-cat-icon"><QuickIcon name={c.icon} /></div>
                <div className="quick-cat-body">
                  <span className="quick-cat-count">{c.count}</span>
                  <h3 className="quick-cat-title">{c.title}</h3>
                  <p className="quick-cat-sub">{c.sub}</p>
                </div>
                <span className="quick-cat-arrow" aria-hidden="true"><ArrowRightIcon /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS / TRUST STRIP */}
      <section className="trust-strip">
        <div className="container trust-strip-inner">
          <div className="trust-strip-left">
            <p className="section-label">Calibrated for real-world printing</p>
            <h2 className="section-title" style={{marginBottom: 10}}>How your file is processed</h2>
            <p className="section-desc">Calibrated ISO/IEC 7810 ID-1 card cropping with browser-based processing. Your file stays on your device &mdash; no account, no stored uploads.</p>
          </div>
          <div className="trust-strip-stats">
            <div className="trust-stat">
              <span className="trust-stat-value">₹0</span>
              <span className="trust-stat-label">100% Free Public Utility</span>
            </div>
            <div className="trust-stat">
              <span className="trust-stat-value">Zero DB</span>
              <span className="trust-stat-label">No accounts • No stored files</span>
            </div>
            <div className="trust-stat">
              <span className="trust-stat-value">300 DPI</span>
              <span className="trust-stat-label">High-density CR80 output</span>
            </div>
          </div>
        </div>
      </section>

      {/* ALL TOOLS */}
      <section className="all-tools" id="all-tools">
        <div className="container">
          <div className="all-tools-head">
            <div>
              <p className="section-label">The complete toolkit</p>
              <h2 className="section-title">All online ID card cropping & sizing tools</h2>
              <p className="section-desc">Pick a tool, upload your PDF or image, and get a print-ready A4 sheet in seconds. Every tool outputs exact CR80 size at 300 DPI.</p>
            </div>
          </div>

          <div className="tool-filters" role="tablist" aria-label="Tool categories">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                role="tab"
                aria-selected={activeCat === cat.id}
                className={`filter-pill ${activeCat === cat.id ? 'active' : ''}`}
                onClick={() => setActiveCat(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="tools-grid">
            {/* Multi-card special card */}
            {(activeCat === 'all' || activeCat === 'national') && (
              <Link to="/multi-card" className="tool-card tool-card-featured">
                <div className="tool-card-top">
                  <span className="tool-badge tool-badge-accent">BATCH PRINT</span>
                  <span className="tool-card-icon" style={{background: 'var(--accent-soft)', color: 'var(--accent)'}}><LayersIcon /></span>
                </div>
                <h3 className="tool-card-title">5 in 1 Card</h3>
                <p className="tool-card-desc">Batch upload 1 to 5 cards from 14 supported ID cards (Labour, PAN, Aadhaar, Voter, DL, Ayushman, APAAR, etc.). Auto-crops front & back to CR80 PVC size on 1 A4 page with 0.4cm gap.</p>
                <div className="tool-card-meta">
                  <span>14 Cards Supported • 0.4cm Spacing</span>
                </div>
                <span className="tool-card-cta">Open Tool <ArrowRightIcon /></span>
              </Link>
            )}

            {tools.map(card => (
              <Link to={`/${card.id === 'dl' ? 'driving-licence' : card.id === 'health10lakh' ? '10lakh' : card.id}`} className="tool-card" key={card.id}>
                <div className="tool-card-top">
                  <span className="tool-badge">{card.badge}</span>
                  <span className="tool-card-icon" style={{background: `${card.color}14`, color: card.color}}>
                    <CardTypeIcon name={card.icon} />
                  </span>
                </div>
                <h3 className="tool-card-title">{card.name}</h3>
                <p className="tool-card-desc">{card.description}</p>
                <div className="tool-card-meta">
                  <span>{card.sizeLabel}</span>
                </div>
                <span className="tool-card-cta">Open Tool <ArrowRightIcon /></span>
              </Link>
            ))}

            {/* Passport studio card */}
            {(activeCat === 'all' || activeCat === 'photo') && (
              <Link to="/photocutter" className="tool-card">
                <div className="tool-card-top">
                  <span className="tool-badge">42 / 30 Photos</span>
                  <span className="tool-card-icon" style={{background: '#eef2ff', color: '#4f46e5'}}><PhotoIcon /></span>
                </div>
                <h3 className="tool-card-title">Passport Photo Studio</h3>
                <p className="tool-card-desc">Advanced multi-person passport photo crop studio with live copy counters, smart crop, and A4 print sheets.</p>
                <div className="tool-card-meta"><span>35 × 45 mm • A4 Grid</span></div>
                <span className="tool-card-cta">Open Tool <ArrowRightIcon /></span>
              </Link>
            )}

            {/* Smart cropper card */}
            {(activeCat === 'all' || activeCat === 'national') && (
              <Link to="/smart-cropper-online" className="tool-card">
                <div className="tool-card-top">
                  <span className="tool-badge">Zero Install</span>
                  <span className="tool-card-icon" style={{background: '#ecfeff', color: '#0891b2'}}><CropIcon /></span>
                </div>
                <h3 className="tool-card-title">Smart Cropper Online</h3>
                <p className="tool-card-desc">All-in-one browser alternative to desktop .exe Smart Cropper tools for 13+ Indian ID PDFs. Pick a card type, upload, and print.</p>
                <div className="tool-card-meta"><span>85.6 × 54 mm • Browser</span></div>
                <span className="tool-card-cta">Open Tool <ArrowRightIcon /></span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* HOW TO STEPS */}
      <section className="steps-section">
        <div className="container">
          <div className="steps-head">
            <div>
              <p className="section-label">Simple workflow</p>
              <h2 className="section-title">How to crop & print any Indian ID card online</h2>
              <p className="section-desc">Four quick steps from PDF to a perfectly sized PVC-ready print sheet. No Photoshop, no desktop software, no signup.</p>
            </div>
          </div>
          <div className="steps-grid">
            <div className="step-card">
              <div className="step-num">1</div>
              <h3 className="step-title">Choose your ID card tool</h3>
              <p className="step-desc">Select from 14 dedicated tools like <Link to="/aadhaar">Aadhaar</Link>, <Link to="/pan">PAN</Link>, <Link to="/ayushman">Ayushman</Link>, <Link to="/voter">Voter ID</Link>, <Link to="/driving-licence">Driving Licence</Link>, or launch the <Link to="/multi-card">5-in-1 Batch Studio</Link>.</p>
            </div>
            <div className="step-card">
              <div className="step-num">2</div>
              <h3 className="step-title">Upload PDF or image</h3>
              <p className="step-desc">Drag and drop the official government PDF or a card image. For password-protected e-Aadhaar or e-PAN PDFs, enter the password to unlock it securely in your browser.</p>
            </div>
            <div className="step-card">
              <div className="step-num">3</div>
              <h3 className="step-title">Auto-crop to CR80 size</h3>
              <p className="step-desc">NETCAFE detects the card front and back, crops them cleanly, and scales to exact <strong>85.6 × 54 mm</strong> CR80 dimensions at 300 DPI print quality.</p>
            </div>
            <div className="step-card">
              <div className="step-num">4</div>
              <h3 className="step-title">Print or download A4 sheet</h3>
              <p className="step-desc">Print directly at <strong>100% Actual Size</strong> on A4 photo paper, or download the PNG/JPG layout for PVC tray printing and lamination.</p>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES / WHY */}
      <section className="features-section">
        <div className="container">
          <div className="features-head">
            <p className="section-label">Built for real work</p>
            <h2 className="section-title">Everything a CSC or cyber cafe needs &mdash; in one place</h2>
            <p className="section-desc">NETCAFE replaces clunky desktop croppers and Photoshop actions with a fast, browser-based workflow that works on Windows, Mac, Linux, and mobile.</p>
          </div>
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon"><ScanIcon /></div>
              <h3>Smart auto-crop</h3>
              <p>Automatically detects card front and back panels from PDFs and images, then scales them to exact CR80 dimensions.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><LayersIcon /></div>
              <h3>5-in-1 batch A4 sheet</h3>
              <p>Combine up to 5 different customer ID cards on a single A4 page to save photo paper and lamination pouches.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><LockIcon /></div>
              <h3>Password-protected PDFs</h3>
              <p>Unlock e-Aadhaar and e-PAN PDFs right in the browser. Your password is never stored or sent anywhere.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><PhotoIcon /></div>
              <h3>Passport photo studio</h3>
              <p>Create 35×45mm passport photos with 30 or 42-photo A4 layouts, single or multi-person, with live copy counters.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><PaletteIcon /></div>
              <h3>Themes & appearance <span className="feature-new">New</span></h3>
              <p>Switch between light and dark mode and pick an accent color that suits you. Your preference is saved automatically.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon"><ShieldIcon /></div>
              <h3>Private by design</h3>
              <p>Processing happens in your browser. No account, no database, no document storage. You control your files.</p>
            </div>
          </div>
        </div>
      </section>

      {/* SPECS */}
      <section className="specs-section">
        <div className="container specs-layout">
          <div className="specs-copy">
            <p className="section-label">ISO/IEC 7810 ID-1 standard</p>
            <h2 className="section-title">Professional ID card specs & print workflow</h2>
            <p className="section-desc">A calibrated reference for CSC operators, cyber cafes, and citizens converting government PDFs into durable, wallet-sized PVC cards.</p>

            <div className="specs-points">
              <div className="specs-point">
                <h3><span className="specs-point-icon"><RulerIcon /></span>CR80 physical dimensions</h3>
                <p>85.60 × 53.98 mm (3.370 × 2.125 in) — the same size as ATM cards, driving licences, and standard PVC ID cards.</p>
              </div>
              <div className="specs-point">
                <h3><span className="specs-point-icon"><PrinterIcon /></span>Print at 100% actual size</h3>
                <p>In the print dialog, set Scale to <strong>100% (Actual Size)</strong>, Paper to A4, and Margins to None. Never use "Fit to page".</p>
              </div>
              <div className="specs-point">
                <h3><span className="specs-point-icon"><ShieldIcon /></span>Secure & local</h3>
                <p>Your files are processed in the browser. No uploads to a NETCAFE database, no account, and no document retention.</p>
              </div>
            </div>
          </div>

          <div className="specs-table-wrap">
            <div className="specs-table-card">
              <div className="specs-table-head">
                <span>Print specification</span>
                <span className="pill">CR80 Standard</span>
              </div>
              <table className="specs-table">
                <tbody>
                  <tr>
                    <td>Standard card size (mm)</td>
                    <td><strong>85.60 × 53.98 mm</strong></td>
                  </tr>
                  <tr>
                    <td>Card size (cm)</td>
                    <td><strong>8.56 × 5.40 cm</strong></td>
                  </tr>
                  <tr>
                    <td>Card size (inches)</td>
                    <td><strong>3.370 × 2.125 in</strong></td>
                  </tr>
                  <tr>
                    <td>Pixel size @ 300 DPI</td>
                    <td><strong>1011 × 638 px</strong></td>
                  </tr>
                  <tr>
                    <td>A4 sheet size</td>
                    <td><strong>210 × 297 mm (2480×3508 px)</strong></td>
                  </tr>
                  <tr>
                    <td>Cards per A4 (5-in-1)</td>
                    <td><strong>Up to 5 cards (10 sides)</strong></td>
                  </tr>
                  <tr>
                    <td>Row spacing (5-in-1)</td>
                    <td><strong>0.40 cm gap</strong></td>
                  </tr>
                  <tr>
                    <td>Recommended print setting</td>
                    <td><strong>A4 • 100% • No margins</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="faq-section">
        <div className="container faq-layout">
          <div className="faq-head">
            <p className="section-label">Frequently asked questions</p>
            <h2 className="section-title">Quick answers for CSCs, cyber cafes & citizens</h2>
            <p className="section-desc">Common questions about card sizes, printing, passwords, and privacy.</p>
            <div className="faq-contact-card">
              <p className="faq-contact-title">Still have a question?</p>
              <p className="faq-contact-text">Check our printing guides or reach out — we're happy to help.</p>
              <div className="faq-contact-actions">
                <Link to="/guides" className="btn btn-outline btn-sm">View Guides</Link>
                <Link to="/contact" className="btn btn-ghost btn-sm">Contact</Link>
              </div>
            </div>
          </div>
          <div className="faq-list">
            {FAQS.map((item, i) => (
              <div className={`faq-item ${openFaq === i ? 'open' : ''}`} key={i}>
                <button
                  className="faq-question"
                  aria-expanded={openFaq === i}
                  onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
                >
                  <span>{item.q}</span>
                  <span className="faq-chevron" aria-hidden="true"><ChevronDownIcon /></span>
                </button>
                <div className="faq-answer" role="region">
                  <div className="faq-answer-inner">
                    <p>{item.a}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GOVERNMENT DOCUMENT ACCESS / PDF TOOLS */}
      <section className="home-services-band">
        <div className="container">
          <div className="home-services-band-grid">
            <div className="home-service-panel">
              <p className="section-label">Government Document Access</p>
              <h2 className="section-title" style={{fontSize:'clamp(24px,3.2vw,34px)'}}>Find the right official portal.</h2>
              <p className="section-desc" style={{marginBottom: 20}}>Need to download Aadhaar, PAN, Voter ID, Ayushman, ABHA, e-Shram or other documents? Use NETCAFE’s directory to reach the official government website.</p>
              <Link to="/downloads" className="btn btn-outline">Browse Document Downloads</Link>
            </div>
            <div className="home-service-panel">
              <p className="section-label">PDF Utilities</p>
              <h2 className="section-title" style={{fontSize:'clamp(24px,3.2vw,34px)'}}>Print-ready PDF tools.</h2>
              <p className="section-desc" style={{marginBottom: 20}}>Crop ID PDFs, create A4 print sheets, and prepare documents for printing. More general PDF utilities will appear here as they are completed.</p>
              <Link to="/pdf-tools" className="btn btn-outline">Open PDF Tools</Link>
            </div>
          </div>
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section className="bottom-cta">
        <div className="container bottom-cta-inner">
          <div>
            <p className="section-label">Ready to print?</p>
            <h2 className="section-title" style={{marginBottom: 10}}>Make your next ID card print perfect.</h2>
            <p className="section-desc">Pick a tool, upload your document, and get a CR80-ready A4 sheet in seconds. Free, private, and built for everyday work.</p>
          </div>
          <div className="bottom-cta-actions">
            <Link to="/multi-card" className="btn btn-primary">Open 5-in-1 Batch Tool</Link>
            <Link to="/photocutter" className="btn btn-outline">Passport Photo Studio</Link>
          </div>
        </div>
      </section>
    </div>
  )
}

/* ---------- Icons ---------- */
function ArrowRightIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
}
function CheckCircleIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
}
function ChevronDownIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
}
function LayersIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 2 8 4.5-8 4.5L4 6.5 12 2Z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 17.5 8 4.5 8-4.5"/></svg>
}
function PhotoIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-4.8-4.8a1 1 0 0 0-1.4 0L5 20"/></svg>
}
function CropIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
}
function ScanIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M8 12h8"/></svg>
}
function LockIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></svg>
}
function PaletteIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".7" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".7" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".7" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".7" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.7 1.5-1.5 0-.4-.1-.7-.4-1-.3-.3-.4-.6-.4-1 0-.8.7-1.5 1.5-1.5H16c3.3 0 6-2.7 6-6 0-5-4.5-9-10-9Z"/></svg>
}
function ShieldIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 20 6v5c0 5.5-3.8 8.7-8 10-4.2-1.3-8-4.5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-5"/></svg>
}
function RulerIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18v14H3z"/><path d="M7 5v4M11 5v3M15 5v4M19 5v3"/></svg>
}
function PrinterIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>
}

function CardTypeIcon({ name }) {
  // Simple generic icons based on type
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '1.6', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  switch (name) {
    case 'id':
      return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M15 9h2M15 13h2"/><circle cx="9" cy="10" r="1.5"/></svg>
    case 'credit-card':
      return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/></svg>
    case 'vote':
      return <svg {...common}><path d="m9 12 2 2 4-4"/><path d="M5 7h14l1 12H4L5 7Z"/><path d="M9 7V5a3 3 0 1 1 6 0v2"/></svg>
    case 'car':
      return <svg {...common}><path d="M5 17h14v-5l-2-4H7l-2 4v5Z"/><circle cx="8.5" cy="17" r="1.5"/><circle cx="15.5" cy="17" r="1.5"/><path d="M5 12h14"/></svg>
    case 'heart-pulse':
      return <svg {...common}><path d="M19 14c1.5-1.5 2-3.5 2-5.5A4.5 4.5 0 0 0 12 6.4 4.5 4.5 0 0 0 3 8.5c0 2 .5 4 2 5.5l7 7 7-7Z"/><path d="M3.5 12h3l1.5-2 2.5 5 1.5-3h3.5"/></svg>
    case 'heart':
      return <svg {...common}><path d="M19 14c1.5-1.5 2-3.5 2-5.5A4.5 4.5 0 0 0 12 6.4 4.5 4.5 0 0 0 3 8.5c0 2 .5 4 2 5.5l7 7 7-7Z"/></svg>
    case 'graduation-cap':
      return <svg {...common}><path d="m22 10-10-5L2 10l10 5 10-5Z"/><path d="M6 12v5c0 0 2.5 2 6 2s6-2 6-2v-5"/></svg>
    case 'shield-heart':
      return <svg {...common}><path d="M12 3 20 6v5c0 5.5-3.8 8.7-8 10-4.2-1.3-8-4.5-8-10V6l8-3Z"/><path d="M12 15.5s-3.5-2-3.5-4.2a2 2 0 0 1 3.5-1.3 2 2 0 0 1 3.5 1.3c0 2.2-3.5 4.2-3.5 4.2Z"/></svg>
    case 'hospital':
      return <svg {...common}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10M10 16h4"/></svg>
    case 'hard-hat':
      return <svg {...common}><path d="M2 18h20"/><path d="M4 18v-2a8 8 0 0 1 16 0v2"/><path d="M12 10V6"/><path d="M8 10 7 6M16 10l1-4"/></svg>
    case 'building':
      return <svg {...common}><rect x="4" y="3" width="10" height="18" rx="1"/><path d="M14 7h4a2 2 0 0 1 2 2v12H14"/><path d="M8 7h2M8 11h2M8 15h2"/></svg>
    case 'accessibility':
      return <svg {...common}><circle cx="12" cy="5" r="1.5"/><path d="m9 20 1-5 2-2 2 2 1 5"/><path d="m6 9 6 1 6-1"/><path d="m10 11-1 4M14 11l1 4"/></svg>
    case 'wheat':
      return <svg {...common}><path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M7 10c0-3 5-6 5-6s5 3 5 6c0 2-2 4-5 5-3-1-5-3-5-5Z"/><path d="M9 18c-2 0-4-1-5-3 2-1 4-1 6 0M15 18c2 0 4-1 5-3-2-1-4-1-6 0"/></svg>
    default:
      return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4"/></svg>
  }
}

function QuickIcon({ name }) {
  const common = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '1.6', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  switch (name) {
    case 'id': return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M15 9h2M15 13h2"/><circle cx="9" cy="10" r="1.5"/></svg>
    case 'health': return <svg {...common}><path d="M19 14c1.5-1.5 2-3.5 2-5.5A4.5 4.5 0 0 0 12 6.4 4.5 4.5 0 0 0 3 8.5c0 2 .5 4 2 5.5l7 7 7-7Z"/><path d="M12 8v6M9 11h6"/></svg>
    case 'work': return <svg {...common}><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="7" width="20" height="13" rx="2"/></svg>
    case 'photo': return <svg {...common}><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-4.8-4.8a1 1 0 0 0-1.4 0L5 20"/></svg>
    case 'crop': return <svg {...common}><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
    case 'batch': return <svg {...common}><path d="m12 2 8 4.5-8 4.5L4 6.5 12 2Z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 17.5 8 4.5 8-4.5"/></svg>
    case 'gov': return <svg {...common}><path d="M3 10h18"/><path d="M5 10V7l7-4 7 4v3"/><path d="M7 10v7M12 10v7M17 10v7"/><path d="M5 17h14v2H5z"/></svg>
    case 'pdf': return <svg {...common}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h2M9 18h6"/></svg>
    default: return <svg {...common}><circle cx="12" cy="12" r="9"/></svg>
  }
}
