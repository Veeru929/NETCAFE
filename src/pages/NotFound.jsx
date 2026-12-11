import { Link } from 'react-router-dom'
import './SimplePage.css'

export default function NotFound() {
  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">Page not found</p>
          <h1 className="simple-title">This page doesn't exist.</h1>
          <p className="simple-lead">The page you’re looking for may have been moved, or the link may be incorrect. Try one of the popular tools below.</p>
          <div className="simple-hero-actions">
            <Link to="/" className="btn btn-primary">Go to Home</Link>
            <Link to="/multi-card" className="btn btn-outline">Open 5-in-1 Tool</Link>
          </div>
        </div>
      </section>
      <section className="simple-body">
        <div className="container">
          <div className="notfound-links">
            <Link to="/aadhaar" className="notfound-link">Aadhaar Card Crop <span>→</span></Link>
            <Link to="/pan" className="notfound-link">PAN Card Crop <span>→</span></Link>
            <Link to="/voter" className="notfound-link">Voter ID Crop <span>→</span></Link>
            <Link to="/photocutter" className="notfound-link">Passport Photo Studio <span>→</span></Link>
            <Link to="/smart-cropper-online" className="notfound-link">Smart Cropper Online <span>→</span></Link>
          </div>
        </div>
      </section>
    </div>
  )
}
