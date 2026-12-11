import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import './SimplePage.css'

export default function Contact() {
  useEffect(() => { document.title = 'Contact NETCAFE' }, [])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState('General feedback')
  const [message, setMessage] = useState('')

  const onSubmit = (e) => {
    e.preventDefault()
    const body = `Name: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}`
    const mailto = `mailto:support@netcafe.app?subject=${encodeURIComponent('[NETCAFE] ' + subject)}&body=${encodeURIComponent(body)}`
    window.location.href = mailto
  }

  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">Contact</p>
          <h1 className="simple-title">We’re here to help.</h1>
          <p className="simple-lead">Have a question, found a bug, or want to suggest a feature? Send us a message and we’ll get back to you.</p>
        </div>
      </section>
      <section className="simple-body">
        <div className="container">
          <div className="contact-layout">
            <div className="contact-card">
              <h2>Send a message</h2>
              <p>Fill out the form and we’ll open your email app with the details pre-filled. You can also email us directly.</p>
              <form className="form-grid" onSubmit={onSubmit}>
                <div className="form-field">
                  <label htmlFor="name">Your name</label>
                  <input id="name" className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter your name" required />
                </div>
                <div className="form-field">
                  <label htmlFor="email">Email address</label>
                  <input id="email" type="email" className="text-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
                </div>
                <div className="form-field">
                  <label htmlFor="subject">Subject</label>
                  <select id="subject" className="text-input" value={subject} onChange={(e) => setSubject(e.target.value)} style={{appearance:'auto'}}>
                    <option>General feedback</option>
                    <option>Bug report</option>
                    <option>Feature request</option>
                    <option>Printing / crop issue</option>
                    <option>Other</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="message">Message</label>
                  <textarea id="message" className="text-input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell us how we can help..." required />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary">Send Message</button>
                </div>
              </form>
            </div>

            <div className="contact-card">
              <h2>Other ways to reach us</h2>
              <p>For quick answers, you might also find what you need in our guides.</p>
              <div className="contact-details">
                <div className="contact-detail">
                  <h3>Email</h3>
                  <p><a href="mailto:support@netcafe.app">support@netcafe.app</a></p>
                </div>
                <div className="contact-detail">
                  <h3>Printing guides</h3>
                  <p>Step-by-step help for CR80 sizing, printer settings, and common issues. <Link to="/guides">Browse guides →</Link></p>
                </div>
                <div className="contact-detail">
                  <h3>Common questions</h3>
                  <p>Card size, password formats, print scaling, and more. <Link to="/#all-tools">See tools & FAQ on home →</Link></p>
                </div>
                <div className="contact-detail">
                  <h3>Response time</h3>
                  <p>We typically respond within 1–2 business days.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
