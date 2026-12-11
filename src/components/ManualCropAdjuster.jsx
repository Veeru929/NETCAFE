import { useEffect, useMemo, useState } from 'react'
import { cropToCard, composeA4Single } from '../lib/pdfCrop'

function toPct(v) { return Number((v * 100).toFixed(3)) }
function fromPct(v) { return Math.max(0, Math.min(1, Number(v) / 100)) }
function clamp01(n) { return Math.max(0, Math.min(1, n)) }

function normFromRect(rect, W, H) {
  if (!rect || !W || !H) return { x: 0, y: 0, w: 0.2, h: 0.12 }
  return { x: clamp01(rect.x / W), y: clamp01(rect.y / H), w: clamp01(rect.w / W), h: clamp01(rect.h / H) }
}
function rectFromNorm(norm, W, H) {
  const x = Math.round(clamp01(norm.x) * W)
  const y = Math.round(clamp01(norm.y) * H)
  const w = Math.round(clamp01(norm.w) * W)
  const h = Math.round(clamp01(norm.h) * H)
  return {
    x: Math.max(0, Math.min(x, W - 10)),
    y: Math.max(0, Math.min(y, H - 10)),
    w: Math.max(20, Math.min(w, W - Math.max(0, x))),
    h: Math.max(20, Math.min(h, H - Math.max(0, y))),
  }
}

function rotateCanvas90(src) {
  const c = document.createElement('canvas')
  c.width = src.height
  c.height = src.width
  const ctx = c.getContext('2d')
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(src, -src.width / 2, -src.height / 2)
  return c
}

function rotateNorm90(r) {
  // 90deg CW: (x,y,w,h) -> (1-y-h, x, h, w)
  return { x: clamp01(1 - r.y - r.h), y: clamp01(r.x), w: clamp01(r.h), h: clamp01(r.w) }
}

export default function ManualCropAdjuster({
  sourceCanvas,
  sourceWidth,
  sourceHeight,
  frontRect,
  backRect,
  cardType,
  templateUsed,
  onApply,
  onResetAuto,
}) {
  const baseW = sourceWidth || sourceCanvas?.width || 0
  const baseH = sourceHeight || sourceCanvas?.height || 0
  const [front, setFront] = useState(() => normFromRect(frontRect, baseW, baseH))
  const [back, setBack] = useState(() => normFromRect(backRect, baseW, baseH))
  const [savedMsg, setSavedMsg] = useState('')
  const [zoom, setZoom] = useState(100)
  const [rotQuarter, setRotQuarter] = useState(0) // 0,1,2,3 (90deg CW steps)

  // Build working canvas based on rotation
  const working = useMemo(() => {
    if (!sourceCanvas) return { canvas: null, w: 0, h: 0 }
    let c = sourceCanvas
    for (let i = 0; i < ((rotQuarter % 4) + 4) % 4; i++) c = rotateCanvas90(c)
    return { canvas: c, w: c.width, h: c.height }
  }, [sourceCanvas, rotQuarter])

  useEffect(() => {
    setFront(normFromRect(frontRect, baseW, baseH))
    setBack(normFromRect(backRect, baseW, baseH))
    setRotQuarter(0)
    setZoom(100)
  }, [frontRect, backRect, baseW, baseH, sourceCanvas])

  const previewSrc = useMemo(() => {
    const csrc = working.canvas
    if (!csrc) return null
    try {
      const maxW = 1200
      const scale = csrc.width > maxW ? maxW / csrc.width : 1
      const cw = Math.round(csrc.width * scale)
      const ch = Math.round(csrc.height * scale)
      const c = document.createElement('canvas')
      c.width = cw; c.height = ch
      const ctx = c.getContext('2d')
      ctx.drawImage(csrc, 0, 0, cw, ch)
      const draw = (r, color, label) => {
        if (!r) return
        ctx.save()
        ctx.strokeStyle = color
        ctx.lineWidth = 2
        ctx.strokeRect(r.x * cw, r.y * ch, r.w * cw, r.h * ch)
        ctx.fillStyle = color
        ctx.font = '14px monospace'
        ctx.fillText(label, r.x * cw + 4, Math.max(14, r.y * ch + 16))
        ctx.restore()
      }
      draw(front, '#16a34a', 'FRONT')
      draw(back, '#2563eb', 'BACK')
      return c.toDataURL('image/png')
    } catch {
      return null
    }
  }, [working.canvas, front, back])

  const setF = (k, v) => setFront(p => ({ ...p, [k]: fromPct(v) }))
  const setB = (k, v) => setBack(p => ({ ...p, [k]: fromPct(v) }))

  const rotateCW = () => {
    setFront(r => rotateNorm90(r))
    setBack(r => rotateNorm90(r))
    setRotQuarter(q => (q + 1) % 4)
  }
  const rotateCCW = () => {
    // 3x CW
    setFront(r => rotateNorm90(rotateNorm90(rotateNorm90(r))))
    setBack(r => rotateNorm90(rotateNorm90(rotateNorm90(r))))
    setRotQuarter(q => (q + 3) % 4)
  }

  const handleApply = () => {
    const csrc = working.canvas
    const W = working.w
    const H = working.h
    if (!csrc || !W || !H) return
    const fr = rectFromNorm(front, W, H)
    const br = rectFromNorm(back, W, H)
    const frontCanvas = cropToCard(csrc, fr)
    const backCanvas = cropToCard(csrc, br)
    const sheetCanvas = composeA4Single(frontCanvas, backCanvas, { title: cardType || 'ID Card' })
    onApply?.({ frontCanvas, backCanvas, sheetCanvas, frontRect: fr, backRect: br, frontNorm: front, backNorm: back, method: 'manual-adjust', rotated: ((rotQuarter % 4) + 4) % 4 * 90 })
  }

  const saveGeometry = () => {
    try {
      const key = `netcafe_template_override_${templateUsed?.id || cardType || 'unknown'}`
      const payload = {
        templateId: templateUsed?.id || null,
        cardType: cardType || null,
        version: templateUsed?.version || null,
        crop: { front: { ...front }, back: { ...back } },
        rotation: ((rotQuarter % 4) + 4) % 4 * 90,
        savedAt: new Date().toISOString(),
        source: 'manual-operator',
        note: 'Geometry-only override. No personal document data stored.',
      }
      localStorage.setItem(key, JSON.stringify(payload))
      setSavedMsg(`Saved geometry override to localStorage (${key}).`)
    } catch (e) {
      setSavedMsg(`Could not save: ${e?.message || e}`)
    }
  }

  const copyGeometry = async () => {
    const payload = {
      templateId: templateUsed?.id || null,
      cardType: cardType || null,
      crop: { front, back },
      rotation: ((rotQuarter % 4) + 4) % 4 * 90,
      source: 'manual-operator',
    }
    const txt = JSON.stringify(payload, null, 2)
    try {
      await navigator.clipboard.writeText(txt)
      setSavedMsg('Geometry JSON copied to clipboard.')
    } catch {
      setSavedMsg(txt)
    }
  }

  const handleReset = () => {
    setRotQuarter(0)
    setFront(normFromRect(frontRect, baseW, baseH))
    setBack(normFromRect(backRect, baseW, baseH))
    setZoom(100)
    onResetAuto?.()
  }

  const num = (label, value, onChange) => (
    <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>
      <span style={{color:'var(--ink-muted)'}}>{label}</span>
      <input type="number" step="0.1" min="0" max="100" value={toPct(value)} onChange={(e)=>onChange(e.target.value)}
        style={{padding:'6px 8px', border:'1px solid #cbd5e1', borderRadius:6, fontSize:12}} />
    </label>
  )

  return (
    <div style={{marginTop:16, border:'1px solid #e2e8f0', borderRadius:12, padding:14, background:'#fafafa'}}>
      <div style={{display:'flex', justifyContent:'space-between', gap:12, alignItems:'flex-start', flexWrap:'wrap'}}>
        <div>
          <div style={{fontWeight:700, fontSize:14}}>Manual crop adjustment (fallback)</div>
          <div style={{fontSize:12, color:'var(--ink-muted)', marginTop:4}}>
            Adjust crop boundaries (%) over the original page. Move/resize, rotate, zoom preview, then apply. Manual changes do not overwrite admin templates. No personal data is saved.
          </div>
        </div>
        <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleReset}>Reset / Re-detect</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={rotateCCW}>Rotate 90° CCW</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={rotateCW}>Rotate 90° CW</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={saveGeometry}>Save geometry (local)</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={copyGeometry}>Copy geometry JSON</button>
        </div>
      </div>

      <div style={{marginTop:10, display:'flex', alignItems:'center', gap:10, flexWrap:'wrap'}}>
        <label style={{fontSize:12, color:'var(--ink-muted)'}}>Zoom preview</label>
        <input type="range" min="50" max="180" value={zoom} onChange={(e)=>setZoom(Number(e.target.value))} />
        <span style={{fontSize:12, color:'var(--ink-muted)'}}>{zoom}%</span>
        <span style={{fontSize:12, color:'var(--ink-muted)'}}>Rotation: {((rotQuarter%4)+4)%4 * 90}°</span>
      </div>

      {previewSrc && (
        <div style={{marginTop:12, overflow:'auto', maxHeight:520, border:'1px solid #e2e8f0', background:'#fff', padding:6}}>
          <img src={previewSrc} alt="Manual crop preview" style={{width:`${zoom}%`, maxWidth:'none', border:'1px solid #cbd5e1', background:'#fff', display:'block'}} />
        </div>
      )}

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginTop:12}}>
        <div>
          <div style={{fontWeight:700, fontSize:13, marginBottom:8, color:'#16a34a'}}>Front (green)</div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))', gap:8}}>
            {num('X %', front.x, v=>setF('x',v))}
            {num('Y %', front.y, v=>setF('y',v))}
            {num('W %', front.w, v=>setF('w',v))}
            {num('H %', front.h, v=>setF('h',v))}
          </div>
        </div>
        <div>
          <div style={{fontWeight:700, fontSize:13, marginBottom:8, color:'#2563eb'}}>Back (blue)</div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))', gap:8}}>
            {num('X %', back.x, v=>setB('x',v))}
            {num('Y %', back.y, v=>setB('y',v))}
            {num('W %', back.w, v=>setB('w',v))}
            {num('H %', back.h, v=>setB('h',v))}
          </div>
        </div>
      </div>

      <div style={{display:'flex', gap:8, marginTop:12, alignItems:'center', flexWrap:'wrap'}}>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleApply}>Apply manual crop</button>
        <span style={{fontSize:12, color:'var(--ink-muted)'}}>Values are % of original rendered page. Geometry-only.</span>
      </div>
      {savedMsg && <div style={{marginTop:8, fontSize:12, color:'var(--ink-muted)', whiteSpace:'pre-wrap'}}>{savedMsg}</div>}
    </div>
  )
}
