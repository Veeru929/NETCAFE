import { Link } from 'react-router-dom'
import { useEffect } from 'react'
import { GUIDES } from '../lib/guidesData'
import './SimplePage.css'
import './Guides.css'

export default function Guides() {
  useEffect(() => { document.title = 'Printing & Cropping Guides | NETCAFE' }, [])

  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">Guides & Help</p>
          <h1 className="simple-title">Printing guides for perfect ID cards.</h1>
          <p className="simple-lead">Practical guides for CR80 sizing, print settings, PDF passwords, passport photos, and troubleshooting — written for CSCs, cyber cafes, and everyday users.</p>
        </div>
      </section>

      <section className="simple-body">
        <div className="container">
          <div className="guides-grid">
            {GUIDES.map(g => (
              <Link to={`/guides/${g.slug}`} className="guide-card" key={g.slug}>
                <div className="guide-card-top">
                  <span className="guide-cat">{g.category}</span>
                  <span className="guide-updated">Updated {g.updated}</span>
                </div>
                <h2 className="guide-card-title">{g.title}</h2>
                <p className="guide-card-desc">{g.short}</p>
                <span className="guide-card-cta">Read guide <ArrowIcon /></span>
              </Link>
            ))}
          </div>

          <div className="guides-bottom-cta">
            <div>
              <h2>Ready to crop a card?</h2>
              <p>Use the NETCAFE tools to crop and print ID cards in the correct CR80 size.</p>
            </div>
            <div className="guides-bottom-actions">
              <Link to="/multi-card" className="btn btn-primary">5-in-1 Batch Tool</Link>
              <Link to="/" className="btn btn-outline">All Tools</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function ArrowIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
}
