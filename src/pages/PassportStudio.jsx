import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { downloadCanvas, printCanvas, loadImage, fileToDataUrl } from '../lib/pdfCrop'
import './ToolPage.css'
import './PassportStudio.css'

const LAYOUTS = {
  '42': { id: '42', label: '42 Photos', sub: 'Maximum Layout', gridCols: 6, gridRows: 7, photoW: 360, photoH: 450, label2: '6 × 7', mm: '30.5 × 38.1 mm (1.2" × 1.5")', desc: 'Maximum copies per sheet' },
  '30': { id: '30', label: '30 Photos', sub: 'Standard Layout', gridCols: 5, gridRows: 6, photoW: 413, photoH: 531, label2: '5 × 6', mm: '35 × 45 mm', desc: 'Standard passport size' },
}

const A4_W = 2480
const A4_H = 3508

function uid() { return Math.random().toString(36).slice(2, 9) }

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)) }

export default function PassportStudio() {
  const [step, setStep] = useState('mode') // mode, layout, edit, result
  const [mode, setMode] = useState(null) // 'single' | 'multi'
  const [layoutId, setLayoutId] = useState('42')
  const layout = LAYOUTS[layoutId]

  // single mode
  const [single, setSingle] = useState({ src: null, img: null, crop: null, croppedCanvas: null, name: 'photo' })
  const [copies, setCopies] = useState(42)

  // multi mode
  const [people, setPeople] = useState([])

  // crop modal
  const [cropTarget, setCropTarget] = useState(null) // { type: 'single' } | { type: 'person', id }

  const [sheetCanvas, setSheetCanvas] = useState(null)
  const [fileName, setFileName] = useState('passport-photos-netcafe')
  const [error, setError] = useState('')

  useEffect(() => { document.title = 'Passport Photo Crop & A4/4×6 Sheet Online Free | NETCAFE' }, [])

  const totalSlots = layout.gridCols * layout.gridRows

  useEffect(() => {
    // keep copies in range when layout changes
    setCopies(c => clamp(c, 1, LAYOUTS[layoutId].gridCols * LAYOUTS[layoutId].gridRows))
  }, [layoutId])

  const resetAll = () => {
    setStep('mode')
    setMode(null)
    setLayoutId('42')
    setSingle({ src: null, img: null, crop: null, croppedCanvas: null, name: 'photo' })
    setCopies(42)
    setPeople([])
    setCropTarget(null)
    setSheetCanvas(null)
    setError('')
  }

  const startWithMode = (m) => {
    setMode(m)
    setStep('layout')
    if (m === 'multi' && people.length === 0) {
      setPeople([{ id: uid(), name: 'Person 1', src: null, img: null, crop: null, croppedCanvas: null, copies: 1 }])
    }
  }

  const pickLayout = (id) => {
    setLayoutId(id)
    setStep('edit')
    const slots = LAYOUTS[id].gridCols * LAYOUTS[id].gridRows
    setCopies(slots)
    if (mode === 'multi') {
      setPeople(prev => prev.map((p, i) => ({ ...p, copies: p.copies || 1 })))
    }
  }

  const handleSingleUpload = async (file) => {
    if (!file) return
    try {
      const src = await fileToDataUrl(file)
      const img = await loadImage(src)
      const crop = defaultCrop(img.naturalWidth, img.naturalHeight, layout.photoW / layout.photoH)
      const croppedCanvas = renderCrop(img, crop, layout.photoW, layout.photoH)
      setSingle({ src, img, crop, croppedCanvas, name: file.name.replace(/\.[^.]+$/, '') || 'photo' })
      setError('')
    } catch (e) {
      console.error(e)
      setError('Could not load this image. Please try another file.')
    }
  }

  const handlePersonUpload = async (personId, file) => {
    if (!file) return
    try {
      const src = await fileToDataUrl(file)
      const img = await loadImage(src)
      const crop = defaultCrop(img.naturalWidth, img.naturalHeight, layout.photoW / layout.photoH)
      const croppedCanvas = renderCrop(img, crop, layout.photoW, layout.photoH)
      setPeople(prev => prev.map(p => p.id === personId ? { ...p, src, img, crop, croppedCanvas, name: p.name || file.name.replace(/\.[^.]+$/, '') } : p))
    } catch (e) {
      console.error(e)
      setError('Could not load this image. Please try another file.')
    }
  }

  const addPerson = () => {
    if (people.length >= 6) return
    setPeople(prev => [...prev, { id: uid(), name: `Person ${prev.length + 1}`, src: null, img: null, crop: null, croppedCanvas: null, copies: 1 }])
  }

  const removePerson = (id) => {
    setPeople(prev => prev.length <= 1 ? prev : prev.filter(p => p.id !== id))
  }

  const updatePerson = (id, patch) => {
    setPeople(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p))
  }

  const totalUsed = useMemo(() => {
    if (mode === 'single') return clamp(copies, 0, totalSlots)
    return people.reduce((s, p) => s + (Number(p.copies) || 0), 0)
  }, [mode, copies, people, totalSlots])

  const remaining = Math.max(0, totalSlots - totalUsed)

  const fillSheet = () => {
    if (mode === 'single') { setCopies(totalSlots); return }
    if (people.length === 0) return
    const base = Math.floor(totalSlots / people.length)
    let extra = totalSlots % people.length
    setPeople(prev => prev.map(p => {
      const add = extra > 0 ? 1 : 0
      extra -= add
      return { ...p, copies: base + add }
    }))
  }

  const applyCrop = (newCrop) => {
    if (!cropTarget) return
    if (cropTarget.type === 'single' && single.img) {
      const croppedCanvas = renderCrop(single.img, newCrop, layout.photoW, layout.photoH)
      setSingle(s => ({ ...s, crop: newCrop, croppedCanvas }))
    } else if (cropTarget.type === 'person') {
      const person = people.find(p => p.id === cropTarget.id)
      if (person && person.img) {
        const croppedCanvas = renderCrop(person.img, newCrop, layout.photoW, layout.photoH)
        setPeople(prev => prev.map(p => p.id === cropTarget.id ? { ...p, crop: newCrop, croppedCanvas } : p))
      }
    }
    setCropTarget(null)
  }

  const generateSheet = () => {
    setError('')
    // collect photos
    const photos = []
    if (mode === 'single') {
      if (!single.croppedCanvas) { setError('Please upload and crop a photo first.'); return }
      const n = clamp(Number(copies) || 0, 1, totalSlots)
      for (let i = 0; i < n; i++) photos.push(single.croppedCanvas)
    } else {
      const valid = people.filter(p => p.croppedCanvas)
      if (valid.length === 0) { setError('Please upload at least one photo.'); return }
      for (const p of people) {
        if (!p.croppedCanvas) continue
        const n = clamp(Number(p.copies) || 0, 0, totalSlots)
        for (let i = 0; i < n; i++) photos.push(p.croppedCanvas)
        if (photos.length >= totalSlots) break
      }
      if (photos.length === 0) { setError('Please set at least 1 copy for an uploaded photo.'); return }
    }

    const sheet = composePassportSheet(photos.slice(0, totalSlots), layout)
    setSheetCanvas(sheet)
    setStep('result')
  }

  const downloadSheet = () => {
    if (!sheetCanvas) return
    downloadCanvas(sheetCanvas, (fileName || 'passport-photos') + '.jpg', 'image/jpeg', 0.95)
  }
  const downloadSingle = () => {
    const canvas = mode === 'single' ? single.croppedCanvas : people.find(p => p.croppedCanvas)?.croppedCanvas
    if (!canvas) return
    downloadCanvas(canvas, (fileName || 'passport-photo') + '-single.jpg', 'image/jpeg', 0.95)
  }
  const doPrint = () => { if (sheetCanvas) printCanvas(sheetCanvas, 'Passport Photos - NETCAFE') }

  const cropModalData = (() => {
    if (!cropTarget) return null
    if (cropTarget.type === 'single' && single.img) return { img: single.img, crop: single.crop, aspect: layout.photoW / layout.photoH }
    if (cropTarget.type === 'person') {
      const p = people.find(x => x.id === cropTarget.id)
      if (p && p.img) return { img: p.img, crop: p.crop, aspect: layout.photoW / layout.photoH }
    }
    return null
  })()

  return (
    <div className="tool-page">
      <section className="tool-hero">
        <div className="container tool-hero-inner">
          <div className="tool-breadcrumb">
            <Link to="/">Home</Link><span>/</span><span>Passport Photo Studio</span>
          </div>
          <div className="tool-hero-badge-row">
            <span className="pill">Photo Studio</span>
            <span className="pill pill-muted">35×45mm • A4</span>
          </div>
          <h1 className="tool-title">Passport Size Photo Crop & Print Studio (35×45mm A4)</h1>
          <p className="tool-lead">
            Create 35mm × 45mm passport photos and generate A4 print layouts with <strong>30 or 42 copies</strong>. Single or multi-person, with crop, copy counters, and print-ready 300 DPI output.
          </p>
        </div>
      </section>

      <section className="tool-workspace">
        <div className="container">
          {step !== 'result' && (
            <div className="workspace-card">
              <div className="workspace-card-head">
                <div>
                  <p className="workspace-step">
                    {step === 'mode' ? 'Step 1' : step === 'layout' ? 'Step 2' : 'Step 3'}
                  </p>
                  <h2 className="workspace-title">
                    {step === 'mode' ? 'Choose mode' : step === 'layout' ? 'Choose layout' : (mode === 'single' ? 'Upload & crop photo' : 'Add people & photos')}
                  </h2>
                  <p className="workspace-sub">
                    {step === 'mode' && 'Create passport photos for one person or build a shared sheet for multiple people.'}
                    {step === 'layout' && 'Pick the A4 grid layout. 42 gives maximum copies, 30 gives standard 35×45mm size.'}
                    {step === 'edit' && (mode === 'single' ? 'Upload a photo, adjust the crop, set copies, then generate your A4 sheet.' : 'Add up to 6 people, upload each photo, set copies, and generate a shared A4 sheet.')}
                  </p>
                </div>
                {step !== 'mode' && (
                  <button className="btn btn-ghost btn-sm" onClick={() => {
                    if (step === 'edit') setStep('layout')
                    else if (step === 'layout') setStep('mode')
                  }}>Back</button>
                )}
              </div>

              <div className="workspace-body">
                {/* MODE */}
                {step === 'mode' && (
                  <div className="mode-grid">
                    <button className="mode-card" onClick={() => startWithMode('single')}>
                      <div className="mode-icon"><UserIcon /></div>
                      <h3>Single Person</h3>
                      <p>Create passport photos for one person</p>
                      <span className="mode-tag">Individual</span>
                    </button>
                    <button className="mode-card" onClick={() => startWithMode('multi')}>
                      <div className="mode-icon"><UsersIcon /></div>
                      <h3>Multiple Persons</h3>
                      <p>Shared A4 sheet for up to 6 people</p>
                      <span className="mode-tag">Family / Group</span>
                    </button>
                  </div>
                )}

                {/* LAYOUT */}
                {step === 'layout' && (
                  <div className="layout-grid">
                    {Object.values(LAYOUTS).map(l => (
                      <button key={l.id} className={`layout-card ${layoutId === l.id ? 'selected' : ''}`} onClick={() => pickLayout(l.id)}>
                        <div className="layout-card-top">
                          <span className="layout-card-badge">{l.sub}</span>
                          {l.id === '42' && <span className="layout-card-popular">Most popular</span>}
                        </div>
                        <h3 className="layout-card-title">{l.label}</h3>
                        <div className="layout-card-visual" aria-hidden="true">
                          <LayoutMini gridCols={l.gridCols} gridRows={l.gridRows} />
                        </div>
                        <div className="layout-card-specs">
                          <div><span>Grid</span><strong>{l.label2}</strong></div>
                          <div><span>Photo size</span><strong>{l.mm}</strong></div>
                          <div><span>Best for</span><strong>{l.desc}</strong></div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* EDIT - SINGLE */}
                {step === 'edit' && mode === 'single' && (
                  <div className="edit-single">
                    <div className="edit-single-left">
                      <div className="photo-upload-box">
                        {!single.src ? (
                          <label className="photo-upload-empty">
                            <input type="file" accept="image/*" className="sr-only" onChange={(e) => handleSingleUpload(e.target.files?.[0])} />
                            <div className="dropzone-icon"><UploadIcon /></div>
                            <p className="dropzone-title">Upload photo</p>
                            <p className="dropzone-sub">Select a JPG or PNG image</p>
                            <span className="btn btn-primary btn-sm" style={{marginTop: 10}}>Select Image</span>
                          </label>
                        ) : (
                          <div className="photo-preview-box">
                            <div className="photo-preview-frame">
                              {single.croppedCanvas && <img src={single.croppedCanvas.toDataURL('image/jpeg', 0.92)} alt="Cropped passport" />}
                            </div>
                            <div className="photo-preview-actions">
                              <button className="btn btn-outline btn-sm" onClick={() => setCropTarget({ type: 'single' })}>Crop / Adjust</button>
                              <label className="btn btn-ghost btn-sm" style={{cursor:'pointer'}}>
                                Replace
                                <input type="file" accept="image/*" className="sr-only" onChange={(e) => handleSingleUpload(e.target.files?.[0])} />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="edit-single-right">
                      <div className="copies-card">
                        <h3>Number of copies</h3>
                        <p className="copies-sub">How many photos to place on the A4 sheet.</p>
                        <div className="copies-control">
                          <button className="copies-btn" onClick={() => setCopies(c => clamp(c - 1, 1, totalSlots))} aria-label="Decrease">−</button>
                          <input className="copies-input" type="number" min="1" max={totalSlots} value={copies} onChange={(e) => setCopies(clamp(parseInt(e.target.value || '1', 10), 1, totalSlots))} />
                          <button className="copies-btn" onClick={() => setCopies(c => clamp(c + 1, 1, totalSlots))} aria-label="Increase">+</button>
                        </div>
                        <div className="copies-quick">
                          <button className={`copies-quick-btn ${copies === totalSlots ? 'active' : ''}`} onClick={() => setCopies(totalSlots)}>Full Sheet ({totalSlots})</button>
                          <button className={`copies-quick-btn ${copies === 12 ? 'active' : ''}`} onClick={() => setCopies(Math.min(12, totalSlots))}>12</button>
                          <button className={`copies-quick-btn ${copies === 6 ? 'active' : ''}`} onClick={() => setCopies(Math.min(6, totalSlots))}>6</button>
                          <button className={`copies-quick-btn ${copies === 1 ? 'active' : ''}`} onClick={() => setCopies(1)}>1</button>
                        </div>
                        <div className="copies-meter">
                          <div className="copies-meter-bar"><span style={{width: `${(clamp(copies,0,totalSlots)/totalSlots)*100}%`}}></span></div>
                          <p className="copies-meter-text"><strong>{clamp(copies,0,totalSlots)}</strong> / {totalSlots} copies • {Math.max(0, totalSlots - clamp(copies,0,totalSlots))} slots remaining</p>
                        </div>
                      </div>
                      {error && <div className="error-box" style={{marginTop: 16}}>{error}</div>}
                      <div className="workspace-actions">
                        <button className="btn btn-primary" onClick={generateSheet}>Create A4 Layout</button>
                        <button className="btn btn-ghost" onClick={() => setStep('layout')}>Back to Layout</button>
                      </div>
                    </div>
                  </div>
                )}

                {/* EDIT - MULTI */}
                {step === 'edit' && mode === 'multi' && (
                  <div className="edit-multi">
                    <div className="edit-multi-topbar">
                      <div>
                        <p className="multi-sheet-label">A4 Sheet: <strong>{totalSlots} Photos</strong> ({layout.label2} grid)</p>
                        <p className="multi-sheet-sub">Live counter: track photo copies & available slots on sheet</p>
                      </div>
                      <div className="multi-sheet-counter">
                        <span className={`multi-count ${remaining < 0 ? 'over' : ''}`}>{totalUsed} / {totalSlots} copies</span>
                        <span className="multi-remaining">{remaining < 0 ? `${Math.abs(remaining)} over limit` : `${remaining} slots remaining`}</span>
                      </div>
                    </div>

                    <div className="people-list">
                      {people.map((p, idx) => (
                        <div className="person-card" key={p.id}>
                          <div className="person-card-head">
                            <span className="person-num">Person {idx + 1}</span>
                            <button className="link-btn danger" onClick={() => removePerson(p.id)} disabled={people.length <= 1}>Remove</button>
                          </div>
                          <div className="person-card-body">
                            <div className="person-photo">
                              {!p.src ? (
                                <label className="person-photo-empty">
                                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => handlePersonUpload(p.id, e.target.files?.[0])} />
                                  <UploadIcon />
                                  <span>Upload photo</span>
                                </label>
                              ) : (
                                <div className="person-photo-preview">
                                  {p.croppedCanvas && <img src={p.croppedCanvas.toDataURL('image/jpeg', 0.9)} alt={p.name} />}
                                  <button className="person-crop-btn" onClick={() => setCropTarget({ type: 'person', id: p.id })}>Crop</button>
                                </div>
                              )}
                            </div>
                            <div className="person-fields">
                              <label className="mini-label">Name (optional)</label>
                              <input className="text-input text-input-sm" value={p.name} onChange={(e) => updatePerson(p.id, { name: e.target.value })} placeholder={`Person ${idx + 1}`} />
                              <label className="mini-label" style={{marginTop: 10}}>Copies</label>
                              <div className="copies-control small">
                                <button className="copies-btn" onClick={() => updatePerson(p.id, { copies: clamp((Number(p.copies)||0) - 1, 0, totalSlots) })}>−</button>
                                <input className="copies-input" type="number" min="0" max={totalSlots} value={p.copies} onChange={(e) => updatePerson(p.id, { copies: clamp(parseInt(e.target.value || '0', 10), 0, totalSlots) })} />
                                <button className="copies-btn" onClick={() => updatePerson(p.id, { copies: clamp((Number(p.copies)||0) + 1, 0, totalSlots) })}>+</button>
                              </div>
                              {p.src && (
                                <label className="link-btn" style={{marginTop: 10, display: 'inline-block', cursor: 'pointer'}}>
                                  Replace photo
                                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => handlePersonUpload(p.id, e.target.files?.[0])} />
                                </label>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="multi-actions-row">
                      <button className="btn btn-outline btn-sm" onClick={addPerson} disabled={people.length >= 6}>+ Add Person</button>
                      <button className="btn btn-ghost btn-sm" onClick={fillSheet}>Fill Sheet (Auto-Distribute)</button>
                    </div>

                    {error && <div className="error-box" style={{marginTop: 16}}>{error}</div>}
                    {remaining < 0 && <div className="error-box" style={{marginTop: 16}}>You have assigned more copies than available slots. Please reduce copies.</div>}

                    <div className="workspace-actions">
                      <button className="btn btn-primary" onClick={generateSheet} disabled={remaining < 0}>Create A4 Layout</button>
                      <button className="btn btn-ghost" onClick={() => setStep('layout')}>Back to Layout</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RESULT */}
          {step === 'result' && sheetCanvas && (
            <div className="result-card">
              <div className="result-head">
                <div>
                  <p className="workspace-step">Ready</p>
                  <h2 className="workspace-title">Your passport photos are ready</h2>
                  <p className="workspace-sub">300 DPI A4 layout generated with cutting borders. Print directly or download the file.</p>
                </div>
                <div className="result-head-actions">
                  <button className="btn btn-outline btn-sm" onClick={() => setStep('edit')}>Edit</button>
                  <button className="btn btn-ghost btn-sm" onClick={resetAll}>Create New</button>
                </div>
              </div>
              <div className="result-layout">
                <div className="result-preview">
                  <div className="preview-frame">
                    <div className="preview-frame-head">
                      <span>A4 Sheet Print Preview</span>
                      <span className="pill">{layout.label} • {layout.label2}</span>
                    </div>
                    <div className="preview-canvas-wrap">
                      <img src={sheetCanvas.toDataURL('image/jpeg', 0.92)} alt="Passport photo A4 sheet preview" className="preview-img" />
                    </div>
                  </div>
                </div>
                <div className="result-side">
                  <div className="result-panel">
                    <h3 className="result-panel-title">Print & Download</h3>
                    <div className="result-specs">
                      <div className="result-spec"><span>Layout</span><strong>{layout.label} ({layout.label2})</strong></div>
                      <div className="result-spec"><span>Photo size</span><strong>{layout.mm}</strong></div>
                      <div className="result-spec"><span>Paper</span><strong>A4 (210×297mm)</strong></div>
                      <div className="result-spec"><span>Resolution</span><strong>300 DPI (2480×3508 px)</strong></div>
                    </div>
                    <div className="file-name-field">
                      <label htmlFor="ps-name">File name</label>
                      <input id="ps-name" className="text-input" value={fileName} onChange={(e) => setFileName(e.target.value)} />
                    </div>
                    <div className="result-actions">
                      <button className="btn btn-primary" onClick={doPrint}>Print Sheet Now</button>
                      <button className="btn btn-outline" onClick={downloadSheet}>Download A4 (JPG)</button>
                      <button className="btn btn-ghost" onClick={downloadSingle}>Download Single Photo (JPG)</button>
                    </div>
                    <p className="print-tip"><strong>Print tip:</strong> In print dialog, set Paper to A4 and Scale to 100% (Actual Size). For best results use 180+ GSM glossy photo paper.</p>
                  </div>

                  <div className="result-panel">
                    <h3 className="result-panel-title">Studio tips</h3>
                    <ul className="tips-list">
                      <li>Use a plain, light background and even lighting.</li>
                      <li>Keep face centered with eyes in the upper third.</li>
                      <li>For online forms, use the "Download Single Photo" option.</li>
                      <li>For PVC card jobs, pair with <Link to="/multi-card">5-in-1 Card Tool</Link>.</li>
                    </ul>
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
            <p className="section-label">Passport photo studio</p>
            <h2 className="section-title" style={{fontSize:'clamp(24px,3.2vw,34px)'}}>Make print-ready passport photo sheets in minutes</h2>
            <p className="tool-info-text">
              NETCAFE Passport Photo Studio helps cyber cafes, photo studios, CSCs, and students create clean 35×45mm passport photos on A4 sheets. Upload a photo, crop it to the right proportion, choose 30 or 42 copies, and print at 100% actual size.
            </p>
            <div className="tool-info-grid">
              <div className="info-block">
                <h3>35×45mm standard size</h3>
                <p>The standard Indian passport photo size (3.5 × 4.5 cm) used for passports, PAN forms, exams, and many applications.</p>
              </div>
              <div className="info-block">
                <h3>30 or 42 photos on A4</h3>
                <p>Choose the standard 30-photo layout or the maximum 42-photo layout to save paper for bulk prints.</p>
              </div>
              <div className="info-block">
                <h3>Single or multi-person</h3>
                <p>Fill a sheet with one person or mix multiple people on the same A4 page with copy counters per person.</p>
              </div>
              <div className="info-block">
                <h3>Private in-browser cropping</h3>
                <p>Photos are processed locally in your browser. No uploads to a NETCAFE database.</p>
              </div>
            </div>
          </div>
          <div className="tool-info-side">
            <div className="side-card">
              <h3 className="side-card-title">Photo sheet specs</h3>
              <div className="side-specs">
                <div className="side-spec"><span>Standard photo</span><strong>35 × 45 mm</strong></div>
                <div className="side-spec"><span>30-photo grid</span><strong>5 × 6 (413×531 px)</strong></div>
                <div className="side-spec"><span>42-photo grid</span><strong>6 × 7 (360×450 px)</strong></div>
                <div className="side-spec"><span>A4 canvas</span><strong>2480 × 3508 px</strong></div>
                <div className="side-spec"><span>Resolution</span><strong>300 DPI</strong></div>
              </div>
            </div>
            <div className="side-card">
              <h3 className="side-card-title">Related tools</h3>
              <ul className="related-list">
                <li><Link to="/multi-card"><span>5-in-1 ID Card Print</span><ArrowIcon /></Link></li>
                <li><Link to="/aadhaar"><span>Aadhaar Card Crop</span><ArrowIcon /></Link></li>
                <li><Link to="/pan"><span>PAN Card Crop</span><ArrowIcon /></Link></li>
                <li><Link to="/smart-cropper-online"><span>Smart Cropper Online</span><ArrowIcon /></Link></li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {cropModalData && (
        <CropModal
          img={cropModalData.img}
          crop={cropModalData.crop}
          aspect={cropModalData.aspect}
          onClose={() => setCropTarget(null)}
          onApply={applyCrop}
        />
      )}
    </div>
  )
}

function defaultCrop(imgW, imgH, aspect) {
  // aspect = width/height of desired output
  let w = imgW * 0.8
  let h = w / aspect
  if (h > imgH * 0.92) {
    h = imgH * 0.92
    w = h * aspect
  }
  const x = (imgW - w) / 2
  const y = (imgH - h) / 2
  return { x, y, w, h }
}

function renderCrop(img, crop, outW, outH) {
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, outW, outH)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, outW, outH)
  return canvas
}

function composePassportSheet(photos, layout) {
  const sheet = document.createElement('canvas')
  sheet.width = A4_W
  sheet.height = A4_H
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, A4_W, A4_H)

  const { gridCols, gridRows, photoW, photoH } = layout
  const totalW = gridCols * photoW
  const totalH = gridRows * photoH
  // Center the grid on A4
  const startX = Math.round((A4_W - totalW) / 2)
  const startY = Math.round((A4_H - totalH) / 2)

  // Draw photos
  for (let i = 0; i < photos.length; i++) {
    const row = Math.floor(i / gridCols)
    const col = i % gridCols
    if (row >= gridRows) break
    const x = startX + col * photoW
    const y = startY + row * photoH
    ctx.drawImage(photos[i], x, y, photoW, photoH)
  }

  // Draw cut borders (grid lines)
  ctx.save()
  ctx.strokeStyle = '#222222'
  ctx.lineWidth = 2
  for (let r = 0; r <= gridRows; r++) {
    const y = startY + r * photoH
    ctx.beginPath()
    ctx.moveTo(startX, y)
    ctx.lineTo(startX + totalW, y)
    ctx.stroke()
  }
  for (let c = 0; c <= gridCols; c++) {
    const x = startX + c * photoW
    ctx.beginPath()
    ctx.moveTo(x, startY)
    ctx.lineTo(x, startY + totalH)
    ctx.stroke()
  }
  ctx.restore()

  // Outer margin marks
  ctx.save()
  ctx.strokeStyle = '#666666'
  ctx.lineWidth = 1
  const m = 20
  // top-left
  ctx.beginPath(); ctx.moveTo(startX - m, startY); ctx.lineTo(startX - 4, startY); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(startX, startY - m); ctx.lineTo(startX, startY - 4); ctx.stroke()
  // top-right
  ctx.beginPath(); ctx.moveTo(startX + totalW + 4, startY); ctx.lineTo(startX + totalW + m, startY); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(startX + totalW, startY - m); ctx.lineTo(startX + totalW, startY - 4); ctx.stroke()
  // bottom-left
  ctx.beginPath(); ctx.moveTo(startX - m, startY + totalH); ctx.lineTo(startX - 4, startY + totalH); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(startX, startY + totalH + 4); ctx.lineTo(startX, startY + totalH + m); ctx.stroke()
  // bottom-right
  ctx.beginPath(); ctx.moveTo(startX + totalW + 4, startY + totalH); ctx.lineTo(startX + totalW + m, startY + totalH); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(startX + totalW, startY + totalH + 4); ctx.lineTo(startX + totalW, startY + totalH + m); ctx.stroke()
  ctx.restore()

  // Footer
  ctx.fillStyle = '#999999'
  ctx.font = '18px DM Sans, Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`NETCAFE Passport Studio • ${layout.mm} • ${layout.label2} • 300 DPI • Print at 100% Actual Size`, A4_W / 2, A4_H - 30)

  return sheet
}

function LayoutMini({ gridCols, gridRows }) {
  const cells = []
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      cells.push(<span key={`${r}-${c}`} className="layout-mini-cell"></span>)
    }
  }
  return (
    <div className="layout-mini" style={{ gridTemplateColumns: `repeat(${gridCols}, 1fr)` }}>
      {cells}
    </div>
  )
}

function CropModal({ img, crop, aspect, onClose, onApply }) {
  const containerRef = useRef(null)
  const [localCrop, setLocalCrop] = useState(crop)
  const [drag, setDrag] = useState(null) // {type:'move'|'nw'|'ne'|'sw'|'se', startX,startY, startCrop}
  const [view, setView] = useState({ scale: 1, offsetX: 0, offsetY: 0, w: 0, h: 0 })

  useEffect(() => { setLocalCrop(crop) }, [crop])

  // compute view scaling
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const calc = () => {
      const rect = el.getBoundingClientRect()
      const maxW = rect.width
      const maxH = rect.height
      const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight)
      const w = img.naturalWidth * scale
      const h = img.naturalHeight * scale
      const offsetX = (maxW - w) / 2
      const offsetY = (maxH - h) / 2
      setView({ scale, offsetX, offsetY, w, h })
    }
    calc()
    window.addEventListener('resize', calc)
    return () => window.removeEventListener('resize', calc)
  }, [img])

  const toLocal = (clientX, clientY) => {
    const rect = containerRef.current.getBoundingClientRect()
    return { x: clientX - rect.left, y: clientY - rect.top }
  }
  const toImage = (clientX, clientY) => {
    const p = toLocal(clientX, clientY)
    return {
      x: (p.x - view.offsetX) / view.scale,
      y: (p.y - view.offsetY) / view.scale,
    }
  }

  const onPointerDown = (e, type) => {
    e.preventDefault()
    e.stopPropagation()
    const pt = toImage(e.clientX, e.clientY)
    setDrag({ type, startX: pt.x, startY: pt.y, startCrop: { ...localCrop } })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e) => {
    if (!drag) return
    const pt = toImage(e.clientX, e.clientY)
    const dx = pt.x - drag.startX
    const dy = pt.y - drag.startY
    const minSize = 60
    let nc = { ...drag.startCrop }

    if (drag.type === 'move') {
      nc.x = clamp(drag.startCrop.x + dx, 0, img.naturalWidth - nc.w)
      nc.y = clamp(drag.startCrop.y + dy, 0, img.naturalHeight - nc.h)
    } else {
      // corner resize, maintain aspect
      let newW = nc.w
      let newH = nc.h
      let newX = nc.x
      let newY = nc.y
      const useDx = Math.abs(dx) > Math.abs(dy) ? dx : dy * aspect
      if (drag.type === 'se') {
        newW = clamp(drag.startCrop.w + useDx, minSize, img.naturalWidth - drag.startCrop.x)
        newH = newW / aspect
        if (newY + newH > img.naturalHeight) { newH = img.naturalHeight - newY; newW = newH * aspect }
      } else if (drag.type === 'sw') {
        newW = clamp(drag.startCrop.w - useDx, minSize, drag.startCrop.x + drag.startCrop.w)
        newH = newW / aspect
        newX = drag.startCrop.x + drag.startCrop.w - newW
        if (newY + newH > img.naturalHeight) { newH = img.naturalHeight - newY; newW = newH * aspect; newX = drag.startCrop.x + drag.startCrop.w - newW }
      } else if (drag.type === 'ne') {
        newW = clamp(drag.startCrop.w + useDx, minSize, img.naturalWidth - drag.startCrop.x)
        newH = newW / aspect
        newY = drag.startCrop.y + drag.startCrop.h - newH
        if (newY < 0) { newY = 0; newH = drag.startCrop.y + drag.startCrop.h; newW = newH * aspect }
      } else if (drag.type === 'nw') {
        newW = clamp(drag.startCrop.w - useDx, minSize, drag.startCrop.x + drag.startCrop.w)
        newH = newW / aspect
        newX = drag.startCrop.x + drag.startCrop.w - newW
        newY = drag.startCrop.y + drag.startCrop.h - newH
        if (newY < 0) { newY = 0; newH = drag.startCrop.y + drag.startCrop.h; newW = newH * aspect; newX = drag.startCrop.x + drag.startCrop.w - newW }
        if (newX < 0) { newX = 0; newW = drag.startCrop.x + drag.startCrop.w; newH = newW / aspect; newY = drag.startCrop.y + drag.startCrop.h - newH }
      }
      // clamp
      if (newW >= minSize && newH >= minSize && newX >= 0 && newY >= 0 && newX + newW <= img.naturalWidth && newY + newH <= img.naturalHeight) {
        nc = { x: newX, y: newY, w: newW, h: newH }
      }
    }
    setLocalCrop(nc)
  }

  const onPointerUp = () => setDrag(null)

  const resetCrop = () => setLocalCrop(defaultCrop(img.naturalWidth, img.naturalHeight, aspect))

  // display rect
  const disp = {
    left: view.offsetX + localCrop.x * view.scale,
    top: view.offsetY + localCrop.y * view.scale,
    width: localCrop.w * view.scale,
    height: localCrop.h * view.scale,
  }

  return (
    <div className="crop-modal-overlay" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="crop-modal">
        <div className="crop-modal-head">
          <div>
            <h3>Crop Photo</h3>
            <p>Drag to move • Corners to resize</p>
          </div>
          <button className="icon-remove" onClick={onClose} aria-label="Close"><XIcon /></button>
        </div>
        <div className="crop-modal-body">
          <div
            className="crop-stage"
            ref={containerRef}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          >
            <img
              src={img.src}
              alt="Crop source"
              className="crop-stage-img"
              style={{
                left: view.offsetX,
                top: view.offsetY,
                width: view.w,
                height: view.h,
              }}
              draggable={false}
            />
            {/* dark overlay */}
            <div className="crop-overlay" style={{ left: view.offsetX, top: view.offsetY, width: view.w, height: view.h }}>
              <div className="crop-dim" style={{ left: 0, top: 0, right: 0, height: disp.top - view.offsetY }}></div>
              <div className="crop-dim" style={{ left: 0, top: disp.top - view.offsetY, width: disp.left - view.offsetX, height: disp.height }}></div>
              <div className="crop-dim" style={{ left: disp.left - view.offsetX + disp.width, top: disp.top - view.offsetY, right: 0, height: disp.height }}></div>
              <div className="crop-dim" style={{ left: 0, top: disp.top - view.offsetY + disp.height, right: 0, bottom: 0 }}></div>
            </div>

            {/* crop box */}
            <div
              className="crop-box"
              style={{ left: disp.left, top: disp.top, width: disp.width, height: disp.height }}
              onPointerDown={(e) => onPointerDown(e, 'move')}
            >
              <div className="crop-grid">
                <span className="cg-v cg-v1"></span><span className="cg-v cg-v2"></span>
                <span className="cg-h cg-h1"></span><span className="cg-h cg-h2"></span>
              </div>
              <span className="crop-handle nw" onPointerDown={(e) => onPointerDown(e, 'nw')}></span>
              <span className="crop-handle ne" onPointerDown={(e) => onPointerDown(e, 'ne')}></span>
              <span className="crop-handle sw" onPointerDown={(e) => onPointerDown(e, 'sw')}></span>
              <span className="crop-handle se" onPointerDown={(e) => onPointerDown(e, 'se')}></span>
            </div>
          </div>
        </div>
        <div className="crop-modal-foot">
          <button className="btn btn-ghost btn-sm" onClick={resetCrop}>Reset</button>
          <div className="crop-modal-foot-right">
            <button className="btn btn-outline btn-sm" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary btn-sm" onClick={() => onApply(localCrop)}>Apply Crop</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function UploadIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2"/></svg> }
function UserIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg> }
function UsersIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg> }
function ArrowIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg> }
function XIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg> }
