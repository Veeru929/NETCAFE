import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CARD_TYPES } from '../lib/cardConfig'
import './SimplePage.css'
import './IdMakerHub.css'

export default function IdMakerHub() {
  useEffect(() => { document.title = 'Make ID Card | NETCAFE' }, [])

  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">ID Card Maker</p>
          <h1 className="simple-title">Make print-ready ID cards in minutes.</h1>
          <p className="simple-lead">Upload your ID document PDF or image, auto-crop the front and back to CR80 size, and print on an A4 sheet at 300 DPI. Choose a single card tool, batch print, or the smart cropper.</p>
        </div>
      </section>

      <section className="simple-body">
        <div className="container">
          <div className="idmaker-options">
            <a className="idmaker-option-card" href="#supported-documents">
              <div className="idmaker-option-icon"><SingleIcon /></div>
              <p className="idmaker-option-kicker">Option 1</p>
              <h2 className="idmaker-option-title">Single ID Card</h2>
              <p className="idmaker-option-desc">Upload one ID document and automatically crop its front and back for printing.</p>
              <span className="idmaker-option-cta">Choose document type <ArrowIcon /></span>
            </a>

            <Link className="idmaker-option-card featured" to="/multi-card">
              <div className="idmaker-option-icon"><BatchIcon /></div>
              <p className="idmaker-option-kicker">Option 2</p>
              <h2 className="idmaker-option-title">5-in-1 Batch Printing</h2>
              <p className="idmaker-option-desc">Upload up to five different ID documents and arrange their card sides on one A4 sheet.</p>
              <span className="idmaker-option-cta">Open 5-in-1 Batch <ArrowIcon /></span>
            </Link>

            <Link className="idmaker-option-card" to="/smart-cropper-online">
              <div className="idmaker-option-icon"><CropIcon /></div>
              <p className="idmaker-option-kicker">Option 3</p>
              <h2 className="idmaker-option-title">Smart Cropper</h2>
              <p className="idmaker-option-desc">Choose your ID card type and access document-specific cropping from one place.</p>
              <span className="idmaker-option-cta">Open Smart Cropper <ArrowIcon /></span>
            </Link>
          </div>

          <div className="idmaker-supported" id="supported-documents">
            <div className="idmaker-supported-head">
              <div>
                <p className="section-label">Supported documents</p>
                <h2 className="section-title" style={{marginBottom: 10}}>Choose a document type</h2>
                <p className="section-desc">These are the ID card tools currently available in NETCAFE. Select one to open its crop and print page.</p>
              </div>
            </div>

            <div className="idmaker-doc-grid">
              {CARD_TYPES.map((card) => {
                const to = `/${card.id === 'dl' ? 'driving-licence' : card.id === 'health10lakh' ? '10lakh' : card.id}`
                return (
                  <Link to={to} className="idmaker-doc-card" key={card.id}>
                    <div className="idmaker-doc-top">
                      <span className="idmaker-doc-badge">{card.badge}</span>
                    </div>
                    <h3 className="idmaker-doc-title">{card.name}</h3>
                    <p className="idmaker-doc-desc">{card.description}</p>
                    <div className="idmaker-doc-meta">
                      <span>{card.sizeLabel}</span>
                      <span className="idmaker-doc-open">Open <ArrowIcon /></span>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>

          <div className="idmaker-note">
            <h2>Before you print</h2>
            <ul>
              <li>Use the original downloaded PDF when possible for the best crop and QR clarity.</li>
              <li>For password-protected e-Aadhaar/e-PAN PDFs, enter the password only when prompted.</li>
              <li>Check the preview before printing. If a crop looks off, try the Smart Cropper or re-upload a clearer file.</li>
              <li>NETCAFE formats documents for printing; it does not issue government IDs.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}

function ArrowIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
}
function SingleIcon() {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 15h4"/><circle cx="10" cy="10" r="1.5"/></svg>
}
function BatchIcon() {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 2 8 4.5-8 4.5L4 6.5 12 2Z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 17.5 8 4.5 8-4.5"/></svg>
}
function CropIcon() {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
}
