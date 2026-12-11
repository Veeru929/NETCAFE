import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CARD_TYPES, CARD_TYPE_MAP } from '../lib/cardConfig'
import { processCardFile, composeA4Single, downloadCanvas, printCanvas, isPasswordError, isPasswordIncorrect, getProcessingErrorMessage, validateUploadFile, drawDebugOverlay, isDebugModeEnabled } from '../lib/pdfCrop'
import { downloadA4Pdf, downloadZip, buildSingleCardExportItems } from '../lib/exportUtils'
import { fetchActiveTemplates, fetchPublicTemplates } from '../lib/adminApi'
import './ToolPage.css'
import RecognitionPanel from '../components/RecognitionPanel'
import ManualCropAdjuster from '../components/ManualCropAdjuster'
import './MultiCard.css'

export default function SmartCropper() {
  const [cardTypeId, setCardTypeId] = useState('aadhaar')
  const [file, setFile] = useState(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState({ percent: 0, message: '' })
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [fileName, setFileName] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [debugMode] = useState(() => isDebugModeEnabled())
  const [exporting, setExporting] = useState('')
  const [availableTemplates, setAvailableTemplates] = useState([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [templatesLoaded, setTemplatesLoaded] = useState(false)
  const inputRef = useRef(null)

  const card = CARD_TYPE_MAP[cardTypeId] || CARD_TYPES[0]

  useEffect(() => { document.title = 'Smart Cropper Online Free — Auto Crop ID Card PDF | NETCAFE' }, [])

  const reset = () => {
    setFile(null); setPassword(''); setShowPassword(false); setNeedsPassword(false)
    setPasswordError(''); setProcessing(false); setProgress({ percent: 0, message: '' }); setError(''); setResult(null); setFileName('')
    if (inputRef.current) inputRef.current.value = ''
  }

  useEffect(() => {
    let cancelled = false
    setTemplatesLoaded(false)
    ;(async () => {
      try {
        const list = await fetchPublicTemplates(cardTypeId)
        if (cancelled) return
        setAvailableTemplates(list || [])
        const active = (list || []).find(t => t.status === 'active') || (list || []).find(t => t.status === 'verified') || (list || [])[0] || null
        setSelectedTemplateId(active?.id || '')
      } catch {
        if (!cancelled) { setAvailableTemplates([]); setSelectedTemplateId('') }
      } finally {
        if (!cancelled) setTemplatesLoaded(true)
      }
    })()
    return () => { cancelled = true }
  }, [cardTypeId])

  const onFile = async (f) => {
    if (!f) return
    setError(''); setPasswordError(''); setNeedsPassword(false); setResult(null); setProgress({ percent: 0, message: '' })
    try {
      await validateUploadFile(f)
    } catch (err) {
      setFile(null); setFileName('')
      if (inputRef.current) inputRef.current.value = ''
      setError(getProcessingErrorMessage(err, 'Could not read this file.'))
      return
    }
    setFile(f)
    setFileName(f.name.replace(/\.[^.]+$/, ''))
  }

  const handleProcess = async (pwdOverride) => {
    if (!file) return
    setProcessing(true); setError(''); setPasswordError(''); setProgress({ percent: 2, message: 'Starting...' })
    try {
      const pwd = pwdOverride !== undefined ? pwdOverride : password
      let adminTemplate = null
      try {
        const publicTemplates = availableTemplates.length ? availableTemplates : await fetchPublicTemplates(cardTypeId)
        if (publicTemplates && publicTemplates.length) {
          if (!availableTemplates.length) setAvailableTemplates(publicTemplates)
          adminTemplate = publicTemplates.find(t => t.id === selectedTemplateId)
            || publicTemplates.find(t => t.status === 'active')
            || publicTemplates.find(t => t.status === 'verified')
            || publicTemplates[0]
            || null
        } else {
          const activeTemplates = await fetchActiveTemplates()
          adminTemplate = (activeTemplates || []).find(t => t.category === cardTypeId && t.status === 'active') || null
        }
      } catch { /* no admin template service available */ }

      // Phase 7 safety: PAN/Voter must use an admin-calibrated template (no guessed/fallback crop).
      if (!adminTemplate && (cardTypeId === 'pan' || cardTypeId === 'voter')) {
        throw new Error('Document layout not verified. Please select another available template or request administrator review.')
      }

      const res = await processCardFile(file, {
        password: pwd,
        cardType: cardTypeId,
        scale: 4,
        adminTemplate,
        onProgress: (p) => { if (p) setProgress({ percent: p.percent || 0, message: p.message || '' }) },
      })
      setProgress({ percent: 92, message: 'Building A4 sheet...' })
      const sheet = composeA4Single(res.frontCanvas, res.backCanvas, { title: card.name })
      let debugCanvas = null
      if (debugMode) {
        try {
          debugCanvas = drawDebugOverlay(res.sourceCanvas, {
            metadata: res.metadata,
            frontRect: res.frontRect,
            backRect: res.backRect,
            label: `NETCAFE debug • ${card.name} • ${res.method}`,
            extraLines: [`file: ${file.name} (${file.type || 'unknown'}, ${file.size} bytes)`],
            cropValidation: res.cropValidation || null,
            templateUsed: res.templateUsed || null,
            recognition: res.recognition || null,
          })
        } catch (e) { console.warn('Debug overlay failed:', e) }
      }
      setResult({ frontCanvas: res.frontCanvas, backCanvas: res.backCanvas, sheetCanvas: sheet, recognition: res.recognition || null, debugCanvas, cropValidation: res.cropValidation || null, templateUsed: res.templateUsed || null, method: res.method, sourceCanvas: res.sourceCanvas, sourceWidth: res.width, sourceHeight: res.height, frontRect: res.frontRect, backRect: res.backRect })
      setNeedsPassword(false)
      setProgress({ percent: 100, message: 'Done' })
    } catch (err) {
      console.error(err)
      if (isPasswordError(err)) {
        setNeedsPassword(true)
        if (isPasswordIncorrect(err)) setPasswordError('Incorrect password. Please check and try again.')
        else setPasswordError('')
      } else {
        setError(getProcessingErrorMessage(err, 'Something went wrong while processing this file. Please make sure it is a valid PDF or image and try again.'))
      }
    } finally { setProcessing(false) }
  }

  const handlePasswordSubmit = (e) => {
    e.preventDefault()
    if (!password) { setPasswordError('Please enter the password.'); return }
    handleProcess(password)
  }

  const doDownloadSheet = () => { if (result?.sheetCanvas) downloadCanvas(result.sheetCanvas, (fileName || cardTypeId) + '-netcafe-a4.png', 'image/png') }
  const doDownloadFront = () => { if (result?.frontCanvas) downloadCanvas(result.frontCanvas, (fileName || cardTypeId) + '-front.png', 'image/png') }
  const doDownloadBack = () => { if (result?.backCanvas) downloadCanvas(result.backCanvas, (fileName || cardTypeId) + '-back.png', 'image/png') }
  const doPrint = () => { if (result?.sheetCanvas) printCanvas(result.sheetCanvas, `${card.name} - NETCAFE Print`) }

  const doDownloadPdf = async () => {
    if (!result?.sheetCanvas) return
    setExporting('pdf')
    try { await downloadA4Pdf(result.sheetCanvas, (fileName || cardTypeId) + '-netcafe-a4', { title: `${card.name} - NETCAFE A4 Print Sheet` }) }
    catch (e) { console.error('PDF export failed', e); alert(e?.message || 'PDF export failed.') }
    finally { setExporting('') }
  }
  const doDownloadZip = async () => {
    if (!result) return
    setExporting('zip')
    try {
      const items = buildSingleCardExportItems({ frontCanvas: result.frontCanvas, backCanvas: result.backCanvas, sheetCanvas: result.sheetCanvas, fileBase: fileName || cardTypeId })
      await downloadZip(items, (fileName || cardTypeId) + '-netcafe')
    } catch (e) { console.error('ZIP export failed', e); alert(e?.message || 'ZIP export failed.') }
    finally { setExporting('') }
  }

  return (
    <div className="tool-page">
      <section className="tool-hero">
        <div className="container tool-hero-inner">
          <div className="tool-breadcrumb">
            <Link to="/">Home</Link><span>/</span><span>Smart Cropper Online</span>
          </div>
          <div className="tool-hero-badge-row">
            <span className="pill">Zero-Install Browser Utility</span>
            <span className="pill pill-muted">13+ Card Types</span>
          </div>
          <h1 className="tool-title">Smart Cropper Online Free — Auto-Crop Any ID Card PDF</h1>
          <p className="tool-lead">
            Instant web alternative to desktop Smart Cropper .exe software. Crop Aadhaar, PAN, Ayushman, Voter, DL, e-Shram and more to exact <strong>85.6×54mm CR80</strong> (1011×638 px) A4 print sheets — no login, no install.
          </p>
          <div className="tool-hero-meta">
            <span className="tool-meta-chip"><span className="meta-dot"></span>All-in-one card selector</span>
            <span className="tool-meta-chip"><span className="meta-dot"></span>300 DPI A4 output</span>
            <span className="tool-meta-chip"><span className="meta-dot"></span>Works on Windows, Mac, Linux & mobile</span>
          </div>
        </div>
      </section>

      <section className="tool-workspace">
        <div className="container">
          {!result ? (
            <div className="workspace-card">
              <div className="workspace-card-head">
                <div>
                  <p className="workspace-step">Smart Cropper</p>
                  <h2 className="workspace-title">Select card type & upload your PDF</h2>
                  <p className="workspace-sub">Pick the document type, then upload a PDF or image. NETCAFE will auto-crop front and back to CR80 size on an A4 sheet.</p>
                </div>
                <div className="workspace-head-aside">
                  <span className="pill pill-muted">CR80 85.6×54mm</span>
                </div>
              </div>
              <div className="workspace-body">
                <div className="smart-type-row">
                  <label className="smart-type-label" htmlFor="cardType">Document type</label>
                  <select id="cardType" className="text-input smart-type-select" value={cardTypeId} onChange={(e) => setCardTypeId(e.target.value)}>
                    {CARD_TYPES.map(c => (
                      <option key={c.id} value={c.id}>{c.name} {c.badge ? `(${c.badge})` : ''}</option>
                    ))}
                  </select>
                  <p className="smart-type-hint">Selected: <strong>{card.name}</strong> — {card.sizeLabel}</p>
                </div>

                <div
                  className={`dropzone ${dragOver ? 'dragover' : ''} ${file ? 'has-file' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); onFile(e.dataTransfer.files?.[0]) }}
                  onClick={() => { if (!file) inputRef.current?.click() }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
                  role="button" tabIndex={0}
                >
                  <input ref={inputRef} type="file" accept=".pdf,image/*,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
                  <div className="dropzone-icon"><UploadIcon /></div>
                  {!file ? (
                    <>
                      <p className="dropzone-title">Drag & drop your {card.shortName} PDF or image here</p>
                      <p className="dropzone-sub">Supports PDF, JPG, PNG, WebP. Auto-detects front and back panels to exact CR80 size.</p>
                      <span className="btn btn-primary btn-sm dropzone-btn">Select File</span>
                    </>
                  ) : (
                    <>
                      <p className="dropzone-title">{file.name}</p>
                      <p className="dropzone-sub">{formatBytes(file.size)} • Ready to crop as {card.name}</p>
                      <div className="dropzone-file-actions">
                        <span className="btn btn-outline btn-sm" onClick={(e) => { e.stopPropagation(); inputRef.current?.click() }}>Change file</span>
                        <span className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); reset() }}>Remove</span>
                      </div>
                    </>
                  )}
                </div>

                {availableTemplates.length > 0 && !needsPassword && (
                  <div style={{marginTop:12, padding:'12px 14px', border:'1px solid #e2e8f0', borderRadius:10, background:'#f8fafc'}}>
                    <label style={{display:'block', fontSize:12, fontWeight:700, color:'#334155', marginBottom:6}}>Template version (admin-calibrated)</label>
                    <select value={selectedTemplateId} onChange={(e)=>setSelectedTemplateId(e.target.value)} style={{width:'100%', padding:'10px 12px', border:'1px solid #cbd5e1', borderRadius:8, fontSize:14, background:'#fff'}}>
                      {availableTemplates.map(tpl => (
                        <option key={tpl.id} value={tpl.id}>{(tpl.name || tpl.version || tpl.id)}{tpl.issuer ? ` — ${tpl.issuer}` : ''}{tpl.status === 'active' ? ' (Active)' : ` (${tpl.status})`}</option>
                      ))}
                    </select>
                    <p style={{margin:'6px 0 0', fontSize:12, color:'#64748b', lineHeight:1.5}}>
                      {availableTemplates.length > 1 ? 'Multiple templates exist for this document type. Select the one that matches your PDF layout.' : 'Using the admin-calibrated template for this document type.'}
                    </p>
                  </div>
                )}

                {templatesLoaded && availableTemplates.length === 0 && !needsPassword && (cardTypeId === 'pan' || cardTypeId === 'voter') && (
                  <div className="error-box" style={{marginTop:12}} role="alert">
                    Document layout not verified. Please select another available template or request administrator review.
                  </div>
                )}

                {file && !needsPassword && (
                  <div className="workspace-actions">
                    <button className="btn btn-primary" onClick={() => handleProcess()} disabled={processing}>
                      {processing ? <><Spinner /> Processing…</> : 'Crop & Generate A4 Sheet'}
                    </button>
                    <button className="btn btn-ghost" onClick={reset} disabled={processing}>Clear</button>
                  </div>
                )}

                {processing && !needsPassword && (
                  <div className="progress-box" aria-live="polite">
                    <div className="progress-bar-track"><div className="progress-bar-fill" style={{width: `${Math.max(4, progress.percent || 0)}%`}} /></div>
                    <p className="progress-text">{progress.message || 'Processing…'} {progress.percent ? `(${progress.percent}%)` : ''}</p>
                  </div>
                )}

                {processing && !needsPassword && (
                  <RecognitionPanel
                    recognition={null}
                    processing={processing}
                    progressMessage={progress.message}
                    userSelectedCategory={cardTypeId}
                    onChooseCategory={(id) => { if (id) setCardTypeId(id) }}
                    compact
                  />
                )}

                {needsPassword && (
                  <form className="password-box" onSubmit={handlePasswordSubmit}>
                    <div className="password-box-head">
                      <div className="password-box-icon"><LockIcon /></div>
                      <div>
                        <h3>This PDF is password protected</h3>
                        <p>{card.passwordHint || 'Enter the PDF password to unlock and crop this document. The password is used only in your browser.'}</p>
                      </div>
                    </div>
                    <div className="password-field-row">
                      <div className="password-field-wrap">
                        <input type={showPassword ? 'text' : 'password'} className="text-input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter PDF password" autoFocus />
                        <button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button>
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={processing}>{processing ? <><Spinner /> Unlocking…</> : 'Unlock & Process'}</button>
                    </div>
                    {passwordError && <p className="form-error">{passwordError}</p>}
                  </form>
                )}

                {error && <div className="error-box">{error}</div>}
              </div>
            </div>
          ) : (
            <div className="result-card">
              <div className="result-head">
                <div>
                  <p className="workspace-step">Ready</p>
                  <h2 className="workspace-title">Your {card.name} A4 sheet is ready</h2>
                  <p className="workspace-sub">Front and back cropped to CR80 size. Print at 100% actual size for a perfect PVC fit.</p>
                </div>
                <div className="result-head-actions">
                  <button className="btn btn-outline btn-sm" onClick={reset}>Process another</button>
                </div>
              </div>
              {result.recognition && (
                <RecognitionPanel
                  recognition={result.recognition}
                  processing={false}
                  userSelectedCategory={cardTypeId}
                  onChooseCategory={(id) => { if (id) { setCardTypeId(id); reset(); } }}
                />
              )}
              {(debugMode || (result.cropValidation?.warnings?.length > 0) || (result.recognition && result.recognition.requiresManualSelection)) && result.sourceCanvas && (
                <ManualCropAdjuster
                  sourceCanvas={result.sourceCanvas}
                  sourceWidth={result.sourceWidth}
                  sourceHeight={result.sourceHeight}
                  frontRect={result.frontRect}
                  backRect={result.backRect}
                  cardType={cardTypeId}
                  templateUsed={result.templateUsed}
                  onResetAuto={() => { if (file) handleProcess(); }}
                  onApply={(adj) => {
                    setResult(prev => prev ? ({
                      ...prev,
                      frontCanvas: adj.frontCanvas,
                      backCanvas: adj.backCanvas,
                      sheetCanvas: adj.sheetCanvas,
                      frontRect: adj.frontRect,
                      backRect: adj.backRect,
                      method: adj.method,
                      cropValidation: { ...(prev.cropValidation || {}), warnings: [...(prev.cropValidation?.warnings || []), 'Manual adjustment applied by operator.'] },
                    }) : prev)
                  }}
                />
              )}
              <div className="result-layout">
                <div className="result-preview">
                  <div className="preview-frame">
                    <div className="preview-frame-head"><span>A4 Print Layout Preview</span><span className="pill">300 DPI</span></div>
                    <div className="preview-canvas-wrap">
                      <img src={result.sheetCanvas.toDataURL('image/png')} alt="A4 print layout preview" className="preview-img" />
                    </div>
                  </div>

                  {result.sourceCanvas && (
                    <details className="preview-frame" style={{marginTop:16}}>
                      <summary style={{padding:'12px 14px', cursor:'pointer', fontWeight:700, fontSize:13}}>Original page / extraction details</summary>
                      <div className="preview-canvas-wrap" style={{paddingTop:0}}>
                        <img src={result.sourceCanvas.toDataURL('image/png')} alt="Original uploaded page" className="preview-img" />
                      </div>
                      <div style={{padding:'10px 14px', fontSize:12, color:'#475569', lineHeight:1.8}}>
                        <div><strong>Document:</strong> {card.name}</div>
                        <div><strong>Template used:</strong> {result.templateUsed?.name || result.templateUsed?.id || result.templateUsed?.variantName || 'Auto-detect (no admin template)'}</div>
                        {result.templateUsed?.issuer && <div><strong>Issuer:</strong> {result.templateUsed.issuer}</div>}
                        {result.templateUsed?.version && <div><strong>Template version:</strong> {String(result.templateUsed.version)}</div>}
                        <div><strong>Processing method:</strong> {result.method || 'unknown'}</div>
                      </div>
                    </details>
                  )}
                  {debugMode && result.debugCanvas && (
                    <div className="preview-frame" style={{marginTop: 16}}>
                      <div className="preview-frame-head"><span>Debug: Original Page + Crop Mapping</span><span className="pill">DEV ONLY</span></div>
                      <div className="preview-canvas-wrap"><img src={result.debugCanvas.toDataURL('image/png')} alt="Debug overlay" className="preview-img" /></div>
                      <div style={{padding:'10px 12px', fontSize:12, color:'var(--ink-muted)', lineHeight:1.7}}>
                        {result.templateUsed && <div><strong>Template:</strong> {result.templateUsed.id} ({result.templateUsed.status})</div>}
                        {result.cropValidation?.front?.metrics && <div style={{fontFamily:'monospace'}}>Front safe: top={String(result.cropValidation.front.metrics.topSafe)} bottom={String(result.cropValidation.front.metrics.bottomSafe)} numberArea={String(result.cropValidation.front.metrics.numberAreaSafe)} coverage={(result.cropValidation.front.metrics.coverage*100).toFixed(1)}%</div>}
                        {result.cropValidation?.back?.metrics && <div style={{fontFamily:'monospace'}}>Back safe: top={String(result.cropValidation.back.metrics.topSafe)} bottom={String(result.cropValidation.back.metrics.bottomSafe)} qr/back={String(result.cropValidation.back.metrics.qrAreaSafe)} coverage={(result.cropValidation.back.metrics.coverage*100).toFixed(1)}%</div>}
                      </div>
                      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, padding:'0 12px 12px'}}>
                        <div><div style={{fontSize:12,fontWeight:700,marginBottom:6}}>Front crop (actual)</div>{result.frontCanvas && <img src={result.frontCanvas.toDataURL('image/png')} alt="Front crop debug" style={{width:'100%',border:'1px solid #cbd5e1',background:'#fff'}} />}</div>
                        <div><div style={{fontSize:12,fontWeight:700,marginBottom:6}}>Back crop (actual)</div>{result.backCanvas ? <img src={result.backCanvas.toDataURL('image/png')} alt="Back crop debug" style={{width:'100%',border:'1px solid #cbd5e1',background:'#fff'}} /> : <div style={{fontSize:12,color:'#64748b'}}>No back detected</div>}</div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="result-side">
                  <div className="result-panel">
                    <h3 className="result-panel-title">Print & Download</h3>
                    <div className="result-specs">
                      <div className="result-spec"><span>Card type</span><strong>{card.shortName}</strong></div>
                      <div className="result-spec"><span>Paper size</span><strong>A4 (210×297mm)</strong></div>
                      <div className="result-spec"><span>Card size</span><strong>85.6×54mm (CR80)</strong></div>
                      <div className="result-spec"><span>Quality</span><strong>300 DPI</strong></div>
                    </div>
                    <div className="file-name-field">
                      <label htmlFor="sc-filename">File name</label>
                      <input id="sc-filename" className="text-input" value={fileName} onChange={(e) => setFileName(e.target.value)} />
                    </div>
                    <div className="result-actions">
                      <button className="btn btn-primary" onClick={doPrint}>Print Now</button>
                      <button className="btn btn-outline" onClick={doDownloadPdf} disabled={exporting==='pdf'}>{exporting==='pdf' ? 'Preparing PDF…' : 'Download A4 PDF'}</button>
                      <button className="btn btn-outline" onClick={doDownloadSheet}>Download A4 (PNG)</button>
                      <button className="btn btn-outline" onClick={doDownloadZip} disabled={exporting==='zip'}>{exporting==='zip' ? 'Preparing ZIP…' : 'Download ZIP (Images)'}</button>
                    </div>
                  </div>
                  <div className="result-panel">
                    <h3 className="result-panel-title">Individual cards</h3>
                    <div className="individual-cards">
                      <div className="individual-card">
                        <div className="individual-card-preview">{result.frontCanvas && <img src={result.frontCanvas.toDataURL('image/png')} alt="Front" />}</div>
                        <div className="individual-card-foot"><span>Front</span><button className="link-btn" onClick={doDownloadFront}>Download</button></div>
                      </div>
                      <div className="individual-card">
                        <div className="individual-card-preview">{result.backCanvas ? <img src={result.backCanvas.toDataURL('image/png')} alt="Back" /> : <div className="individual-empty">Back side not detected</div>}</div>
                        <div className="individual-card-foot"><span>Back</span>{result.backCanvas && <button className="link-btn" onClick={doDownloadBack}>Download</button>}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="tool-info">
        <div className="container tool-info-layout">
          <div className="tool-info-main">
            <p className="section-label">Why NETCAFE Smart Cropper</p>
            <h2 className="section-title" style={{fontSize:'clamp(24px,3.2vw,34px)'}}>Browser Smart Cropper vs. desktop .exe software</h2>
            <p className="tool-info-text">Cyber cafes often rely on legacy Windows .exe cutters or fragile Photoshop actions that break when government portals update PDF layouts. NETCAFE handles cropping directly in your browser with zero installation.</p>

            <div className="compare-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>NETCAFE Smart Cropper</th>
                    <th>Desktop .exe / Photoshop</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Cost & access</td><td><strong>100% free, no login</strong></td><td>Paid / trial / risky binaries</td></tr>
                  <tr><td>Install & OS</td><td><strong>No install — Windows, Mac, Linux, mobile</strong></td><td>Windows install or Adobe CC required</td></tr>
                  <tr><td>Privacy</td><td><strong>Runs in your browser</strong></td><td>Unknown local/cloud handling</td></tr>
                  <tr><td>Cards supported</td><td><strong>14+ ID types + 5-in-1 batch + photo studio</strong></td><td>Breaks when layouts change</td></tr>
                  <tr><td>Output quality</td><td><strong>300 DPI, 1011×638 px CR80</strong></td><td>Manual alignment risk</td></tr>
                </tbody>
              </table>
            </div>

            <div className="smart-links-grid">
              <Link to="/aadhaar" className="smart-link-card"><span>Aadhaar PDF Crop</span><ArrowIcon /></Link>
              <Link to="/pan" className="smart-link-card"><span>e-PAN Cutter</span><ArrowIcon /></Link>
              <Link to="/ayushman" className="smart-link-card"><span>Ayushman Bharat Crop</span><ArrowIcon /></Link>
              <Link to="/multi-card" className="smart-link-card"><span>5-in-1 Batch Sheet</span><ArrowIcon /></Link>
              <Link to="/photocutter" className="smart-link-card"><span>Passport Photo Studio</span><ArrowIcon /></Link>
              <Link to="/voter" className="smart-link-card"><span>Voter ID Crop</span><ArrowIcon /></Link>
            </div>
          </div>

          <div className="tool-info-side">
            <div className="side-card">
              <h3 className="side-card-title">Supported card types</h3>
              <ul className="related-list">
                {CARD_TYPES.map(c => (
                  <li key={c.id}>
                    <Link to={`/${c.id === 'dl' ? 'driving-licence' : c.id === 'health10lakh' ? '10lakh' : c.id}`}>
                      <span>{c.name}</span><ArrowIcon />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1)
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`
}
function UploadIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2"/></svg> }
function Spinner() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{animation:'spin 0.8s linear infinite'}}><circle cx="12" cy="12" r="9" strokeOpacity="0.25"/><path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round"/></svg> }
function LockIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></svg> }
function ArrowIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg> }
