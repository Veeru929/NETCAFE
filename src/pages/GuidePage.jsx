import { Link, useParams } from 'react-router-dom'
import { useEffect } from 'react'
import { GUIDES, GUIDES_MAP } from '../lib/guidesData'
import NotFound from './NotFound'
import './SimplePage.css'
import './Guides.css'

export default function GuidePage() {
  const { slug } = useParams()
  const guide = GUIDES_MAP[slug]

  useEffect(() => {
    if (guide) document.title = `${guide.title} | NETCAFE Guides`
  }, [guide])

  if (!guide) return <NotFound />

  const related = GUIDES.filter(g => g.slug !== guide.slug).slice(0, 4)

  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <div className="tool-breadcrumb" style={{marginBottom: 18}}>
            <Link to="/">Home</Link><span>/</span><Link to="/guides">Guides</Link><span>/</span><span>{guide.category}</span>
          </div>
          <p className="section-label">{guide.category} Guide</p>
          <h1 className="simple-title" style={{maxWidth: 980}}>{guide.title}</h1>
          <p className="simple-lead">{guide.intro}</p>
          <p className="guide-meta-line">Updated: {guide.updated} • By NETCAFE</p>
        </div>
      </section>

      <section className="simple-body">
        <div className="container guide-layout">
          <article className="guide-article">
            {guide.sections.map((s, i) => (
              <div className="guide-section" key={i}>
                <h2>{s.heading}</h2>
                {s.paragraphs && s.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
                {s.bullets && (
                  <ul className="guide-bullets">
                    {s.bullets.map((b, j) => <li key={j}>{b}</li>)}
                  </ul>
                )}
                {s.table && (
                  <div className="guide-table-wrap">
                    <table className="guide-table">
                      <thead>
                        <tr>{s.table.headers.map((h, j) => <th key={j}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {s.table.rows.map((row, r) => (
                          <tr key={r}>{row.map((cell, c) => <td key={c}>{cell}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}

            <div className="guide-article-cta">
              <h3>Try it in NETCAFE</h3>
              <p>Crop your ID card to exact CR80 size and print on A4 at 300 DPI — free, no login.</p>
              <div className="guide-article-cta-actions">
                <Link to="/smart-cropper-online" className="btn btn-primary btn-sm">Open Smart Cropper</Link>
                <Link to="/multi-card" className="btn btn-outline btn-sm">5-in-1 Batch Tool</Link>
              </div>
            </div>
          </article>

          <aside className="guide-aside">
            <div className="guide-aside-card">
              <h3>More guides</h3>
              <ul className="guide-aside-list">
                {related.map(g => (
                  <li key={g.slug}>
                    <Link to={`/guides/${g.slug}`}>
                      <span className="guide-aside-cat">{g.category}</span>
                      <span className="guide-aside-title">{g.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link to="/guides" className="guide-aside-all">View all guides →</Link>
            </div>

            <div className="guide-aside-card">
              <h3>Popular tools</h3>
              <ul className="guide-aside-list compact">
                <li><Link to="/aadhaar"><span className="guide-aside-title">Aadhaar Card Crop</span></Link></li>
                <li><Link to="/pan"><span className="guide-aside-title">PAN Card Crop</span></Link></li>
                <li><Link to="/multi-card"><span className="guide-aside-title">5-in-1 Batch Print</span></Link></li>
                <li><Link to="/photocutter"><span className="guide-aside-title">Passport Photo Studio</span></Link></li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </div>
  )
}
