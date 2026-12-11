import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import './SimplePage.css'

export default function Privacy() {
  useEffect(() => { document.title = 'Privacy Policy | NETCAFE' }, [])
  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">Privacy Policy</p>
          <h1 className="simple-title">Your documents stay yours.</h1>
          <p className="simple-lead">NETCAFE is built to be a private, browser-based utility. This page explains what we do (and don’t do) with your data.</p>
        </div>
      </section>
      <section className="simple-body">
        <div className="container">
          <div className="simple-content">
            <div className="prose-card">
              <div className="prose-block" style={{marginBottom: 0}}>
                <h2>Summary</h2>
                <ul>
                  <li><strong>No account required.</strong> You can use NETCAFE without signing up.</li>
                  <li><strong>Browser-based processing.</strong> Your PDF/image cropping happens in your browser.</li>
                  <li><strong>No document database.</strong> NETCAFE does not store your uploaded documents, photos, or passwords in a database.</li>
                  <li><strong>Local preferences.</strong> Theme and accent settings are saved in your browser’s local storage on your device.</li>
                </ul>
              </div>
            </div>

            <div className="prose-block">
              <h2>1. Documents and files you upload</h2>
              <p>When you upload a PDF or image to crop an ID card or create a passport photo sheet, the file is processed in your browser to generate the output. NETCAFE does not require you to create an account to use these tools.</p>
              <p>We do not store your uploaded files, generated outputs, or extracted document details in a NETCAFE database. You control when to download, print, or close the page.</p>
            </div>

            <div className="prose-block">
              <h2>2. Password-protected PDFs</h2>
              <p>Some tools (such as Aadhaar and PAN) allow you to enter a PDF password to unlock a protected file. The password is used only in your browser session to open the file for cropping. NETCAFE does not save your PDF password.</p>
            </div>

            <div className="prose-block">
              <h2>3. Local storage (theme preferences)</h2>
              <p>NETCAFE saves your appearance preferences (such as light/dark mode and accent color) in your browser’s local storage so the site remembers your choice on your device. You can clear this at any time by clearing your browser site data.</p>
            </div>

            <div className="prose-block">
              <h2>4. Analytics and cookies</h2>
              <p>NETCAFE itself does not require cookies for core cropping features. If analytics or advertising services are added in the future, this policy will be updated to describe what is used and why.</p>
            </div>

            <div className="prose-block">
              <h2>5. Third-party links</h2>
              <p>NETCAFE may contain links to external websites (for example, official government portals). We are not responsible for the privacy practices or content of those third-party sites.</p>
            </div>

            <div className="prose-block">
              <h2>6. Children’s privacy</h2>
              <p>NETCAFE is a general-purpose utility. We do not knowingly collect personal information from children. Because we do not require accounts or store uploaded documents, we do not build user profiles.</p>
            </div>

            <div className="prose-block">
              <h2>7. Changes to this policy</h2>
              <p>We may update this Privacy Policy from time to time. When we do, we will update the content on this page. Continued use of NETCAFE after changes means you accept the updated policy.</p>
            </div>

            <div className="prose-block">
              <h2>8. Contact</h2>
              <p>If you have questions about privacy or data handling, please reach out via the <Link to="/contact">Contact page</Link>.</p>
              <p><em>Last updated: December 2026</em></p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
