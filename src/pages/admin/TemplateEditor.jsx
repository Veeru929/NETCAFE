import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '../../lib/adminApi';
import { renderPdfFileToCanvas } from '../../lib/pdfEngine';
import { processCardFile } from '../../lib/pdfCrop';

const EMPTY_RECT = null; // {x,y,w,h} in normalized 0-1 page coords

function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

function normRectFromPixels(pxRect, pageW, pageH) {
  return {
    x: clamp(pxRect.x / pageW, 0, 1),
    y: clamp(pxRect.y / pageH, 0, 1),
    w: clamp(pxRect.w / pageW, 0.001, 1),
    h: clamp(pxRect.h / pageH, 0.001, 1),
  };
}
function pxRectFromNorm(n, pageW, pageH) {
  return { x: n.x * pageW, y: n.y * pageH, w: n.w * pageW, h: n.h * pageH };
}

function cropCanvas(sourceCanvas, normRect) {
  if (!sourceCanvas || !normRect) return null;
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const sx = Math.round(clamp(normRect.x, 0, 1) * sw);
  const sy = Math.round(clamp(normRect.y, 0, 1) * sh);
  const sWidth = Math.round(clamp(normRect.w, 0.01, 1) * sw);
  const sHeight = Math.round(clamp(normRect.h, 0.01, 1) * sh);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.min(sw - sx, sWidth));
  out.height = Math.max(1, Math.min(sh - sy, sHeight));
  const ctx = out.getContext('2d');
  ctx.drawImage(sourceCanvas, sx, sy, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

export default function TemplateEditor({ seed, categories, onSaved, onCancel }) {
  const [categoryId, setCategoryId] = useState(seed?.categoryId || categories[0]?.id || 'aadhaar');
  const [name, setName] = useState(seed?.template?.name || '');
  const [issuer, setIssuer] = useState(seed?.template?.issuer || '');
  const [version, setVersion] = useState(seed?.template?.version || 'v1');
  const [layoutDescription, setLayoutDescription] = useState(seed?.template?.layoutDescription || '');
  const [pageFormat, setPageFormat] = useState(seed?.template?.pageFormat || 'A4');
  const [pageOrientation, setPageOrientation] = useState(seed?.template?.pageOrientation || 'portrait');
  const [frontPage, setFrontPage] = useState(seed?.template?.frontPage || 1);
  const [backPage, setBackPage] = useState(seed?.template?.backPage || 1);
  const [outputWidthMm, setOutputWidthMm] = useState(seed?.template?.output?.widthMm ?? 85.6);
  const [outputHeightMm, setOutputHeightMm] = useState(seed?.template?.output?.heightMm ?? 53.98);
  const [status, setStatus] = useState(seed?.template?.status || 'draft');
  const [savedId, setSavedId] = useState(seed?.template?.id || null);
  const [matchNotes, setMatchNotes] = useState(seed?.template?.matching?.notes || '');
  const [singleSided, setSingleSided] = useState(!!seed?.template?.singleSided);

  const [file, setFile] = useState(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);

  const [frontPageCanvas, setFrontPageCanvas] = useState(null); // rendered source canvas
  const [backPageCanvas, setBackPageCanvas] = useState(null);
  const [frontMeta, setFrontMeta] = useState(null);
  const [backMeta, setBackMeta] = useState(null);
  const [activeSide, setActiveSide] = useState('front'); // which rect is being edited
  const [activePageView, setActivePageView] = useState('front'); // which page is shown in center
  const [frontRect, setFrontRect] = useState(seed?.template?.crop?.front || null);
  const [backRect, setBackRect] = useState(seed?.template?.crop?.back || null);
  const [zoom, setZoom] = useState(1);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testMsg, setTestMsg] = useState('');
  const [testError, setTestError] = useState('');
  const [testPassed, setTestPassed] = useState(false);

  const stageRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (seed?.categoryId) setCategoryId(seed.categoryId);
    if (seed?.template) {
      const t = seed.template;
      setName(t.name || ''); setIssuer(t.issuer || ''); setVersion(t.version || 'v1');
      setLayoutDescription(t.layoutDescription || ''); setPageFormat(t.pageFormat || 'A4');
      setPageOrientation(t.pageOrientation || 'portrait'); setFrontPage(t.frontPage || 1);
      setBackPage(t.backPage || 1); setOutputWidthMm(t.output?.widthMm ?? 85.6);
      setOutputHeightMm(t.output?.heightMm ?? 53.98); setStatus(t.status || 'draft');
      setMatchNotes(t.matching?.notes || ''); setFrontRect(t.crop?.front || null); setBackRect(t.crop?.back || null);
      setSingleSided(!!t.singleSided);
    }
  }, [seed]);

  const currentCanvas = activePageView === 'front' ? frontPageCanvas : backPageCanvas;
  const currentMeta = activePageView === 'front' ? frontMeta : backMeta;

  const frontPreview = useMemo(() => cropCanvas(frontPageCanvas, frontRect), [frontPageCanvas, frontRect]);
  const backPreview = useMemo(() => cropCanvas(backPageCanvas, backRect), [backPageCanvas, backRect]);

  // Any change that affects crop meaning invalidates a previous passing test.
  useEffect(() => { setTestPassed(false); }, [frontRect, backRect, frontPage, backPage, singleSided, categoryId, outputWidthMm, outputHeightMm, frontPageCanvas, backPageCanvas]);

  const loadSample = async (overridePassword) => {
    if (!file) { setLoadError('Please select a sample PDF/image file.'); return; }
    setLoadError(''); setLoading(true); setNeedsPassword(false);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const frontP = Math.max(1, Number(frontPage) || 1);
        const backP = Math.max(1, Number(backPage) || 1);
        const pwd = overridePassword ?? pdfPassword;

        // Render front page
        const frontRes = await renderPdfFileToCanvas(file, { pageNumber: frontP, scale: 2, password: pwd });
        setFrontPageCanvas(frontRes.canvas);
        const fMeta = frontRes.metadata || {};
        setFrontMeta({
          width: frontRes.width,
          height: frontRes.height,
          page: frontP,
          pageCount: frontRes.pageCount || null,
          rotation: fMeta.rotation ?? fMeta.pageRotate ?? 0,
          pdfWidthPt: fMeta.pageWidthPt ?? fMeta.viewportAt1?.width ?? null,
          pdfHeightPt: fMeta.pageHeightPt ?? fMeta.viewportAt1?.height ?? null,
          cropBox: fMeta.cropBox || null,
          mediaBox: fMeta.mediaBox || null,
          renderScale: fMeta.renderScale ?? 2,
        });

        // Render back page
        const backRes = await renderPdfFileToCanvas(file, { pageNumber: backP, scale: 2, password: pwd });
        setBackPageCanvas(backRes.canvas);
        const bMeta = backRes.metadata || {};
        setBackMeta({
          width: backRes.width,
          height: backRes.height,
          page: backP,
          pageCount: backRes.pageCount || null,
          rotation: bMeta.rotation ?? bMeta.pageRotate ?? 0,
          pdfWidthPt: bMeta.pageWidthPt ?? bMeta.viewportAt1?.width ?? null,
          pdfHeightPt: bMeta.pageHeightPt ?? bMeta.viewportAt1?.height ?? null,
          cropBox: bMeta.cropBox || null,
          mediaBox: bMeta.mediaBox || null,
          renderScale: bMeta.renderScale ?? 2,
        });
        // Do NOT release canvases here — we need them for preview/cropping in the editor.
        // PDF document handles are GC'd when the page/session ends.
      } else {
        // image
        const url = URL.createObjectURL(file);
        try {
          const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = ()=>resolve(i); i.onerror = ()=>reject(new Error('Image load failed')); i.src = url; });
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          c.getContext('2d').drawImage(img, 0, 0);
          setFrontPageCanvas(c); setBackPageCanvas(c);
          const meta = { width: c.width, height: c.height, page: 1, rotation: 0 };
          setFrontMeta(meta); setBackMeta(meta);
        } finally { URL.revokeObjectURL(url); }
      }
      setActivePageView('front');
    } catch (e) {
      const msg = String(e?.message || e);
      const code = e?.code;
      if (code === 'PDF_PASSWORD_REQUIRED' || code === 'PDF_PASSWORD_INCORRECT' || /password/i.test(msg)) {
        setNeedsPassword(true);
        setLoadError(code === 'PDF_PASSWORD_INCORRECT' ? 'Incorrect PDF password.' : 'This PDF is password-protected. Enter password to load it for calibration.');
      } else {
        setLoadError(msg || 'Failed to load sample file.');
      }
    } finally {
      setLoading(false);
    }
  };

  const onFileChange = (e) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setLoadError('');
    setNeedsPassword(false);
    setTestPassed(false);
    setTestMsg('');
    setTestError('');
  };

  // Pointer drawing / move / resize
  const getLocalPos = (clientX, clientY) => {
    const stage = stageRef.current;
    if (!stage) return null;
    const r = stage.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height };
  };

  const getActiveRect = () => (activeSide === 'front' ? frontRect : backRect);
  const setActiveRect = (val) => (activeSide === 'front' ? setFrontRect(val) : setBackRect(val));

  const startDraw = (e) => {
    if (!currentCanvas) return;
    if (e.button !== 0) return;
    const p = getLocalPos(e.clientX, e.clientY);
    if (!p) return;
    const mode = e.target?.dataset?.handle ? 'resize' : (e.target?.dataset?.rectbody ? 'move' : 'draw');
    const cur = getActiveRect();
    dragRef.current = {
      mode,
      handle: e.target?.dataset?.handle || null,
      start: p,
      orig: cur ? { ...cur } : null,
      startedOnExisting: !!e.target?.dataset?.rectbody || !!e.target?.dataset?.handle,
    };
    if (mode === 'draw') {
      setActiveRect({ x: clamp(p.x,0,1), y: clamp(p.y,0,1), w: 0.001, h: 0.001 });
    }
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const p = getLocalPos(e.clientX, e.clientY);
    if (!p) return;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    const minSize = 0.01;

    if (d.mode === 'draw') {
      const x1 = clamp(d.start.x, 0, 1);
      const y1 = clamp(d.start.y, 0, 1);
      const x2 = clamp(p.x, 0, 1);
      const y2 = clamp(p.y, 0, 1);
      setActiveRect({ x: Math.min(x1,x2), y: Math.min(y1,y2), w: Math.max(minSize, Math.abs(x2-x1)), h: Math.max(minSize, Math.abs(y2-y1)) });
      return;
    }
    if (!d.orig) return;
    if (d.mode === 'move') {
      const nx = clamp(d.orig.x + dx, 0, 1 - d.orig.w);
      const ny = clamp(d.orig.y + dy, 0, 1 - d.orig.h);
      setActiveRect({ ...d.orig, x: nx, y: ny });
      return;
    }
    if (d.mode === 'resize') {
      let { x, y, w, h } = d.orig;
      const H = d.handle;
      if (H.includes('e')) w = clamp(d.orig.w + dx, minSize, 1 - d.orig.x);
      if (H.includes('s')) h = clamp(d.orig.h + dy, minSize, 1 - d.orig.y);
      if (H.includes('w')) { const nx = clamp(d.orig.x + dx, 0, d.orig.x + d.orig.w - minSize); w = d.orig.w + (d.orig.x - nx); x = nx; }
      if (H.includes('n')) { const ny = clamp(d.orig.y + dy, 0, d.orig.y + d.orig.h - minSize); h = d.orig.h + (d.orig.y - ny); y = ny; }
      setActiveRect({ x, y, w, h });
    }
  };

  const onPointerUp = (e) => { dragRef.current = null; };

  const runLocalTemplateTest = async () => {
    setTestError(''); setTestMsg(''); setTestPassed(false);
    if (!file) { setTestError('Load a sample file first.'); return; }
    if (!frontRect || (!backRect && !singleSided)) { setTestError('Select front area' + (singleSided ? '' : ' and back area') + ' before testing.'); return; }
    setTestBusy(true);
    try {
      const template = {
        id: 'local-test',
        category: categoryId,
        name: name.trim() || 'Local test',
        issuer: issuer.trim(),
        version: version.trim() || 'test',
        frontPage: Math.max(1, Number(frontPage) || 1),
        backPage: singleSided ? null : Math.max(1, Number(backPage) || 1),
        pageWidth: frontMeta?.width || frontPageCanvas?.width || 0,
        pageHeight: frontMeta?.height || frontPageCanvas?.height || 0,
        rotation: frontMeta?.rotation || 0,
        cropBox: frontMeta?.cropBox || null,
        mediaBox: frontMeta?.mediaBox || null,
        singleSided: !!singleSided,
        crop: { front: frontRect, back: singleSided ? null : backRect },
        output: { widthMm: Number(outputWidthMm), heightMm: Number(outputHeightMm) },
        status: 'tested',
      };
      const res = await processCardFile(file, {
        cardType: categoryId,
        scale: 4,
        adminTemplate: template,
        onProgress: () => {},
      });
      if (res.method === 'admin-template') {
        setTestPassed(true);
        setTestMsg(`Test passed: admin template applied (front ${res.frontCanvas?.width}×${res.frontCanvas?.height}px, back ${res.backCanvas?.width}×${res.backCanvas?.height}px). Review previews, then save as Tested or Activate.`);
      } else {
        setTestPassed(false);
        setTestError(`Test did not use the admin template (method: ${res.method || 'unknown'}). Check crop/page settings.`);
      }
    } catch (e) {
      setTestPassed(false);
      setTestError('Template test failed: ' + (e?.message || String(e)));
    } finally {
      setTestBusy(false);
    }
  };

  const saveTemplate = async (nextStatus) => {
    setSaveError(''); setSaveMsg('');
    if (!frontRect || (!backRect && !singleSided)) { setSaveError('Select front area' + (singleSided ? '' : ' and back area') + ' before saving.'); return; }
    if (!name.trim()) { setSaveError('Template name is required.'); return; }
    if (!version.trim()) { setSaveError('Version is required.'); return; }
    if (!frontPageCanvas || !backPageCanvas) { setSaveError('Load a sample and verify previews before saving.'); return; }
    if ((nextStatus === 'tested' || nextStatus === 'active') && !testPassed) {
      setSaveError('Run "Test Template" successfully before saving as Tested or Active.');
      return null;
    }
    setSaveBusy(true);
    try {
      const payload = {
        id: savedId || seed?.template?.id || undefined,
        category: categoryId,
        name: name.trim(),
        issuer: issuer.trim(),
        version: version.trim(),
        layoutDescription: layoutDescription.trim(),
        pageFormat,
        pageOrientation,
        pageCount: Math.max(Number(frontPage)||1, Number(backPage)||1),
        frontPage: Math.max(1, Number(frontPage)||1),
        backPage: singleSided ? null : Math.max(1, Number(backPage)||1),
        // Per-page metadata (normalized crop coords are relative to the rendered page pixels for that page)
        pageWidth: frontMeta?.width || frontPageCanvas.width,
        pageHeight: frontMeta?.height || frontPageCanvas.height,
        rotation: frontMeta?.rotation || 0,
        cropBox: frontMeta?.cropBox || null,
        mediaBox: frontMeta?.mediaBox || null,
        frontPageMeta: frontMeta ? {
          pageIndex: Math.max(1, Number(frontPage)||1),
          width: frontMeta.width, height: frontMeta.height,
          rotation: frontMeta.rotation || 0,
          cropBox: frontMeta.cropBox || null,
          mediaBox: frontMeta.mediaBox || null,
          pdfWidthPt: frontMeta.pdfWidthPt || null,
          pdfHeightPt: frontMeta.pdfHeightPt || null,
        } : null,
        backPageMeta: backMeta ? {
          pageIndex: Math.max(1, Number(backPage)||1),
          width: backMeta.width, height: backMeta.height,
          rotation: backMeta.rotation || 0,
          cropBox: backMeta.cropBox || null,
          mediaBox: backMeta.mediaBox || null,
          pdfWidthPt: backMeta.pdfWidthPt || null,
          pdfHeightPt: backMeta.pdfHeightPt || null,
        } : null,
        singleSided: !!singleSided,
        crop: { front: frontRect, back: singleSided ? null : backRect },
        output: { widthMm: Number(outputWidthMm), heightMm: Number(outputHeightMm) },
        matching: { notes: matchNotes.trim() },
        status: nextStatus || status,
      };
      const res = await adminApi.saveTemplate(payload);
      if (res?.template?.id) setSavedId(res.template.id);
      if (nextStatus) setStatus(nextStatus);
      setSaveMsg(nextStatus === 'active' ? 'Template saved and activated.' : `Template saved (${nextStatus || status}).`);
      await onSaved?.(nextStatus === 'active' ? 'Template activated. Customer tools will use it for this category.' : 'Template saved.');
      return res.template;
    } catch (e) {
      setSaveError(e.message || 'Failed to save template');
      return null;
    } finally { setSaveBusy(false); }
  };

  const saveAndActivate = async () => {
    // Safe flow: require a passing test, save as Tested, then activate via explicit action.
    // This satisfies server-side guard (draft cannot be activated).
    setSaveError(''); setSaveMsg('');
    if (!testPassed) { setSaveError('Run "Test Template" successfully before activation.'); return; }
    const saved = await saveTemplate('tested');
    if (!saved?.id) return;
    setSaveBusy(true);
    try {
      await adminApi.activateTemplate(saved.id);
      setSaveMsg('Template tested, saved, and activated. Customer tools will use it for this category.');
      await onSaved?.('Template activated. Customer tools will use it for this category.');
    } catch (e) {
      setSaveError(e.message || 'Template was saved as Tested, but activation failed.');
    } finally {
      setSaveBusy(false);
    }
  };

  const warnings = useMemo(() => {
    const out = [];
    const check = (r, label) => {
      if (!r) { out.push(`${label} area is not selected.`); return; }
      if (r.x < 0 || r.y < 0 || r.x + r.w > 1.001 || r.y + r.h > 1.001) out.push(`${label} extends outside page bounds.`);
      if (r.w < 0.05 || r.h < 0.03) out.push(`${label} selection is very small — verify it covers the full card.`);
      const aspect = r.w / r.h;
      if (aspect < 1.1 || aspect > 2.2) out.push(`${label} aspect ratio (${aspect.toFixed(2)}) looks unusual for an ID card. Verify selection.`);
    };
    check(frontRect, 'Front');
    if (!singleSided) check(backRect, 'Back');
    if (frontRect && backRect && activePageView && frontPage === backPage) {
      // overlap check when same page
      const ox = Math.max(0, Math.min(frontRect.x+frontRect.w, backRect.x+backRect.w) - Math.max(frontRect.x, backRect.x));
      const oy = Math.max(0, Math.min(frontRect.y+frontRect.h, backRect.y+backRect.h) - Math.max(frontRect.y, backRect.y));
      if (ox * oy > 0.001) out.push('Front and back selections overlap on the same page. Confirm this is intentional.');
    }
    if (!file) out.push('No sample file loaded. Upload a sample to calibrate visually.');
    return out;
  }, [frontRect, backRect, file, frontPage, backPage, activePageView]);

  const activeRect = getActiveRect();
  const pageW = currentCanvas?.width || 1;
  const pageH = currentCanvas?.height || 1;

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Visual Calibration Editor</h1>
          <p className="admin-page-sub">Upload a sample, draw exact front/back card areas, preview crops, then save as draft/tested/active. Samples are not uploaded to server.</p>
        </div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button className="admin-btn" onClick={onCancel}>Back to templates</button>
        </div>
      </div>

      {saveError && <div className="admin-error">{saveError}</div>}
      {saveMsg && <div className="admin-success">{saveMsg}</div>}

      <div className="calib-layout">
        {/* Left panel */}
        <div className="calib-panel">
          <h3 className="calib-panel-title">Template details</h3>
          <div className="admin-form">
            <div className="admin-field">
              <label>Document category</label>
              <select value={categoryId} onChange={e=>setCategoryId(e.target.value)}>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="admin-field"><label>Template name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Aadhaar bottom layout v2" /></div>
            <div className="admin-field"><label>Issuer / authority</label><input value={issuer} onChange={e=>setIssuer(e.target.value)} placeholder="e.g. UIDAI" /></div>
            <div className="admin-field"><label>Version</label><input value={version} onChange={e=>setVersion(e.target.value)} placeholder="e.g. v1" /></div>
            <div className="admin-field"><label>Layout description</label><textarea rows={3} value={layoutDescription} onChange={e=>setLayoutDescription(e.target.value)} placeholder="Notes about this layout..." /></div>
            <div className="admin-form-row">
              <div className="admin-field"><label>Page format</label><input value={pageFormat} onChange={e=>setPageFormat(e.target.value)} /></div>
              <div className="admin-field"><label>Orientation</label><select value={pageOrientation} onChange={e=>setPageOrientation(e.target.value)}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div>
            </div>
            <div className="admin-form-row">
              <div className="admin-field"><label>Front page #</label><input type="number" min={1} value={frontPage} onChange={e=>setFrontPage(e.target.value)} /></div>
              <div className="admin-field"><label>Back page # {singleSided ? '(not used)' : ''}</label><input type="number" min={1} value={singleSided ? '' : backPage} onChange={e=>setBackPage(e.target.value)} disabled={singleSided} placeholder={singleSided ? 'Single-sided' : '1'} /></div>
            </div>
            <div className="admin-form-row">
              <div className="admin-field"><label>Output width (mm)</label><input type="number" step="0.1" value={outputWidthMm} onChange={e=>setOutputWidthMm(e.target.value)} /></div>
              <div className="admin-field"><label>Output height (mm)</label><input type="number" step="0.1" value={outputHeightMm} onChange={e=>setOutputHeightMm(e.target.value)} /></div>
            </div>
            <div className="admin-field"><label>Matching notes</label><input value={matchNotes} onChange={e=>setMatchNotes(e.target.value)} placeholder="Optional matching condition notes" /></div>
            <div className="admin-field" style={{display:'flex',gap:8,alignItems:'center'}}>
              <input id="single-sided" type="checkbox" checked={singleSided} onChange={e=>{ const v=e.target.checked; setSingleSided(v); if (v) { setBackRect(null); } }} />
              <label htmlFor="single-sided" style={{margin:0}}>Single-sided document (no back crop)</label>
            </div>
          </div>

          <div className="calib-divider" />
          <h3 className="calib-panel-title">Sample file (local only)</h3>
          <div className="admin-form">
            <div className="admin-field">
              <label>Upload sample PDF/image</label>
              <input type="file" accept="application/pdf,image/*" onChange={onFileChange} />
            </div>
            {needsPassword && (
              <div className="admin-field">
                <label>PDF password</label>
                <input type="password" value={pdfPassword} onChange={e=>setPdfPassword(e.target.value)} placeholder="Enter PDF password" />
              </div>
            )}
            {loadError && <div className="admin-error">{loadError}</div>}
            <button className="admin-btn primary" onClick={()=>loadSample()} disabled={loading || !file}>{loading ? 'Loading...' : 'Load sample'}</button>
            <p className="admin-muted" style={{fontSize:12,margin:0,lineHeight:1.6}}>The sample is processed in your browser for calibration only. It is not uploaded to the server.</p>
          </div>
        </div>

        {/* Center panel */}
        <div className="calib-panel">
          <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap',marginBottom:10}}>
            <h3 className="calib-panel-title" style={{margin:0}}>Original page (draw crop rectangles)</h3>
            <div className="calib-toolbar">
              <button className={`admin-btn sm ${activePageView==='front'?'primary':''}`} onClick={()=>setActivePageView('front')}>Front page</button>
              <button className={`admin-btn sm ${activePageView==='back'?'primary':''}`} onClick={()=>setActivePageView('back')}>Back page</button>
            </div>
          </div>
          <div className="calib-toolbar">
            <button className={`admin-btn sm ${activeSide==='front'?'primary':''}`} onClick={()=>{ setActiveSide('front'); setActivePageView('front'); }}>Select Front Area</button>
            <button className={`admin-btn sm ${activeSide==='back'?'primary':''}`} onClick={()=>{ if (singleSided) return; setActiveSide('back'); setActivePageView('back'); }} disabled={singleSided}>Select Back Area</button>
            <button className="admin-btn sm" onClick={()=>{ setActiveSide('front'); setActivePageView('front'); setFrontRect(null); }}>Re-select Front</button>
            <button className="admin-btn sm" onClick={()=>{ if (singleSided) return; setActiveSide('back'); setActivePageView('back'); setBackRect(null); }} disabled={singleSided}>Re-select Back</button>
            <button className="admin-btn sm" onClick={()=>setZoom(z=>clamp(+(z+0.1).toFixed(2),0.3,3))}>Zoom +</button>
            <button className="admin-btn sm" onClick={()=>setZoom(z=>clamp(+(z-0.1).toFixed(2),0.3,3))}>Zoom -</button>
            <button className="admin-btn sm" onClick={()=>setZoom(1)}>Reset zoom</button>
            <button className="admin-btn sm" onClick={()=>{ setFrontRect(null); setBackRect(null); setZoom(1); setTestPassed(false); setTestMsg(''); setTestError(''); }}>Reset</button>
          </div>
          <div style={{fontSize:12,color:'#64748b',marginBottom:8}}>
            {currentCanvas ? <>Showing <strong>{activePageView}</strong> page ({currentMeta?.width}×{currentMeta?.height}px, page {currentMeta?.page}). Active selection: <strong style={{color:activeSide==='front'?'#16a34a':'#2563eb'}}>{activeSide}</strong>. Drag to draw; drag rectangle to move; drag handles to resize.</> : 'Load a sample file to begin calibration.'}
          </div>

          <div className="calib-canvas-wrap">
            {currentCanvas ? (
              <div style={{overflow:'auto', width:'100%', maxHeight:'72vh', padding:16, display:'flex', justifyContent:'center'}}>
                <div
                  ref={stageRef}
                  className="calib-canvas-stage"
                  style={{ width: currentCanvas.width * zoom, height: currentCanvas.height * zoom }}
                  onPointerDown={startDraw}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerLeave={onPointerUp}
                >
                  <img
                    src={currentCanvas.toDataURL('image/png')}
                    alt={`${activePageView} page`}
                    style={{ width: '100%', height: '100%', display:'block', userSelect:'none', pointerEvents:'none' }}
                    draggable={false}
                  />
                  <div className="calib-overlay">
                    {renderRectOverlay(frontRect, 'front', activeSide === 'front', activePageView === 'front' || (Number(frontPage) === Number(backPage)))}
                    {renderRectOverlay(backRect, 'back', activeSide === 'back', activePageView === 'back' || (Number(frontPage) === Number(backPage)))}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{padding:40, color:'#94a3b8', textAlign:'center', lineHeight:1.8}}>
                <div style={{fontSize:18, fontWeight:700, color:'#e2e8f0', marginBottom:8}}>No sample loaded</div>
                Upload a sample PDF/image and click <strong>Load sample</strong>. Then draw the front and back card areas.
              </div>
            )}
          </div>

          {warnings.length > 0 && (
            <div className="admin-warn" style={{marginTop:12}}>
              <strong>Checks before save:</strong>
              <ul style={{margin:'8px 0 0', paddingLeft:18}}>{warnings.map((w,i)=><li key={i}>{w}</li>)}</ul>
            </div>
          )}
        </div>

        {/* Right panel */}
        <div className="calib-panel">
          <h3 className="calib-panel-title">Preview & save</h3>

          <div style={{marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:6,color:'#16a34a'}}>Front preview</div>
            <div className="calib-preview-box">
              {frontPreview ? <img src={frontPreview.toDataURL('image/png')} alt="Front preview" /> : <span className="admin-muted" style={{fontSize:12}}>No front selection</span>}
            </div>
          </div>
          <div style={{marginBottom:12}}>
            <div style={{fontSize:12,fontWeight:700,marginBottom:6,color:'#2563eb'}}>Back preview {singleSided ? <span style={{color:'#64748b',fontWeight:500}}>(single-sided)</span> : ''}</div>
            <div className="calib-preview-box">
              {singleSided
                ? <span className="admin-muted" style={{fontSize:12}}>No back side (single-sided document)</span>
                : (backPreview ? <img src={backPreview.toDataURL('image/png')} alt="Back preview" /> : <span className="admin-muted" style={{fontSize:12}}>No back selection</span>)}
            </div>
          </div>

          <div className="calib-divider" />
          <div className="calib-meta">
            <div><strong>Front (normalized):</strong><br/><code>{frontRect ? JSON.stringify(roundRect(frontRect)) : '—'}</code></div>
            <div style={{marginTop:8}}><strong>Back (normalized):</strong><br/><code>{backRect ? JSON.stringify(roundRect(backRect)) : '—'}</code></div>
            <div style={{marginTop:8}}><strong>Pages:</strong> front #{frontPage}, back #{backPage}</div>
            <div style={{marginTop:8}}><strong>Page px:</strong> {frontMeta ? `${frontMeta.width}×${frontMeta.height}` : '—'} {frontMeta?.pageCount ? `(of ${frontMeta.pageCount})` : ''}</div>
            <div style={{marginTop:8}}><strong>Rotation:</strong> {frontMeta?.rotation ?? 0}°</div>
            <div style={{marginTop:8}}><strong>MediaBox:</strong> <code style={{fontSize:10}}>{frontMeta?.mediaBox ? JSON.stringify(frontMeta.mediaBox) : 'n/a'}</code></div>
            <div style={{marginTop:8}}><strong>CropBox:</strong> <code style={{fontSize:10}}>{frontMeta?.cropBox ? JSON.stringify(frontMeta.cropBox) : 'n/a'}</code></div>
            <div style={{marginTop:8}}><strong>Output:</strong> {outputWidthMm} × {outputHeightMm} mm</div>
            <div style={{marginTop:8}}><strong>Status:</strong> {status}</div>
          </div>

          <div className="calib-divider" />
          <div className="admin-field" style={{marginBottom:12}}>
            <label>Save status</label>
            <select value={status} onChange={e=>setStatus(e.target.value)}>
              <option value="draft">Draft</option>
              <option value="tested">Tested</option>
              <option value="verified">Verified</option>
              <option value="archived">Archived</option>
            </select>
            <div className="admin-muted" style={{fontSize:11,marginTop:6,lineHeight:1.5}}>Use "Save &amp; Activate" to activate after a passing test. Draft templates cannot be activated.</div>
          </div>

          {testError && <div className="admin-error" style={{marginTop:10}}>{testError}</div>}
          {testMsg && <div className="admin-success" style={{marginTop:10}}>{testMsg}</div>}

          <div style={{display:'grid', gap:8}}>
            <button className="admin-btn" onClick={runLocalTemplateTest} disabled={testBusy || !file || !frontRect || (!backRect && !singleSided)}>{testBusy ? 'Testing...' : 'Test Template'}</button>
            <button className="admin-btn" onClick={()=>saveTemplate('draft')} disabled={saveBusy || !frontRect || (!backRect && !singleSided) || !name.trim() || !version.trim() || !frontPageCanvas}>Save Draft</button>
            <button className="admin-btn" onClick={()=>saveTemplate('tested')} disabled={saveBusy || !testPassed}>Save as Tested</button>
            <button className="admin-btn primary" onClick={saveAndActivate} disabled={saveBusy || !testPassed}>Save & Activate</button>
          </div>

          <p className="admin-muted" style={{fontSize:12,marginTop:12,lineHeight:1.6}}>
            Workflow: load sample → draw front/back areas → <strong>Test Template</strong> → Save as Tested / Save &amp; Activate. Activating makes this template used by customer Single ID / Smart Cropper / 5-in-1 for this category. Previous active version is kept (demoted to Verified).
          </p>
        </div>
      </div>
    </div>
  );
}

function roundRect(r) {
  const f = (n) => Math.round(n * 10000) / 10000;
  return { x:f(r.x), y:f(r.y), w:f(r.w), h:f(r.h) };
}

function renderRectOverlay(rect, side, isActive, show) {
  if (!rect || !show) return null;
  const color = side === 'front' ? '#22c55e' : '#3b82f6';
  const handles = ['nw','n','ne','e','se','s','sw','w'];
  return (
    <div
      data-rectbody={side}
      className={`rect ${side}`}
      style={{
        left: `${rect.x * 100}%`,
        top: `${rect.y * 100}%`,
        width: `${rect.w * 100}%`,
        height: `${rect.h * 100}%`,
        borderColor: color,
        boxShadow: isActive ? `0 0 0 9999px rgba(0,0,0,0.12), 0 0 0 2px ${color}` : 'none',
        pointerEvents: 'auto',
      }}
    >
      <span className="label" style={{background: side==='front' ? '#16a34a' : '#2563eb'}}>{side.toUpperCase()}</span>
      {isActive && handles.map(h => (
        <span key={h} data-handle={h} className="handle" style={handleStyle(h)} />
      ))}
    </div>
  );
}

function handleStyle(h) {
  const map = {
    nw: { left:'0%', top:'0%', cursor:'nwse-resize' },
    n:  { left:'50%', top:'0%', cursor:'ns-resize' },
    ne: { left:'100%', top:'0%', cursor:'nesw-resize' },
    e:  { left:'100%', top:'50%', cursor:'ew-resize' },
    se: { left:'100%', top:'100%', cursor:'nwse-resize' },
    s:  { left:'50%', top:'100%', cursor:'ns-resize' },
    sw: { left:'0%', top:'100%', cursor:'nesw-resize' },
    w:  { left:'0%', top:'50%', cursor:'ew-resize' },
  };
  return { position:'absolute', width:12, height:12, background:'#fff', border:'2px solid #0f172a', borderRadius:3, transform:'translate(-50%,-50%)', pointerEvents:'auto', ...(map[h]||{}) };
}
