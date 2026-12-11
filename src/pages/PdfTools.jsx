import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import './SimplePage.css'
import './PdfTools.css'

export default function PdfTools() {
  useEffect(() => { document.title = 'PDF Tools | NETCAFE' }, [])

  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">PDF Utilities</p>
          <h1 className="simple-title">PDF tools for everyday work.</h1>
          <p className="simple-lead">General PDF utilities are being prepared. Right now, NETCAFE’s working PDF tools are focused on ID card cropping, A4 print layouts, and document-ready outputs.</p>
        </div>
      </section>

      <section className="simple-body">
        <div className="container">
          <div className="pdftools-status">
            <div className="pdftools-status-badge">Status</div>
            <div>
              <h2>General PDF utilities are coming soon</h2>
              <p>We’re not listing merge/split/compress/convert tools as available until they are fully working and tested. In the meantime, you can use the tools below that are already available in NETCAFE.</p>
            </div>
          </div>

          <div className="pdftools-grid">
            <Link to="/smart-cropper-online" className="pdftools-card">
              <div className="pdftools-card-icon"><CropIcon /></div>
              <p className="pdftools-card-kicker">Available now</p>
              <h3>ID PDF Cropper</h3>
              <p>Upload an ID PDF, auto-crop front/back to CR80 size, and generate an A4 print sheet.</p>
              <span className="pdftools-card-cta">Open Smart Cropper <ArrowIcon /></span>
            </Link>

            <Link to="/multi-card" className="pdftools-card">
              <div className="pdftools-card-icon"><BatchIcon /></div>
              <p className="pdftools-card-kicker">Available now</p>
              <h3>5-in-1 A4 PDF/Image Layout</h3>
              <p>Combine up to 5 ID cards into one A4 print-ready sheet with correct spacing and 300 DPI output.</p>
              <span className="pdftools-card-cta">Open 5-in-1 Batch <ArrowIcon /></span>
            </Link>

            <Link to="/photocutter" className="pdftools-card">
              <div className="pdftools-card-icon"><PhotoIcon /></div>
              <p className="pdftools-card-kicker">Available now</p>
              <h3>Passport Photo A4 Sheet</h3>
              <p>Create 30/42 passport photo sheets and download print-ready output.</p>
              <span className="pdftools-card-cta">Open Photo Studio <ArrowIcon /></span>
            </Link>
          </div>

          <div className="pdftools-planned">
            <h2>Planned utilities (not yet enabled)</h2>
            <p className="pdftools-planned-lead">These will appear here only after they are implemented and tested.</p>
            <div className="pdftools-planned-list">
              <div className="pdftools-planned-item"><span className="dot"></span><span>PDF to image</span></div>
              <div className="pdftools-planned-item"><span className="dot"></span><span>Image to PDF</span></div>
              <div className="pdftools-planned-item"><span className="dot"></span><span>Merge PDF</span></div>
              <div className="pdftools-planned-item"><span className="dot"></span><span>Split PDF</span></div>
              <div className="pdftools-planned-item"><span className="dot"></span><span>Compress PDF</span></div>
              <div className="pdftools-planned-item"><span className="dot"></span><span>Rotate PDF</span></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function ArrowIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
}
function CropIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
}
function BatchIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 2 8 4.5-8 4.5L4 6.5 12 2Z"/><path d="m4 12 8 4.5 8-4.5"/></svg>
}
function PhotoIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-4.8-4.8a1 1 0 0 0-1.4 0L5 20"/></svg>
}
