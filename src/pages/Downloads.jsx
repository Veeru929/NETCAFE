import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import './SimplePage.css'
import './Downloads.css'

const SERVICES = [
  {
    id: 'aadhaar',
    title: 'Aadhaar Card',
    icon: 'id',
    authority: 'Unique Identification Authority of India (UIDAI)',
    description: 'Access UIDAI myAadhaar services to download e-Aadhaar, order PVC card, update details, and manage Aadhaar services.',
    note: 'e-Aadhaar download usually requires OTP verification on your Aadhaar-registered mobile number. Complete login/OTP on the official UIDAI portal.',
    url: 'https://myaadhaar.uidai.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'pan',
    title: 'PAN Card',
    icon: 'card',
    authority: 'Income Tax Department / Protean / UTIITSL',
    description: 'Access official PAN services for new PAN, correction/update, reprint, and e-PAN related services through authorized portals.',
    note: 'PAN services are provided through official authorized channels (Income Tax portal / Protean / UTIITSL). Use the official portal and follow the service you need.',
    url: 'https://www.incometax.gov.in/iec/foportal/',
    button: 'Visit Official Portal',
    secondaryLinks: [
      { label: 'Protean (NSDL) PAN Services', url: 'https://onlineservices.proteantech.in/paam/endUserRegisterContact.html' },
      { label: 'UTIITSL PAN Services', url: 'https://www.pan.utiitsl.com/' },
    ],
  },
  {
    id: 'voter',
    title: 'Voter ID / EPIC',
    icon: 'vote',
    authority: 'Election Commission of India (ECI)',
    description: 'Use the official voters\' services portal for e-EPIC download, voter registration, correction, and election-related services.',
    note: 'You may need to log in / verify identity on the official ECI portal to access your e-EPIC.',
    url: 'https://voters.eci.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'apaar',
    title: 'APAAR / ABC ID',
    icon: 'edu',
    authority: 'Ministry of Education / APAAR-ABC',
    description: 'Access APAAR (Automated Permanent Academic Account Registry) and ABC ID services for students.',
    note: 'APAAR issuance/use may involve school/institution verification and DigiLocker or other official authentication. Follow the actual process shown on the official portal.',
    url: 'https://apaar.education.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'eshram',
    title: 'e-Shram Card',
    icon: 'work',
    authority: 'Ministry of Labour & Employment',
    description: 'Access official e-Shram services for registration, update, and downloading your e-Shram card/UAN details.',
    note: 'Use your registered mobile number and OTP verification on the official e-Shram portal.',
    url: 'https://eshram.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'pmkisan',
    title: 'Kisan / Farmer Services (PM-KISAN)',
    icon: 'farm',
    authority: 'Department of Agriculture & Farmers Welfare (PM-KISAN)',
    description: 'Access official PM-KISAN beneficiary services, status checks, and farmer-related services on the PM-KISAN portal.',
    note: 'PM-KISAN services are different from Kisan Credit Card (KCC) and state Farmer Registry services. Use the correct official portal for the service you need.',
    url: 'https://pmkisan.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'ayushman',
    title: 'Ayushman Bharat / PM-JAY',
    icon: 'health',
    authority: 'National Health Authority (NHA)',
    description: 'Check beneficiary status and access Ayushman Bharat PM-JAY card services through the official beneficiary portal.',
    note: 'Beneficiary verification may require mobile/Aadhaar-related authentication on the official NHA portal.',
    url: 'https://beneficiary.nha.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'abha',
    title: 'ABHA Health Card',
    icon: 'health',
    authority: 'Ayushman Bharat Digital Mission (ABDM) / NHA',
    description: 'Create, log in, and download your ABHA (Ayushman Bharat Health Account) card from the official ABHA portal.',
    note: 'ABHA login/download may require Aadhaar/mobile/ABHA number and OTP verification on the official portal.',
    url: 'https://abha.abdm.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'dl',
    title: 'Driving Licence',
    icon: 'car',
    authority: 'Ministry of Road Transport & Highways (Parivahan/Sarathi)',
    description: 'Access official Parivahan/Sarathi services for driving licence application, status, download, and related services.',
    note: 'Driving licence services are state/RTO dependent on the official Sarathi/Parivahan portals. Select your state on the official portal.',
    url: 'https://sarathi.parivahan.gov.in/sarathiservice/stateSelection.do',
    button: 'Visit Official Portal',
    secondaryLinks: [
      { label: 'Parivahan Portal', url: 'https://parivahan.gov.in/' },
    ],
  },
  {
    id: 'uan',
    title: 'UAN / EPFO',
    icon: 'work',
    authority: 'Employees\' Provident Fund Organisation (EPFO)',
    description: 'Access EPFO member services for UAN, passbook, KYC, claim status, and other provident fund services.',
    note: 'EPFO member services require login/authentication on the official EPFO portal.',
    url: 'https://unifiedportal-mem.epfindia.gov.in/memberinterface/',
    button: 'Visit Official Portal',
    secondaryLinks: [
      { label: 'EPFO Main Website', url: 'https://www.epfindia.gov.in/' },
    ],
  },
  {
    id: 'udid',
    title: 'UDID Disability Card',
    icon: 'access',
    authority: 'Department of Empowerment of Persons with Disabilities',
    description: 'Access official UDID (Swavlamban) services for disability certificate/card application, status, and download.',
    note: 'UDID services may require login/registration on the official Swavlamban portal.',
    url: 'https://swavlambancard.gov.in/',
    button: 'Visit Official Portal',
  },
  {
    id: 'labour',
    title: 'State Labour Card / BOCW',
    icon: 'work',
    authority: 'State Labour Welfare Boards / BOCW Departments',
    description: 'Access official state labour welfare / BOCW (Building and Other Construction Workers) portals for registration, status, and card services.',
    note: 'Labour/BOCW cards are state-specific. There is no single universal download portal. Use your state’s official labour/BOCW portal.',
    url: null,
    button: null,
    secondaryLinks: [
      { label: 'UP BOCW (Uttar Pradesh)', url: 'https://www.upbocw.in/' },
      { label: 'Punjab BOCW', url: 'https://www.pbbocw.in/' },
      { label: 'Bihar BOCW', url: 'https://bocw.bihar.gov.in/' },
      { label: 'Haryana BOCW', url: 'https://hrylabour.gov.in/' },
      { label: 'Rajasthan Labour/BOCW', url: 'https://labour.rajasthan.gov.in/' },
    ],
  },
]

export default function Downloads() {
  useEffect(() => { document.title = 'Government Document Downloads & Official Portals | NETCAFE' }, [])

  return (
    <div className="simple-page">
      <section className="simple-hero">
        <div className="container simple-hero-inner">
          <p className="section-label">Official Portal Directory</p>
          <h1 className="simple-title">Government document downloads & services.</h1>
          <p className="simple-lead">Find the official portal for Aadhaar, PAN, Voter ID, Ayushman, ABHA, e-Shram and more. NETCAFE helps you reach the right government website — applications and downloads happen on the official portal.</p>
          <div className="downloads-hero-note">
            <span className="downloads-note-badge">Important</span>
            <p>NETCAFE does not collect OTPs, government passwords, or login credentials. Always verify the URL before entering personal details on any portal.</p>
          </div>
        </div>
      </section>

      <section className="simple-body">
        <div className="container">
          <div className="downloads-grid">
            {SERVICES.map((s) => (
              <article className="download-card" key={s.id}>
                <div className="download-card-top">
                  <div className="download-icon"><ServiceIcon name={s.icon} /></div>
                  <div className="download-card-badge">Official Portal</div>
                </div>
                <h2 className="download-card-title">{s.title}</h2>
                <p className="download-card-desc">{s.description}</p>
                <div className="download-meta">
                  <p className="download-meta-label">Issuing authority</p>
                  <p className="download-meta-value">{s.authority}</p>
                </div>
                <p className="download-note"><strong>Note:</strong> {s.note}</p>

                <div className="download-actions">
                  {s.url ? (
                    <a className="btn btn-primary btn-sm" href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.button} <ExternalIcon />
                    </a>
                  ) : (
                    <span className="download-state-note">Select your state portal below</span>
                  )}
                </div>

                {s.secondaryLinks && s.secondaryLinks.length > 0 && (
                  <div className="download-secondary-links">
                    <p className="download-secondary-label">{s.url ? 'Other official links' : 'Official state portals'}</p>
                    <ul>
                      {s.secondaryLinks.map((l) => (
                        <li key={l.url}>
                          <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label} <ExternalIcon /></a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ))}
          </div>

          <div className="downloads-disclaimer">
            <h2>Disclaimer</h2>
            <p>NETCAFE is an independent digital service directory and is not affiliated with or endorsed by any government department. Government applications, verification, and document issuance are handled by the respective official portals. Links are provided for convenience; always confirm you are on the official government website before sharing personal information.</p>
          </div>

          <div className="downloads-bottom-cta">
            <div>
              <h2>Need to print your downloaded ID?</h2>
              <p>After downloading your PDF from the official portal, use NETCAFE to crop and arrange it on a print-ready A4 sheet.</p>
            </div>
            <div className="downloads-bottom-actions">
              <Link to="/id-maker" className="btn btn-primary">Open ID Maker</Link>
              <Link to="/multi-card" className="btn btn-outline">5-in-1 Batch Print</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function ExternalIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0}}>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  )
}

function ServiceIcon({ name }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  switch (name) {
    case 'id': return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M15 9h2M15 13h2"/><circle cx="9" cy="10" r="1.5"/></svg>
    case 'card': return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/></svg>
    case 'vote': return <svg {...common}><path d="m9 12 2 2 4-4"/><path d="M5 7h14l1 12H4L5 7Z"/><path d="M9 7V5a3 3 0 1 1 6 0v2"/></svg>
    case 'edu': return <svg {...common}><path d="m22 10-10-5L2 10l10 5 10-5Z"/><path d="M6 12v5c0 0 2.5 2 6 2s6-2 6-2v-5"/></svg>
    case 'work': return <svg {...common}><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="7" width="20" height="13" rx="2"/></svg>
    case 'farm': return <svg {...common}><path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M7 10c0-3 5-6 5-6s5 3 5 6c0 2-2 4-5 5-3-1-5-3-5-5Z"/></svg>
    case 'health': return <svg {...common}><path d="M19 14c1.5-1.5 2-3.5 2-5.5A4.5 4.5 0 0 0 12 6.4 4.5 4.5 0 0 0 3 8.5c0 2 .5 4 2 5.5l7 7 7-7Z"/><path d="M12 8v6M9 11h6"/></svg>
    case 'car': return <svg {...common}><path d="M5 17h14v-5l-2-4H7l-2 4v5Z"/><circle cx="8.5" cy="17" r="1.5"/><circle cx="15.5" cy="17" r="1.5"/><path d="M5 12h14"/></svg>
    case 'access': return <svg {...common}><circle cx="12" cy="5" r="1.5"/><path d="m9 20 1-5 2-2 2 2 1 5"/><path d="m6 9 6 1 6-1"/></svg>
    default: return <svg {...common}><circle cx="12" cy="12" r="9"/></svg>
  }
}
