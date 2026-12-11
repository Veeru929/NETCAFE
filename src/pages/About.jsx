import { Link } from 'react-router-dom'
import { useEffect } from 'react'
import './SimplePage.css'

export default function About() {
  useEffect(() => { document.title = 'About NETCAFE | Free ID Card Cropper & Print Studio' }, [])
  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">About NETCAFE</p>
          <h1 className="simple-title">Built for the people who print IDs every day.</h1>
          <p className="simple-lead">NETCAFE is a free, browser-based ID card cropping and print studio made for CSC operators, cyber cafes, photo studios, and citizens across India.</p>
        </div>
      </section>
      <section className="simple-body">
        <div className="container">
          <div className="simple-content">
            <div className="prose-block">
              <h2>What NETCAFE does</h2>
              <p>NETCAFE helps you turn government ID PDFs and images into clean, print-ready cards in seconds. Upload a document, auto-crop the front and back to the official CR80 size (85.6 × 54 mm), and print on an A4 sheet at 300 DPI — without Photoshop, without desktop software, and without signing up.</p>
              <p>We built NETCAFE to make everyday document printing faster, more accurate, and less wasteful. From Aadhaar and PAN to Ayushman, e-Shram, Voter ID, and passport photos, the tools are designed around real CSC and cyber cafe workflows.</p>
            </div>

            <div className="prose-block">
              <h2>What you can do with NETCAFE</h2>
              <ul>
                <li>Crop 14+ Indian ID card types to exact CR80 PVC size (85.6 × 54 mm).</li>
                <li>Batch-print up to 5 mixed cards on a single A4 sheet with the 5-in-1 tool.</li>
                <li>Create 30 or 42 passport photos on an A4 sheet with the Passport Photo Studio.</li>
                <li>Unlock password-protected e-Aadhaar and e-PAN PDFs in your browser.</li>
                <li>Download print-ready PNG/JPG outputs or print directly at 100% actual size.</li>
                <li>Switch themes and accent colors for a comfortable workspace.</li>
              </ul>
            </div>

            <div className="prose-block">
              <h2>Privacy-first by design</h2>
              <p>NETCAFE is designed to process files in your browser. Your documents and photos are not stored in a NETCAFE database. Theme preferences are saved locally on your device so your workspace feels the same next time you visit.</p>
              <p>For more details, read our <Link to="/privacy">Privacy Policy</Link>.</p>
            </div>

            <div className="prose-block">
              <h2>Independent utility</h2>
              <p>NETCAFE is an independent document layout and print-formatting utility. It is <strong>not</strong> affiliated with UIDAI, NSDL, UTIITSL, ECI, NHA, MoRTH, or any Government of India ministry. Always verify details against your official government document before printing.</p>
            </div>

            <div className="prose-block">
              <h2>Get in touch</h2>
              <p>Have feedback, a feature request, or a bug to report? We’d love to hear from you. Visit the <Link to="/contact">Contact page</Link>.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
