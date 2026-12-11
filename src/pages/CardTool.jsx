import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CARD_TYPE_MAP, CARD_TYPES } from '../lib/cardConfig'
import {
  processCardFile,
  composeA4Single,
  downloadCanvas,
  printCanvas,
  isPasswordError,
  isPasswordIncorrect,
  getProcessingErrorMessage,
  validateUploadFile,
  drawDebugOverlay,
  isDebugModeEnabled,
} from '../lib/pdfCrop'
import { downloadA4Pdf, downloadZip, buildSingleCardExportItems } from '../lib/exportUtils'
import { fetchActiveTemplates, fetchPublicTemplates } from '../lib/adminApi'
import NotFound from './NotFound'
import { RESERVED_APP_ROUTES } from '../lib/appRoutes'
import RecognitionPanel from '../components/RecognitionPanel'
import ManualCropAdjuster from '../components/ManualCropAdjuster'
import './ToolPage.css'

const ALIASES = {
  'driving-licence': 'dl',
  'driving-license': 'dl',
  '10lakh': 'health10lakh',
}

function resolveCardId(raw) {
  if (!raw) return null
  const lower = raw.toLowerCase()
  if (RESERVED_APP_ROUTES.has(lower)) return null
  if (CARD_TYPE_MAP[lower]) return lower
  if (ALIASES[lower]) return ALIASES[lower]
  return null
}

export default function CardTool({ lang }) {
  const params = useParams()
  // Route can be /:cardId or /:lang/:cardId
  const rawCardId = params.cardId || params.lang; // fallback
  const rawLang = params.cardId ? params.lang : null;

  // Determine actual lang and cardId
  let actualLang = null;
  let actualCardId = null;
  if (params.cardId && (params.lang === 'hi' || params.lang === 'pa')) {
    actualLang = params.lang;
    actualCardId = resolveCardId(params.cardId);
  } else if (params.cardId) {
    // Could be /:lang/:cardId where lang is actually cardId (no lang)
    actualCardId = resolveCardId(params.cardId);
    actualLang = null;
  } else if (params.lang) {
    // /:cardId matched as lang param
    actualCardId = resolveCardId(params.lang);
  }

  const card = actualCardId ? CARD_TYPE_MAP[actualCardId] : null;

  if (!card) {
    return <NotFound />;
  }

  return <CardToolInner key={`${actualCardId}-${actualLang || 'en'}`} card={card} lang={actualLang} />;
}

function CardToolInner({ card, lang }) {
  const [file, setFile] = useState(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState({ percent: 0, message: '' })
  const [error, setError] = useState('')
  const [result, setResult] = useState(null) // {frontCanvas, backCanvas, sheetCanvas}
  const [fileName, setFileName] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [debugMode] = useState(() => isDebugModeEnabled())
  const [availableTemplates, setAvailableTemplates] = useState([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [templatesLoaded, setTemplatesLoaded] = useState(false)
  const [exporting, setExporting] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    document.title = `${card.name} Crop & Print Online Free | NETCAFE`
  }, [card])

  const t = useMemo(() => getLabels(lang), [lang])

  const reset = () => {
    setFile(null)
    setPassword('')
    setShowPassword(false)
    setNeedsPassword(false)
    setPasswordError('')
    setProcessing(false)
    setProgress({ percent: 0, message: '' })
    setError('')
    setResult(null)
    setFileName('')
    if (inputRef.current) inputRef.current.value = ''
  }

  const onFile = async (f) => {
    if (!f) return
    setError('')
    setPasswordError('')
    setNeedsPassword(false)
    setResult(null)
    setProgress({ percent: 0, message: '' })
    // Validate early (signature/type/size) but keep file in state for retry.
    try {
      await validateUploadFile(f)
    } catch (err) {
      setFile(null)
      setFileName('')
      if (inputRef.current) inputRef.current.value = ''
      setError(getProcessingErrorMessage(err, t.genericError))
      return
    }
    setFile(f)
    setFileName(f.name.replace(/\.[^.]+$/, ''))
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) onFile(f)
  }

  // Load approved admin templates for this category (for selection when multiple variants exist)
  useEffect(() => {
    let cancelled = false
    setTemplatesLoaded(false)
    ;(async () => {
      try {
        const list = await fetchPublicTemplates(card.id)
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
  }, [card.id])

  const handleProcess = async (pwdOverride) => {
    if (!file) return
    setProcessing(true)
    setError('')
    setPasswordError('')
    setProgress({ percent: 2, message: 'Starting...' })
    try {
      const pwd = pwdOverride !== undefined ? pwdOverride : password
      // Prefer admin-configured template for this category.
      // If multiple approved variants exist, use the user-selected one (default: active).
      let adminTemplate = null
      let adminTemplateLookupFailed = false
      try {
        const publicTemplates = availableTemplates.length ? availableTemplates : await fetchPublicTemplates(card.id)
        if (publicTemplates && publicTemplates.length) {
          if (!availableTemplates.length) setAvailableTemplates(publicTemplates)
          adminTemplate = publicTemplates.find(t => t.id === selectedTemplateId)
            || publicTemplates.find(t => t.status === 'active')
            || publicTemplates.find(t => t.status === 'verified')
            || publicTemplates[0]
            || null
        } else {
          const activeTemplates = await fetchActiveTemplates()
          adminTemplate = (activeTemplates || []).find(t => t.category === card.id && t.status === 'active') || null
        }
      } catch { adminTemplateLookupFailed = true; /* no admin template service available */ }

      // Phase 7 safety: PAN/Voter must use an admin-calibrated template (no guessed/fallback crop).
      if (!adminTemplate && (card.id === 'pan' || card.id === 'voter')) {
        throw new Error('Document layout not verified. Please select another available template or request administrator review.')
      }

      const res = await processCardFile(file, {
        password: pwd,
        cardType: card.id,
        scale: 4,
        adminTemplate,
        onProgress: (p) => {
          if (p) setProgress({ percent: p.percent || 0, message: p.message || '' })
        },
      })
      res._adminTemplateUsed = !!adminTemplate && res.method === 'admin-template'
      res._adminTemplateMissing = !adminTemplate
      res._adminTemplateLookupFailed = adminTemplateLookupFailed
      setProgress({ percent: 92, message: 'Building A4 sheet...' })
      const sheet = composeA4Single(res.frontCanvas, res.backCanvas, { title: card.name })
      let debugCanvas = null
      let debugCropCanvas = null
      if (debugMode) {
        try {
          debugCanvas = drawDebugOverlay(res.sourceCanvas, {
            metadata: res.metadata,
            frontRect: res.frontRect,
            backRect: res.backRect,
            label: `NETCAFE debug • ${card.name} • ${res.method}`,
            extraLines: [
              `file: ${file.name} (${file.type || 'unknown'}, ${file.size} bytes)`,
              `front: ${res.frontRect ? `${res.frontRect.w}x${res.frontRect.h} @ (${res.frontRect.x},${res.frontRect.y})` : 'none'}`,
              `back: ${res.backRect ? `${res.backRect.w}x${res.backRect.h} @ (${res.backRect.x},${res.backRect.y})` : 'none'}`,
            ],
            cropValidation: res.cropValidation || null,
            templateUsed: res.templateUsed || null,
            recognition: res.recognition || null,
          })
        } catch (e) {
          console.warn('Debug overlay failed:', e)
        }
      }
      setResult({
        frontCanvas: res.frontCanvas,
        backCanvas: res.backCanvas,
        sheetCanvas: sheet,
        debugCanvas,
        sourceCanvas: res.sourceCanvas,
        sourceWidth: res.width,
        sourceHeight: res.height,
        frontRect: res.frontRect,
        backRect: res.backRect,
        recognition: res.recognition || null,
        cropValidation: res.cropValidation || null,
        templateUsed: res.templateUsed || null,
        method: res.method,
        meta: { method: res.method, mapping: res.mapping, metadata: res.metadata, workerUsed: res.workerUsed },
      })
      setNeedsPassword(false)
      setProgress({ percent: 100, message: 'Done' })
    } catch (err) {
      console.error('Card processing error:', err)
      if (isPasswordError(err)) {
        setNeedsPassword(true)
        if (isPasswordIncorrect(err)) {
          setPasswordError(t.wrongPassword)
        } else {
          // Password required - show prompt without "incorrect" message.
          setPasswordError('')
        }
      } else {
        setError(getProcessingErrorMessage(err, t.genericError))
      }
    } finally {
      setProcessing(false)
    }
  }

  const handlePasswordSubmit = (e) => {
    e.preventDefault()
    if (!password) {
      setPasswordError(t.passwordRequired)
      return
    }
    handleProcess(password)
  }

  const doDownloadSheet = () => {
    if (!result?.sheetCanvas) return
    const name = (fileName || card.id) + '-netcafe-a4.png'
    downloadCanvas(result.sheetCanvas, name, 'image/png')
  }
  const doDownloadFront = () => {
    if (!result?.frontCanvas) return
    downloadCanvas(result.frontCanvas, (fileName || card.id) + '-front.png', 'image/png')
  }
  const doDownloadBack = () => {
    if (!result?.backCanvas) return
    downloadCanvas(result.backCanvas, (fileName || card.id) + '-back.png', 'image/png')
  }
  const doPrint = () => {
    if (!result?.sheetCanvas) return
    printCanvas(result.sheetCanvas, `${card.name} - NETCAFE Print`)
  }
  const doDownloadPdf = async () => {
    if (!result?.sheetCanvas) return
    setExporting('pdf')
    try {
      await downloadA4Pdf(result.sheetCanvas, (fileName || card.id) + '-netcafe-a4', { title: `${card.name} - NETCAFE A4 Print Sheet` })
    } catch (e) {
      console.error('PDF export failed', e)
      alert(e?.message || 'PDF export failed.')
    } finally { setExporting('') }
  }
  const doDownloadZip = async () => {
    if (!result) return
    setExporting('zip')
    try {
      const items = buildSingleCardExportItems({ frontCanvas: result.frontCanvas, backCanvas: result.backCanvas, sheetCanvas: result.sheetCanvas, fileBase: fileName || card.id })
      await downloadZip(items, (fileName || card.id) + '-netcafe')
    } catch (e) {
      console.error('ZIP export failed', e)
      alert(e?.message || 'ZIP export failed.')
    } finally { setExporting('') }
  }

  const related = CARD_TYPES.filter(c => c.id !== card.id).slice(0, 6)

  return (
    <div className="tool-page">
      <section className="tool-hero">
        <div className="container tool-hero-inner">
          <div className="tool-breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <span>{card.name}</span>
          </div>
          <div className="tool-hero-badge-row">
            <span className="pill">{t.freeTool}</span>
            {lang === 'hi' && <span className="pill pill-muted">हिंदी</span>}
            {lang === 'pa' && <span className="pill pill-muted">ਪੰਜਾਬੀ</span>}
          </div>
          <h1 className="tool-title">{card.name} {t.titleSuffix}</h1>
          <p className="tool-lead">
            {t.leadPrefix} <strong>{card.name}</strong> {t.leadMid} <strong>85.6 × 54 mm</strong> {t.leadSuffix}
          </p>
          <div className="tool-hero-meta">
            <span className="tool-meta-chip"><DotIcon /> {card.sizeLabel}</span>
            <span className="tool-meta-chip"><DotIcon /> 300 DPI A4 Output</span>
            <span className="tool-meta-chip"><DotIcon /> {t.noLogin}</span>
          </div>
        </div>
      </section>

      <section className="tool-workspace">
        <div className="container">
          {!result ? (
            <div className="workspace-card">
              <div className="workspace-card-head">
                <div>
                  <p className="workspace-step">{t.step1}</p>
                  <h2 className="workspace-title">{t.uploadTitle}</h2>
                  <p className="workspace-sub">{t.uploadSub}</p>
                </div>
                <div className="workspace-head-aside">
                  <span className="pill pill-muted">CR80 85.6×54mm</span>
                </div>
              </div>

              <div className="workspace-body">
                <div
                  className={`dropzone ${dragOver ? 'dragover' : ''} ${file ? 'has-file' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => { if (!file) inputRef.current?.click() }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
                  role="button"
                  tabIndex={0}
                  aria-label="Upload file"
                >
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".pdf,image/*,.jpg,.jpeg,.png,.webp"
                    className="sr-only"
                    onChange={(e) => onFile(e.target.files?.[0])}
                  />
                  <div className="dropzone-icon">
                    <UploadIcon />
                  </div>
                  {!file ? (
                    <>
                      <p className="dropzone-title">{t.dropTitle}</p>
                      <p className="dropzone-sub">{t.dropSub}</p>
                      <span className="btn btn-primary btn-sm dropzone-btn">{t.selectFile}</span>
                    </>
                  ) : (
                    <>
                      <p className="dropzone-title">{file.name}</p>
                      <p className="dropzone-sub">{formatBytes(file.size)} • {t.readyToProcess}</p>
                      <div className="dropzone-file-actions">
                        <span className="btn btn-outline btn-sm" onClick={(e) => { e.stopPropagation(); inputRef.current?.click() }}>{t.changeFile}</span>
                        <span className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); reset() }}>{t.remove}</span>
                      </div>
                    </>
                  )}
                </div>

                {availableTemplates.length > 0 && !needsPassword && (
                  <div style={{marginTop:12, padding:'12px 14px', border:'1px solid #e2e8f0', borderRadius:10, background:'#f8fafc'}}>
                    <label style={{display:'block', fontSize:12, fontWeight:700, color:'#334155', marginBottom:6}}>
                      Template version (admin-calibrated)
                    </label>
                    <select
                      value={selectedTemplateId}
                      onChange={(e)=>setSelectedTemplateId(e.target.value)}
                      style={{width:'100%', padding:'10px 12px', border:'1px solid #cbd5e1', borderRadius:8, fontSize:14, background:'#fff'}}
                    >
                      {availableTemplates.map(tpl => (
                        <option key={tpl.id} value={tpl.id}>
                          {(tpl.name || tpl.version || tpl.id)}{tpl.issuer ? ` — ${tpl.issuer}` : ''}{tpl.status === 'active' ? ' (Active)' : ` (${tpl.status})`}
                        </option>
                      ))}
                    </select>
                    <p style={{margin:'6px 0 0', fontSize:12, color:'#64748b', lineHeight:1.5}}>
                      {availableTemplates.length > 1 ? 'Multiple templates exist for this document type. Select the one that matches your PDF layout.' : 'Using the admin-calibrated template for this document type.'}
                    </p>
                  </div>
                )}

                {templatesLoaded && availableTemplates.length === 0 && !needsPassword && (card.id === 'pan' || card.id === 'voter') && (
                  <div className="error-box" style={{marginTop:12}} role="alert">
                    Document layout not verified. Please select another available template or request administrator review.
                  </div>
                )}

                {file && !needsPassword && (
                  <div className="workspace-actions">
                    <button className="btn btn-primary" onClick={() => handleProcess()} disabled={processing}>
                      {processing ? <><Spinner /> {t.processing}</> : <>{t.processBtn}</>}
                    </button>
                    <button className="btn btn-ghost" onClick={reset} disabled={processing}>{t.clear}</button>
                  </div>
                )}

                {processing && !needsPassword && (
                  <div className="progress-box" aria-live="polite">
                    <div className="progress-bar-track"><div className="progress-bar-fill" style={{width: `${Math.max(4, progress.percent || 0)}%`}} /></div>
                    <p className="progress-text">{progress.message || t.processing} {progress.percent ? `(${progress.percent}%)` : ''}</p>
                  </div>
                )}

                {(processing || result?.recognition) && !needsPassword && (
                  <RecognitionPanel
                    recognition={result?.recognition || null}
                    processing={processing}
                    progressMessage={progress.message}
                    userSelectedCategory={card.id}
                  />
                )}

                {needsPassword && (
                  <form className="password-box" onSubmit={handlePasswordSubmit}>
                    <div className="password-box-head">
                      <div className="password-box-icon"><LockIcon /></div>
                      <div>
                        <h3>{t.passwordTitle}</h3>
                        <p>{card.passwordHint || t.passwordDefault}</p>
                      </div>
                    </div>
                    <div className="password-field-row">
                      <div className="password-field-wrap">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          className="text-input"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t.passwordPlaceholder}
                          autoFocus
                        />
                        <button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>
                          {showPassword ? t.hide : t.show}
                        </button>
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={processing}>
                        {processing ? <><Spinner /> {t.unlocking}</> : t.unlockBtn}
                      </button>
                    </div>
                    {passwordError && <p className="form-error">{passwordError}</p>}
                    <p className="password-note"><ShieldSmallIcon /> {t.passwordNote}</p>
                  </form>
                )}

                {error && <div className="error-box">{error}</div>}

                <div className="workspace-notes">
                  <div className="note-item"><CheckIcon /> <span>{t.note1}</span></div>
                  <div className="note-item"><CheckIcon /> <span>{t.note2}</span></div>
                  <div className="note-item"><CheckIcon /> <span>{t.note3}</span></div>
                </div>
              </div>
            </div>
          ) : (
            <div className="result-card">
              <div className="result-head">
                <div>
                  <p className="workspace-step">{t.ready}</p>
                  <h2 className="workspace-title">{t.resultTitle}</h2>
                  <p className="workspace-sub">{t.resultSub}</p>
                </div>
                <div className="result-head-actions">
                  <button className="btn btn-outline btn-sm" onClick={reset}>{t.processAnother}</button>
                </div>
              </div>

              {result._adminTemplateMissing && (
                <div className="admin-warn" style={{margin:'12px 0', padding:'12px 14px', borderRadius:10, background:'#fff7ed', border:'1px solid #fed7aa', color:'#9a3412', fontSize:13, lineHeight:1.6}}>
                  <strong>Document layout not recognized by an active admin template.</strong>{' '}
                  {result._adminTemplateUsed ? '' : 'No active admin-calibrated template is configured for this document type. The system used automatic detection as a best-effort fallback; please review the crop carefully or ask an administrator to calibrate a template in the Admin panel.'}
                </div>
              )}
              {result.recognition && (
                <RecognitionPanel
                  recognition={result.recognition}
                  processing={false}
                  userSelectedCategory={card.id}
                />
              )}
              {(debugMode || (result.cropValidation?.warnings?.length > 0) || (result.recognition && result.recognition.requiresManualSelection)) && result.sourceCanvas && (
                <ManualCropAdjuster
                  sourceCanvas={result.sourceCanvas}
                  sourceWidth={result.sourceWidth}
                  sourceHeight={result.sourceHeight}
                  frontRect={result.frontRect}
                  backRect={result.backRect}
                  cardType={card.id}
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
                    <div className="preview-frame-head">
                      <span>{t.a4Preview}</span>
                      <span className="pill">300 DPI</span>
                    </div>
                    <div className="preview-canvas-wrap">
                      <img src={result.sheetCanvas.toDataURL('image/png')} alt={`${card.name} A4 print layout preview`} className="preview-img" />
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
                        <div><strong>Category:</strong> {card.id}</div>
                        <div><strong>Template used:</strong> {result.templateUsed?.name || result.templateUsed?.id || result.templateUsed?.variantName || (result._adminTemplateUsed ? 'Admin template' : 'Auto-detect (no admin template)')}</div>
                        {result.templateUsed?.issuer && <div><strong>Issuer:</strong> {result.templateUsed.issuer}</div>}
                        {result.templateUsed?.version && <div><strong>Template version:</strong> {String(result.templateUsed.version)}</div>}
                        <div><strong>Processing method:</strong> {result.method || 'unknown'}</div>
                        <div><strong>Status:</strong> {result._adminTemplateUsed ? 'Processed with admin-calibrated template' : (result._adminTemplateMissing ? 'No active admin template matched (review carefully)' : 'Processed')}</div>
                        {result.meta?.sourceWidth && <div><strong>Source render:</strong> {result.meta.sourceWidth}×{result.meta.sourceHeight}px (page {result.meta.pageNumberUsed || 1}{result.meta.pageCount ? ` of ${result.meta.pageCount}` : ''})</div>}
                      </div>
                    </details>
                  )}
                  {debugMode && result.debugCanvas && (
                    <div className="preview-frame" style={{marginTop: 16}}>
                      <div className="preview-frame-head">
                        <span>Debug: Original Page + Crop Mapping</span>
                        <span className="pill">DEV ONLY</span>
                      </div>
                      <div className="preview-canvas-wrap">
                        <img src={result.debugCanvas.toDataURL('image/png')} alt="Debug overlay showing original page and crop rectangles" className="preview-img" />
                      </div>
                      <div style={{padding: '10px 12px', fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.7}}>
                        <strong>Debug (no personal data logged):</strong> shows full rendered source page, page/viewport/canvas sizes, crop boxes, and proposed crop rectangles. Use for coordinate/cropping diagnosis only.
                        {result.templateUsed && (
                          <div style={{marginTop: 6}}><strong>Template:</strong> {result.templateUsed.id} ({result.templateUsed.status})</div>
                        )}
                        {result.cropValidation && (
                          <div style={{marginTop: 6, fontFamily: 'monospace', whiteSpace: 'pre-wrap'}}>
                            {JSON.stringify({
                              front: result.cropValidation.front ? { ok: result.cropValidation.front.ok, issues: result.cropValidation.front.issues, metrics: result.cropValidation.front.metrics ? {
                                coverage: result.cropValidation.front.metrics.coverage,
                                topSafe: result.cropValidation.front.metrics.topSafe,
                                bottomSafe: result.cropValidation.front.metrics.bottomSafe,
                                leftSafe: result.cropValidation.front.metrics.leftSafe,
                                rightSafe: result.cropValidation.front.metrics.rightSafe,
                                numberAreaSafe: result.cropValidation.front.metrics.numberAreaSafe,
                              } : null } : null,
                              back: result.cropValidation.back ? { ok: result.cropValidation.back.ok, issues: result.cropValidation.back.issues, metrics: result.cropValidation.back.metrics ? {
                                coverage: result.cropValidation.back.metrics.coverage,
                                topSafe: result.cropValidation.back.metrics.topSafe,
                                bottomSafe: result.cropValidation.back.metrics.bottomSafe,
                                leftSafe: result.cropValidation.back.metrics.leftSafe,
                                rightSafe: result.cropValidation.back.metrics.rightSafe,
                                qrAreaSafe: result.cropValidation.back.metrics.qrAreaSafe,
                              } : null } : null,
                              warnings: result.cropValidation.warnings,
                            }, null, 2)}
                          </div>
                        )}
                        {result.meta?.mapping?.render ? (
                          <div style={{marginTop: 6, fontFamily: 'monospace', whiteSpace: 'pre-wrap'}}>
                            {JSON.stringify(result.meta.mapping.render, null, 2)}
                          </div>
                        ) : null}
                      </div>
                      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, padding:'0 12px 12px'}}>
                        <div>
                          <div style={{fontSize:12, fontWeight:700, marginBottom:6}}>Front crop (actual)</div>
                          {result.frontCanvas && <img src={result.frontCanvas.toDataURL('image/png')} alt="Front crop debug" style={{width:'100%', border:'1px solid #cbd5e1', background:'#fff'}} />}
                        </div>
                        <div>
                          <div style={{fontSize:12, fontWeight:700, marginBottom:6}}>Back crop (actual)</div>
                          {result.backCanvas ? <img src={result.backCanvas.toDataURL('image/png')} alt="Back crop debug" style={{width:'100%', border:'1px solid #cbd5e1', background:'#fff'}} /> : <div style={{fontSize:12,color:'#64748b'}}>No back detected</div>}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="result-side">
                  <div className="result-panel">
                    <h3 className="result-panel-title">{t.printDownload}</h3>
                    <div className="result-specs">
                      <div className="result-spec"><span>{t.paperSize}</span><strong>A4 (210×297mm)</strong></div>
                      <div className="result-spec"><span>{t.cardSize}</span><strong>85.6×54mm (CR80)</strong></div>
                      <div className="result-spec"><span>{t.quality}</span><strong>300 DPI</strong></div>
                      <div className="result-spec"><span>{t.mode}</span><strong>sRGB Color</strong></div>
                    </div>

                    <div className="file-name-field">
                      <label htmlFor="filename">{t.fileNameLabel}</label>
                      <input id="filename" className="text-input" value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder={card.id} />
                    </div>

                    <div className="result-actions">
                      <button className="btn btn-primary" onClick={doPrint}>{t.printNow}</button>
                      <button className="btn btn-outline" onClick={doDownloadPdf} disabled={exporting==='pdf'}>{exporting==='pdf' ? 'Preparing PDF…' : 'Download A4 PDF'}</button>
                      <button className="btn btn-outline" onClick={doDownloadSheet}>{t.downloadLayout}</button>
                      <button className="btn btn-outline" onClick={doDownloadZip} disabled={exporting==='zip'}>{exporting==='zip' ? 'Preparing ZIP…' : 'Download ZIP (Images)'}</button>
                    </div>

                    <p className="print-tip"><strong>{t.tipLabel}</strong> {t.tipText}</p>
                  </div>

                  <div className="result-panel">
                    <h3 className="result-panel-title">{t.individualCards}</h3>
                    <div className="individual-cards">
                      <div className="individual-card">
                        <div className="individual-card-preview">
                          {result.frontCanvas && <img src={result.frontCanvas.toDataURL('image/png')} alt="Front side" />}
                        </div>
                        <div className="individual-card-foot">
                          <span>{t.front}</span>
                          <button className="link-btn" onClick={doDownloadFront}>{t.download}</button>
                        </div>
                      </div>
                      <div className="individual-card">
                        <div className="individual-card-preview">
                          {result.backCanvas
                            ? <img src={result.backCanvas.toDataURL('image/png')} alt="Back side" />
                            : <div className="individual-empty">{t.noBack}</div>}
                        </div>
                        <div className="individual-card-foot">
                          <span>{t.back}</span>
                          {result.backCanvas && <button className="link-btn" onClick={doDownloadBack}>{t.download}</button>}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Info section */}
      <section className="tool-info">
        <div className="container tool-info-layout">
          <div className="tool-info-main">
            <p className="section-label">{t.aboutTool}</p>
            <h2 className="section-title" style={{fontSize: 'clamp(24px,3.2vw,34px)'}}>{t.aboutTitle(card.name)}</h2>
            <p className="tool-info-text">
              {t.aboutP1(card.name)}
            </p>
            <p className="tool-info-text">
              {t.aboutP2}
            </p>

            <div className="tool-info-grid">
              <div className="info-block">
                <h3>{t.info1Title}</h3>
                <p>{t.info1Text}</p>
              </div>
              <div className="info-block">
                <h3>{t.info2Title}</h3>
                <p>{t.info2Text}</p>
              </div>
              <div className="info-block">
                <h3>{t.info3Title}</h3>
                <p>{t.info3Text}</p>
              </div>
              <div className="info-block">
                <h3>{t.info4Title}</h3>
                <p>{t.info4Text}</p>
              </div>
            </div>
          </div>

          <div className="tool-info-side">
            <div className="side-card">
              <h3 className="side-card-title">{t.printSpecs}</h3>
              <div className="side-specs">
                <div className="side-spec"><span>{t.cardSize}</span><strong>85.6 × 54 mm</strong></div>
                <div className="side-spec"><span>Pixels</span><strong>1011 × 638 px</strong></div>
                <div className="side-spec"><span>DPI</span><strong>300</strong></div>
                <div className="side-spec"><span>Paper</span><strong>A4 (210×297mm)</strong></div>
              </div>
              <Link to="/guides/cr80-print-settings" className="side-card-link">{t.printGuideLink} <ArrowIcon /></Link>
            </div>

            <div className="side-card">
              <h3 className="side-card-title">{t.relatedTools}</h3>
              <ul className="related-list">
                {related.map(r => (
                  <li key={r.id}>
                    <Link to={`/${r.id === 'dl' ? 'driving-licence' : r.id === 'health10lakh' ? '10lakh' : r.id}`}>
                      <span>{r.name}</span>
                      <ArrowIcon />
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

function getLabels(lang) {
  const en = {
    freeTool: 'Free Online Tool',
    titleSuffix: 'Cutter & PDF Crop Tool (PVC & A4 Print Size)',
    leadPrefix: 'Free online',
    leadMid: 'PDF/image crop and print utility. Auto-crop to exact CR80 PVC card size',
    leadSuffix: 'on a 300 DPI A4 print sheet instantly — right in your browser.',
    noLogin: 'No login • Free',
    step1: 'Step 1',
    uploadTitle: 'Upload your document',
    uploadSub: 'Select a PDF or image file. Password-protected e-Aadhaar and e-PAN PDFs are supported.',
    dropTitle: 'Drag & drop your PDF or image here',
    dropSub: 'Supports PDF, JPG, PNG, WebP • Works best with official government PDFs',
    selectFile: 'Select File',
    readyToProcess: 'Ready to process',
    changeFile: 'Change file',
    remove: 'Remove',
    processBtn: 'Crop & Generate A4 Sheet',
    processing: 'Processing…',
    clear: 'Clear',
    passwordTitle: 'This PDF is password protected',
    passwordDefault: 'Enter the PDF password to unlock and crop this document. The password is used only in your browser.',
    passwordPlaceholder: 'Enter PDF password',
    show: 'Show',
    hide: 'Hide',
    unlockBtn: 'Unlock & Process',
    unlocking: 'Unlocking…',
    passwordRequired: 'Please enter the password.',
    wrongPassword: 'Incorrect password. Please check and try again.',
    passwordNote: 'Your password is used only in this browser session to unlock the file. It is never saved or sent to a server.',
    genericError: 'Something went wrong while processing this file. Please make sure the file is a valid PDF or image and try again.',
    note1: 'Runs in your browser — your file stays on your device',
    note2: '300 DPI CR80 output (85.6 × 54 mm) on A4 sheet',
    note3: 'Supports password-protected PDFs (e-Aadhaar / e-PAN)',
    ready: 'Ready',
    resultTitle: 'Your A4 print sheet is ready',
    resultSub: 'Front and back are cropped to CR80 size. Print at 100% actual size for a perfect PVC fit.',
    processAnother: 'Process another',
    a4Preview: 'A4 Print Layout Preview',
    printDownload: 'Print & Download',
    paperSize: 'Paper size',
    cardSize: 'Card size',
    quality: 'Quality',
    mode: 'Color mode',
    fileNameLabel: 'File name',
    printNow: 'Print Now',
    downloadLayout: 'Download A4 (PNG)',
    tipLabel: 'Print tip:',
    tipText: 'In the print dialog, set Scale to 100% (Actual Size), Paper to A4, and Margins to None. Turn on Background graphics.',
    individualCards: 'Individual cards',
    front: 'Front side',
    back: 'Back side',
    download: 'Download',
    noBack: 'Back side not detected',
    aboutTool: 'About this tool',
    aboutTitle: (name) => `About this ${name} crop and print tool`,
    aboutP1: (name) => `${name} cropping on NETCAFE converts your uploaded PDF or image into a clean, print-ready CR80 card layout. It automatically detects the front and back sides, crops them to the official 85.6 × 54 mm size, and places them on a 300 DPI A4 sheet so you can print or laminate with confidence.`,
    aboutP2: 'This tool is built for CSC operators, cyber cafes, and citizens who need a fast, reliable way to make PVC-ready ID cards without Photoshop or desktop software. Everything runs in your browser for speed and privacy.',
    info1Title: 'Exact CR80 output',
    info1Text: 'Cards are sized to 85.6 × 54 mm (1011 × 638 px at 300 DPI) to match standard PVC pouches and card trays.',
    info2Title: 'Front & back detection',
    info2Text: 'The cropper automatically finds the card panels and arranges them side-by-side on an A4 sheet with cutting guides.',
    info3Title: 'Password PDF support',
    info3Text: 'Unlock protected e-Aadhaar and e-PAN PDFs in the browser. Your password is never stored.',
    info4Title: 'Print-ready A4 sheet',
    info4Text: 'Download a high-quality PNG or print directly from the browser at 100% actual size for accurate results.',
    printSpecs: 'Print specifications',
    printGuideLink: 'Read CR80 print guide',
    relatedTools: 'Related tools',
  }

  const hi = {
    ...en,
    freeTool: 'मुफ़्त ऑनलाइन टूल',
    titleSuffix: 'कटर और PDF क्रॉप टूल (PVC और A4 प्रिंट साइज़)',
    leadPrefix: 'मुफ़्त ऑनलाइन',
    leadMid: 'PDF/इमेज क्रॉप और प्रिंट टूल। अपने कार्ड को सटीक CR80 PVC साइज़',
    leadSuffix: 'में 300 DPI A4 प्रिंट शीट पर तुरंत तैयार करें — सीधे अपने ब्राउज़र में।',
    noLogin: 'लॉगिन नहीं • मुफ़्त',
    step1: 'चरण 1',
    uploadTitle: 'अपना दस्तावेज़ अपलोड करें',
    uploadSub: 'PDF या इमेज फ़ाइल चुनें। पासवर्ड-प्रोटेक्टेड e-Aadhaar और e-PAN PDF भी सपोर्टेड हैं।',
    dropTitle: 'अपना PDF या इमेज यहाँ ड्रैग और ड्रॉप करें',
    dropSub: 'PDF, JPG, PNG, WebP सपोर्टेड • सरकारी PDF के साथ सबसे अच्छा काम करता है',
    selectFile: 'फ़ाइल चुनें',
    readyToProcess: 'प्रोसेस करने के लिए तैयार',
    changeFile: 'फ़ाइल बदलें',
    remove: 'हटाएँ',
    processBtn: 'क्रॉप करें और A4 शीट बनाएँ',
    processing: 'प्रोसेस हो रहा है…',
    clear: 'क्लियर',
    passwordTitle: 'यह PDF पासवर्ड से सुरक्षित है',
    passwordPlaceholder: 'PDF पासवर्ड दर्ज करें',
    show: 'दिखाएँ',
    hide: 'छिपाएँ',
    unlockBtn: 'अनलॉक करें और प्रोसेस करें',
    unlocking: 'अनलॉक हो रहा है…',
    passwordRequired: 'कृपया पासवर्ड दर्ज करें।',
    wrongPassword: 'गलत पासवर्ड। कृपया जाँचकर दोबारा कोशिश करें।',
    passwordNote: 'आपका पासवर्ड केवल इसी ब्राउज़र सेशन में फ़ाइल अनलॉक करने के लिए उपयोग होता है। इसे सेव नहीं किया जाता।',
    ready: 'तैयार',
    resultTitle: 'आपकी A4 प्रिंट शीट तैयार है',
    resultSub: 'फ्रंट और बैक CR80 साइज़ में क्रॉप हो गए हैं। सही PVC फिट के लिए 100% Actual Size पर प्रिंट करें।',
    processAnother: 'दूसरा प्रोसेस करें',
    a4Preview: 'A4 प्रिंट लेआउट प्रीव्यू',
    printDownload: 'प्रिंट और डाउनलोड',
    paperSize: 'पेपर साइज़',
    quality: 'क्वालिटी',
    mode: 'कलर मोड',
    fileNameLabel: 'फ़ाइल नाम',
    printNow: 'अभी प्रिंट करें',
    downloadLayout: 'A4 डाउनलोड करें (PNG)',
    tipLabel: 'प्रिंट टिप:',
    tipText: 'प्रिंट डायलॉग में Scale 100% (Actual Size), Paper A4 और Margins None रखें। Background graphics ऑन करें।',
    individualCards: 'अलग-अलग कार्ड',
    front: 'फ्रंट साइड',
    back: 'बैक साइड',
    download: 'डाउनलोड',
    noBack: 'बैक साइड नहीं मिली',
    aboutTool: 'इस टूल के बारे में',
    printSpecs: 'प्रिंट स्पेसिफिकेशन',
    printGuideLink: 'CR80 प्रिंट गाइड पढ़ें',
    relatedTools: 'संबंधित टूल्स',
  }

  const pa = {
    ...en,
    freeTool: 'ਮੁਫ਼ਤ ਔਨਲਾਈਨ ਟੂਲ',
    titleSuffix: 'ਕਟਰ ਅਤੇ PDF ਕ੍ਰੌਪ ਟੂਲ (PVC ਅਤੇ A4 ਪ੍ਰਿੰਟ ਸਾਈਜ਼)',
    leadPrefix: 'ਮੁਫ਼ਤ ਔਨਲਾਈਨ',
    leadMid: 'PDF/ਇਮੇਜ ਕ੍ਰੌਪ ਅਤੇ ਪ੍ਰਿੰਟ ਟੂਲ। ਆਪਣੇ ਕਾਰਡ ਨੂੰ ਸਹੀ CR80 PVC ਸਾਈਜ਼',
    leadSuffix: 'ਵਿੱਚ 300 DPI A4 ਪ੍ਰਿੰਟ ਸ਼ੀਟ ਤੇ ਤੁਰੰਤ ਤਿਆਰ ਕਰੋ — ਆਪਣੇ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ।',
    noLogin: 'ਲੌਗਇਨ ਨਹੀਂ • ਮੁਫ਼ਤ',
    step1: 'ਕਦਮ 1',
    uploadTitle: 'ਆਪਣਾ ਦਸਤਾਵੇਜ਼ ਅੱਪਲੋਡ ਕਰੋ',
    uploadSub: 'PDF ਜਾਂ ਇਮੇਜ ਫਾਈਲ ਚੁਣੋ। ਪਾਸਵਰਡ-ਪ੍ਰੋਟੈਕਟਡ e-Aadhaar ਅਤੇ e-PAN PDF ਵੀ ਸਪੋਰਟਡ ਹਨ।',
    dropTitle: 'ਆਪਣਾ PDF ਜਾਂ ਇਮੇਜ ਇੱਥੇ ਡ੍ਰੈਗ ਅਤੇ ਡ੍ਰੌਪ ਕਰੋ',
    dropSub: 'PDF, JPG, PNG, WebP ਸਪੋਰਟਡ • ਸਰਕਾਰੀ PDF ਨਾਲ ਸਭ ਤੋਂ ਵਧੀਆ ਕੰਮ ਕਰਦਾ ਹੈ',
    selectFile: 'ਫਾਈਲ ਚੁਣੋ',
    readyToProcess: 'ਪ੍ਰੋਸੈਸ ਕਰਨ ਲਈ ਤਿਆਰ',
    changeFile: 'ਫਾਈਲ ਬਦਲੋ',
    remove: 'ਹਟਾਓ',
    processBtn: 'ਕ੍ਰੌਪ ਕਰੋ ਅਤੇ A4 ਸ਼ੀਟ ਬਣਾਓ',
    processing: 'ਪ੍ਰੋਸੈਸ ਹੋ ਰਿਹਾ ਹੈ…',
    clear: 'ਕਲੀਅਰ',
    passwordTitle: 'ਇਹ PDF ਪਾਸਵਰਡ ਨਾਲ ਸੁਰੱਖਿਅਤ ਹੈ',
    passwordPlaceholder: 'PDF ਪਾਸਵਰਡ ਦਰਜ ਕਰੋ',
    show: 'ਵੇਖੋ',
    hide: 'ਛੁਪਾਓ',
    unlockBtn: 'ਅਨਲੌਕ ਕਰੋ ਅਤੇ ਪ੍ਰੋਸੈਸ ਕਰੋ',
    unlocking: 'ਅਨਲੌਕ ਹੋ ਰਿਹਾ ਹੈ…',
    passwordRequired: 'ਕਿਰਪਾ ਕਰਕੇ ਪਾਸਵਰਡ ਦਰਜ ਕਰੋ।',
    wrongPassword: 'ਗਲਤ ਪਾਸਵਰਡ। ਕਿਰਪਾ ਕਰਕੇ ਜਾਂਚ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
    ready: 'ਤਿਆਰ',
    resultTitle: 'ਤੁਹਾਡੀ A4 ਪ੍ਰਿੰਟ ਸ਼ੀਟ ਤਿਆਰ ਹੈ',
    resultSub: 'ਫ੍ਰੰਟ ਅਤੇ ਬੈਕ CR80 ਸਾਈਜ਼ ਵਿੱਚ ਕ੍ਰੌਪ ਹੋ ਗਏ ਹਨ। ਸਹੀ PVC ਫਿੱਟ ਲਈ 100% Actual Size ਤੇ ਪ੍ਰਿੰਟ ਕਰੋ।',
    processAnother: 'ਦੂਜਾ ਪ੍ਰੋਸੈਸ ਕਰੋ',
    a4Preview: 'A4 ਪ੍ਰਿੰਟ ਲੇਆਉਟ ਪ੍ਰੀਵਿਊ',
    printDownload: 'ਪ੍ਰਿੰਟ ਅਤੇ ਡਾਊਨਲੋਡ',
    paperSize: 'ਪੇਪਰ ਸਾਈਜ਼',
    quality: 'ਕੁਆਲਿਟੀ',
    mode: 'ਕਲਰ ਮੋਡ',
    fileNameLabel: 'ਫਾਈਲ ਨਾਮ',
    printNow: 'ਹੁਣੇ ਪ੍ਰਿੰਟ ਕਰੋ',
    downloadLayout: 'A4 ਡਾਊਨਲੋਡ ਕਰੋ (PNG)',
    individualCards: 'ਵੱਖਰੇ ਕਾਰਡ',
    front: 'ਫ੍ਰੰਟ ਸਾਈਡ',
    back: 'ਬੈਕ ਸਾਈਡ',
    download: 'ਡਾਊਨਲੋਡ',
    noBack: 'ਬੈਕ ਸਾਈਡ ਨਹੀਂ ਮਿਲੀ',
    aboutTool: 'ਇਸ ਟੂਲ ਬਾਰੇ',
    printSpecs: 'ਪ੍ਰਿੰਟ ਸਪੈਸੀਫਿਕੇਸ਼ਨ',
    printGuideLink: 'CR80 ਪ੍ਰਿੰਟ ਗਾਈਡ ਪੜ੍ਹੋ',
    relatedTools: 'ਸੰਬੰਧਿਤ ਟੂਲ',
  }

  if (lang === 'hi') return hi
  if (lang === 'pa') return pa
  return en
}

function DotIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{flexShrink:0}}><circle cx="12" cy="12" r="4" fill="currentColor"/></svg>
}
function UploadIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2"/></svg>
}
function Spinner() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{animation:'spin 0.8s linear infinite'}}><circle cx="12" cy="12" r="9" strokeOpacity="0.25"/><path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round"/></svg>
}
function LockIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></svg>
}
function ShieldSmallIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0}}><path d="M12 3 20 6v5c0 5.5-3.8 8.7-8 10-4.2-1.3-8-4.5-8-10V6l8-3Z"/></svg>
}
function CheckIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0}}><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
}
function ArrowIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
}
