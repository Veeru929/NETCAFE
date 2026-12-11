import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CARD_TYPES, CARD_TYPE_MAP } from '../lib/cardConfig'
import {
  processCardFile,
  composeA4MultiPages,
  downloadCanvas,
  printCanvas,
  isPasswordError,
  isPasswordIncorrect,
  getProcessingErrorMessage,
  validateUploadFile,
  drawDebugOverlay,
  isDebugModeEnabled,
} from '../lib/pdfCrop'
import { downloadMultiPageA4Pdf, downloadZip } from '../lib/exportUtils'
import { fetchActiveTemplates, fetchPublicTemplates } from '../lib/adminApi'
import ManualCropAdjuster from '../components/ManualCropAdjuster'
import './ToolPage.css'
import './MultiCard.css'

const MAX_CARDS = 5

function uid() { return Math.random().toString(36).slice(2, 10) }

function guessCardType(filename) {
  const n = String(filename || '').toLowerCase()
  for (const card of CARD_TYPES) {
    if (card.keywords.some(k => n.includes(k))) return card.id
  }
  if (n.includes('epic')) return 'voter'
  if (n.includes('dl') || n.includes('licen')) return 'dl'
  if (n.includes('health')) return 'ayushman'
  return 'aadhaar'
}

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1)
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`
}

function fileBaseName(name) {
  return String(name || 'card').replace(/\.[^.]+$/, '').replace(/[^a-z0-9._-]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'card'
}

const todayStr = () => new Date().toISOString().slice(0, 10)

function statusLabel(item) {
  switch (item.status) {
    case 'done': return 'Completed'
    case 'processing': return item.progressMessage || 'Processing...'
    case 'needs-password': return 'Password required'
    case 'error': return 'Failed'
    case 'ready': return 'Ready to process'
    default: return 'Pending'
  }
}

function cloneItemForState(item) {
  // keep canvas refs as-is
  return { ...item }
}

export default function MultiCard() {
  const [items, setItems] = useState([])
  const [step, setStep] = useState(1) // 1=upload, 2=review/process, 3=result
  const [processing, setProcessing] = useState(false)
  const [sheetPages, setSheetPages] = useState([]) // array of canvases
  const [sheetMeta, setSheetMeta] = useState({ layout: 'side-by-side', pageCount: 0, warning: '' })
  const [layoutMode, setLayoutMode] = useState('side-by-side')
  const [globalError, setGlobalError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [fileName, setFileName] = useState(`NetCafe_Batch_IDs_${todayStr()}`)
  const [exporting, setExporting] = useState('')
  const [debugMode] = useState(() => isDebugModeEnabled())
  const inputRef = useRef(null)
  const replaceInputRef = useRef(null)
  const [replaceTargetId, setReplaceTargetId] = useState(null)
  const templatesCacheRef = useRef({}) // category -> templates[]
  const itemsRef = useRef(items)
  useEffect(() => { itemsRef.current = items }, [items])

  useEffect(() => { document.title = '5 in 1 ID Card Print on A4 Sheet Online Free | NETCAFE' }, [])

  const loadTemplatesForCategory = async (categoryId) => {
    if (templatesCacheRef.current[categoryId]) return templatesCacheRef.current[categoryId]
    try {
      const list = await fetchPublicTemplates(categoryId)
      const safe = Array.isArray(list) ? list : []
      templatesCacheRef.current[categoryId] = safe
      return safe
    } catch {
      templatesCacheRef.current[categoryId] = []
      return []
    }
  }

  const attachTemplatesToItem = async (item, categoryId, preserveManual = false) => {
    const templates = await loadTemplatesForCategory(categoryId)
    const active = templates.find(t => t.status === 'active') || templates.find(t => t.status === 'verified') || templates[0] || null
    const existingId = preserveManual ? item.templateId : ''
    const keepExisting = existingId && templates.some(t => t.id === existingId)
    return {
      ...item,
      templates,
      templatesLoaded: true,
      templateId: keepExisting ? existingId : (active?.id || ''),
      templateSelectionTouched: keepExisting ? !!item.templateSelectionTouched : false,
    }
  }

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (files.length === 0) return
    const accepted = []
    const errors = []
    for (const f of files) {
      try {
        await validateUploadFile(f)
        const typeId = guessCardType(f.name)
        accepted.push({
          id: uid(),
          file: f,
          name: f.name,
          size: f.size,
          typeId,
          password: '',
          status: 'pending',
          error: '',
          progress: 0,
          progressMessage: '',
          frontCanvas: null,
          backCanvas: null,
          sourceCanvas: null,
          sourceWidth: 0,
          sourceHeight: 0,
          frontRect: null,
          backRect: null,
          recognition: null,
          cropValidation: null,
          templateUsed: null,
          method: '',
          showAdjust: false,
          templates: [],
          templatesLoaded: false,
          templateId: '',
          templateSelectionTouched: false,
          debugCanvas: null,
        })
      } catch (err) {
        errors.push(`${f.name}: ${getProcessingErrorMessage(err, 'Invalid file.')}`)
      }
    }
    if (accepted.length === 0) {
      if (errors.length) setGlobalError(errors.join(' '))
      return
    }

    let toAdd = []
    setItems(prev => {
      const remaining = MAX_CARDS - prev.length
      toAdd = accepted.slice(0, Math.max(0, remaining))
      if (accepted.length > remaining) {
        errors.push(`Only ${MAX_CARDS} cards can be added at once.`)
      }
      return [...prev, ...toAdd]
    })
    setGlobalError(errors.length ? errors.join(' ') : '')
    setSheetPages([])
    setSheetMeta(m => ({ ...m, pageCount: 0, warning: '' }))

    // load templates for added items
    for (const item of toAdd) {
      const patched = await attachTemplatesToItem(item, item.typeId, false)
      setItems(prev => prev.map(x => x.id === item.id ? { ...x, templates: patched.templates, templatesLoaded: true, templateId: patched.templateId } : x))
    }
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    addFiles(e.dataTransfer.files)
  }

  const removeItem = (id) => {
    setItems(prev => prev.filter(x => x.id !== id))
    setSheetPages([])
  }

  const moveItem = (id, dir) => {
    setItems(prev => {
      const idx = prev.findIndex(x => x.id === id)
      if (idx < 0) return prev
      const j = idx + dir
      if (j < 0 || j >= prev.length) return prev
      const next = prev.slice()
      const [it] = next.splice(idx, 1)
      next.splice(j, 0, it)
      return next
    })
    setSheetPages([])
  }

  const updateItem = (id, patch) => {
    setItems(prev => prev.map(x => x.id === id ? { ...x, ...patch } : x))
  }

  const clearAll = () => {
    setItems([])
    setSheetPages([])
    setSheetMeta({ layout: layoutMode, pageCount: 0, warning: '' })
    setGlobalError('')
    setStep(1)
    setProcessing(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const goToReview = async () => {
    if (items.length === 0) {
      setGlobalError('Please upload at least 1 card file.')
      return
    }
    setGlobalError('')
    // ensure templates loaded
    const current = itemsRef.current
    for (const it of current) {
      if (!it.templatesLoaded) {
        const patched = await attachTemplatesToItem(it, it.typeId, true)
        updateItem(it.id, { templates: patched.templates, templatesLoaded: true, templateId: patched.templateId })
      }
    }
    setStep(2)
  }

  const handleTypeChange = async (id, typeId) => {
    updateItem(id, { typeId, templatesLoaded: false, error: '', status: 'pending', templateSelectionTouched: false })
    const item = itemsRef.current.find(x => x.id === id) || { templateId: '' }
    const patched = await attachTemplatesToItem(item, typeId, false)
    updateItem(id, { typeId, templates: patched.templates, templatesLoaded: true, templateId: patched.templateId, templateSelectionTouched: false })
  }

  const handleTemplateChange = (id, templateId) => {
    updateItem(id, { templateId, templateSelectionTouched: true })
  }

  const handleReplaceClick = (id) => {
    setReplaceTargetId(id)
    replaceInputRef.current?.click()
  }

  const handleReplaceFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    const id = replaceTargetId
    setReplaceTargetId(null)
    if (!f || !id) return
    try {
      await validateUploadFile(f)
    } catch (err) {
      setGlobalError(`${f.name}: ${getProcessingErrorMessage(err, 'Invalid file.')}`)
      return
    }
    const typeId = guessCardType(f.name)
    const patched = await attachTemplatesToItem({ templateId: '' }, typeId, false)
    setItems(prev => prev.map(x => x.id === id ? {
      ...x,
      file: f,
      name: f.name,
      size: f.size,
      typeId,
      password: '',
      status: 'pending',
      error: '',
      progress: 0,
      progressMessage: '',
      frontCanvas: null,
      backCanvas: null,
      sourceCanvas: null,
      sourceWidth: 0,
      sourceHeight: 0,
      frontRect: null,
      backRect: null,
      recognition: null,
      cropValidation: null,
      templateUsed: null,
      method: '',
      showAdjust: false,
      debugCanvas: null,
      templates: patched.templates,
      templatesLoaded: true,
      templateId: patched.templateId,
      templateSelectionTouched: false,
    } : x))
    setSheetPages([])
  }

  const resolveTemplateForItem = async (item) => {
    // Prefer the user's selected template if it exists
    let templates = item.templates
    if (!item.templatesLoaded || !Array.isArray(templates)) {
      templates = await loadTemplatesForCategory(item.typeId)
    }
    const selected = item.templateId ? (templates || []).find(t => t.id === item.templateId) : null
    if (selected) return { template: selected, templates: templates || [], missing: false }

    // If user didn't pick but templates exist, choose active/verified/first
    if (templates && templates.length > 0) {
      const fallback = templates.find(t => t.status === 'active') || templates.find(t => t.status === 'verified') || templates[0]
      return { template: fallback || null, templates, missing: !fallback }
    }

    // legacy fallback: try active templates endpoint
    try {
      const activeTemplates = await fetchActiveTemplates()
      const t = (activeTemplates || []).find(x => x.category === item.typeId && x.status === 'active') || null
      return { template: t, templates: templates || [], missing: !t }
    } catch {
      return { template: null, templates: templates || [], missing: true }
    }
  }

  const processOne = async (id, { silentSheet = false } = {}) => {
    const item = itemsRef.current.find(x => x.id === id)
    if (!item || !item.file) return { ok: false, reason: 'missing' }
    if (processing) return { ok: false, reason: 'busy' }

    setProcessing(true)
    setGlobalError('')
    updateItem(id, { status: 'processing', error: '', progress: 1, progressMessage: 'Starting...' })
    try {
      const { template, templates } = await resolveTemplateForItem(item)
      if (templates && templates.length) {
        updateItem(id, { templates, templatesLoaded: true, templateId: item.templateId || template?.id || '' })
      }

      // Safety: require an admin template for PAN/Voter (and for all categories when the template system is the source of truth)
      if (!template && (item.typeId === 'pan' || item.typeId === 'voter')) {
        throw new Error('Document layout not verified. Please select another available template or request administrator review.')
      }

      const res = await processCardFile(item.file, {
        password: item.password,
        cardType: item.typeId,
        scale: 4,
        adminTemplate: template,
        onProgress: (p) => {
          updateItem(id, { status: 'processing', progress: p?.percent || 0, progressMessage: p?.message || 'Processing...' })
        },
      })

      let debugCanvas = null
      if (debugMode) {
        try {
          debugCanvas = drawDebugOverlay(res.sourceCanvas, {
            metadata: res.metadata, frontRect: res.frontRect, backRect: res.backRect,
            label: `NETCAFE debug • ${CARD_TYPE_MAP[item.typeId]?.shortName || item.typeId} • ${res.method}`,
            extraLines: [`file: ${item.file?.name || item.name || ''}`],
            cropValidation: res.cropValidation || null, templateUsed: res.templateUsed || null, recognition: res.recognition || null,
          })
        } catch (e) { console.warn('Debug overlay failed:', e) }
      }

      updateItem(id, {
        status: 'done',
        error: '',
        progress: 100,
        progressMessage: 'Done',
        frontCanvas: res.frontCanvas,
        backCanvas: res.backCanvas,
        sourceCanvas: res.sourceCanvas,
        sourceWidth: res.width,
        sourceHeight: res.height,
        frontRect: res.frontRect,
        backRect: res.backRect,
        recognition: res.recognition || null,
        cropValidation: res.cropValidation || null,
        templateUsed: res.templateUsed || template || null,
        method: res.method || '',
        debugCanvas,
        showAdjust: false,
      })

      setProcessing(false)
      if (!silentSheet) setSheetPages([])
      return { ok: true }
    } catch (err) {
      console.error('Card processing error:', err)
      if (isPasswordError(err)) {
        const msg = isPasswordIncorrect(err)
          ? 'Incorrect password. Please check and try again.'
          : 'Password required for this PDF. Please enter the password.'
        updateItem(id, { status: 'needs-password', error: msg, progress: 0, progressMessage: '' })
      } else {
        updateItem(id, { status: 'error', error: getProcessingErrorMessage(err, 'Could not process this file. Try a clearer PDF/image or re-download the original PDF.'), progress: 0, progressMessage: '' })
      }
      setProcessing(false)
      return { ok: false, error: err }
    }
  }

  const processAll = async () => {
    if (items.length === 0) return
    setProcessing(true)
    setGlobalError('')
    setSheetPages([])
    setSheetMeta(m => ({ ...m, pageCount: 0, warning: '' }))

    // snapshot ids in order
    const ids = itemsRef.current.map(x => x.id)
    // local working copy to track results (state updates are async)
    const working = new Map(itemsRef.current.map(x => [x.id, { ...x }]))
    let okCount = 0
    let pwCount = 0
    let errCount = 0

    for (const id of ids) {
      const item = working.get(id)
      if (!item) continue
      const patchLocal = (patch) => { const cur = working.get(id) || {}; const next = { ...cur, ...patch }; working.set(id, next); updateItem(id, patch); }

      patchLocal({ status: 'processing', error: '', progress: 0, progressMessage: 'Queued...' })

      // resolve template
      let template = null
      let templates = item.templates
      try {
        const resolved = await resolveTemplateForItem(item)
        template = resolved.template
        templates = resolved.templates
        if (templates && templates.length) {
          const chosenId = item.templateId || template?.id || ''
          patchLocal({ templates, templatesLoaded: true, templateId: chosenId })
        }
      } catch { /* ignore */ }

      // Safety for PAN/Voter
      if (!template && (item.typeId === 'pan' || item.typeId === 'voter')) {
        patchLocal({ status: 'error', error: 'Document layout not verified. Please select another available template or request administrator review.', progress: 0, progressMessage: '' })
        errCount++
        continue
      }

      try {
        patchLocal({ status: 'processing', error: '', progress: 1, progressMessage: 'Starting...' })
        const res = await processCardFile(item.file, {
          password: item.password,
          cardType: item.typeId,
          scale: 4,
          adminTemplate: template,
          onProgress: (p) => {
            patchLocal({ status: 'processing', progress: p?.percent || 0, progressMessage: p?.message || 'Processing...' })
          },
        })

        let debugCanvas = null
        if (debugMode) {
          try {
            debugCanvas = drawDebugOverlay(res.sourceCanvas, {
              metadata: res.metadata, frontRect: res.frontRect, backRect: res.backRect,
              label: `NETCAFE debug • ${CARD_TYPE_MAP[item.typeId]?.shortName || item.typeId} • ${res.method}`,
              extraLines: [`file: ${item.file?.name || item.name || ''}`],
              cropValidation: res.cropValidation || null, templateUsed: res.templateUsed || null, recognition: res.recognition || null,
            })
          } catch (e) { console.warn('Debug overlay failed:', e) }
        }

        patchLocal({
          status: 'done',
          error: '',
          progress: 100,
          progressMessage: 'Done',
          frontCanvas: res.frontCanvas,
          backCanvas: res.backCanvas,
          sourceCanvas: res.sourceCanvas,
          sourceWidth: res.width,
          sourceHeight: res.height,
          frontRect: res.frontRect,
          backRect: res.backRect,
          recognition: res.recognition || null,
          cropValidation: res.cropValidation || null,
          templateUsed: res.templateUsed || template || null,
          method: res.method || '',
          debugCanvas,
          showAdjust: false,
        })
        okCount++
      } catch (err) {
        console.error('Card processing error:', err)
        if (isPasswordError(err)) {
          const msg = isPasswordIncorrect(err)
            ? 'Incorrect password. Please check and try again.'
            : 'Password required for this PDF. Please enter the password.'
          patchLocal({ status: 'needs-password', error: msg, progress: 0, progressMessage: '' })
          pwCount++
        } else {
          patchLocal({ status: 'error', error: getProcessingErrorMessage(err, 'Could not process this file. Try a clearer PDF/image or re-download the original PDF.'), progress: 0, progressMessage: '' })
          errCount++
        }
      }
      // yield to UI
      await new Promise((r) => setTimeout(r, 0))
    }

    setProcessing(false)

    // Build sheet from successful items (preserve order) using local working copy
    const doneItems = ids.map(id => working.get(id)).filter(x => x && x.status === 'done' && x.frontCanvas)
    if (doneItems.length === 0) {
      setGlobalError('No cards could be processed yet. Fix the highlighted files (password/template/error) and try again.')
      return
    }

    const composed = composeA4MultiPages(doneItems.map(x => ({
      frontCanvas: x.frontCanvas,
      backCanvas: x.backCanvas,
      label: CARD_TYPE_MAP[x.typeId]?.shortName || 'Card',
      widthMm: x.templateUsed?.output?.widthMm || 85.6,
      heightMm: x.templateUsed?.output?.heightMm || 53.98,
    })), { layout: layoutMode })

    setSheetPages(composed.pages)
    setSheetMeta({ layout: composed.layout, pageCount: composed.pageCount, warning: composed.warning || '' })

    if (pwCount > 0 || errCount > 0) {
      setGlobalError(`Processed ${okCount} card(s). ${pwCount ? `${pwCount} need password. ` : ''}${errCount ? `${errCount} failed. ` : ''}You can fix/reprocess them and regenerate the sheet.`)
      // Stay on step 2 so user can fix issues, but sheet is ready for done items
    } else {
      setGlobalError('')
      setStep(3)
    }
  }

  const generateSheetFromDone = () => {
    const doneItems = itemsRef.current.filter(x => x.status === 'done' && x.frontCanvas)
    if (doneItems.length === 0) {
      setGlobalError('No completed cards to place on the sheet yet.')
      return
    }
    const composed = composeA4MultiPages(doneItems.map(x => ({
      frontCanvas: x.frontCanvas,
      backCanvas: x.backCanvas,
      label: CARD_TYPE_MAP[x.typeId]?.shortName || 'Card',
      widthMm: x.templateUsed?.output?.widthMm || 85.6,
      heightMm: x.templateUsed?.output?.heightMm || 53.98,
    })), { layout: layoutMode })
    setSheetPages(composed.pages)
    setSheetMeta({ layout: composed.layout, pageCount: composed.pageCount, warning: composed.warning || '' })
    setStep(3)
  }

  const doneItems = items.filter(x => x.status === 'done' && x.frontCanvas)
  const doneCount = doneItems.length
  const hasIssues = items.some(x => x.status === 'needs-password' || x.status === 'error')
  const anyProcessing = processing || items.some(x => x.status === 'processing')

  const doPrint = () => {
    if (!sheetPages.length) return
    // print first page; for multi-page we print by opening a window with all pages
    if (sheetPages.length === 1) {
      printCanvas(sheetPages[0], '5-in-1 Card Sheet - NETCAFE')
      return
    }
    // Multi-page print
    const win = window.open('', '_blank', 'width=900,height=700')
    if (!win) { printCanvas(sheetPages[0], '5-in-1 Card Sheet - NETCAFE'); return }
    const imgs = sheetPages.map((c, i) => `<div class="page"><img src="${c.toDataURL('image/png')}" alt="Page ${i+1}" /></div>`).join('\n')
    win.document.write(`<!DOCTYPE html><html><head><title>5-in-1 Card Sheet - NETCAFE</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  img { width: 210mm; height: 297mm; display: block; }
</style></head><body>${imgs}<script>window.onload=function(){setTimeout(function(){window.print();},300)};</script></body></html>`)
    win.document.close()
  }

  const doDownloadPng = async () => {
    if (!sheetPages.length) return
    if (sheetPages.length === 1) {
      downloadCanvas(sheetPages[0], (fileName || `NetCafe_Batch_IDs_${todayStr()}`) + '.png', 'image/png')
      return
    }
    // multiple pages -> download as zip of PNGs
    setExporting('png')
    try {
      const zipItems = sheetPages.map((c, i) => ({ name: `${fileName || 'NetCafe_Batch_IDs'}-page-${i+1}.png`, canvas: c }))
      await downloadZip(zipItems, (fileName || `NetCafe_Batch_IDs_${todayStr()}`) + '-png-pages')
    } catch (e) {
      console.error('PNG export failed', e); alert(e?.message || 'PNG export failed.')
    } finally { setExporting('') }
  }

  const doDownloadPdf = async () => {
    if (!sheetPages.length) return
    setExporting('pdf')
    try {
      await downloadMultiPageA4Pdf(sheetPages, (fileName || `NetCafe_Batch_IDs_${todayStr()}`), { title: 'ID Cards A4 Print Sheet' })
    } catch (e) {
      console.error('PDF export failed', e); alert(e?.message || 'PDF export failed.')
    } finally { setExporting('') }
  }

  const doDownloadZip = async () => {
    const done = itemsRef.current.filter(x => x.status === 'done')
    if (done.length === 0 && !sheetPages.length) return
    setExporting('zip')
    try {
      const zipItems = []
      sheetPages.forEach((c, i) => {
        const name = sheetPages.length === 1 ? `${fileName || 'NetCafe_Batch_IDs'}-a4-sheet.png` : `${fileName || 'NetCafe_Batch_IDs'}-page-${i+1}.png`
        zipItems.push({ name, canvas: c })
      })
      done.forEach((it, i) => {
        const base = `${String(i+1).padStart(2,'0')}-${fileBaseName(it.name || CARD_TYPE_MAP[it.typeId]?.shortName || 'card')}`
        if (it.frontCanvas) zipItems.push({ name: `${base}-front.png`, canvas: it.frontCanvas })
        if (it.backCanvas && it.backRect) zipItems.push({ name: `${base}-back.png`, canvas: it.backCanvas })
      })
      await downloadZip(zipItems, (fileName || `NetCafe_Batch_IDs_${todayStr()}`))
    } catch (e) {
      console.error('ZIP export failed', e); alert(e?.message || 'ZIP export failed.')
    } finally { setExporting('') }
  }

  const doDownloadAllFronts = async () => {
    const done = itemsRef.current.filter(x => x.status === 'done' && x.frontCanvas)
    if (done.length === 0) return
    setExporting('fronts')
    try {
      const zipItems = done.map((it, i) => ({ name: `${String(i+1).padStart(2,'0')}-${fileBaseName(it.name || CARD_TYPE_MAP[it.typeId]?.shortName || 'card')}-front.png`, canvas: it.frontCanvas }))
      if (zipItems.length === 1) downloadCanvas(zipItems[0].canvas, zipItems[0].name, 'image/png')
      else await downloadZip(zipItems, (fileName || `NetCafe_Batch_IDs_${todayStr()}`) + '-fronts')
    } catch (e) { console.error(e); alert(e?.message || 'Download failed.') }
    finally { setExporting('') }
  }

  const doDownloadAllBacks = async () => {
    const done = itemsRef.current.filter(x => x.status === 'done' && x.backCanvas && x.backRect)
    if (done.length === 0) { alert('No back-side images available (some documents may be single-sided).'); return }
    setExporting('backs')
    try {
      const zipItems = done.map((it, i) => ({ name: `${String(i+1).padStart(2,'0')}-${fileBaseName(it.name || CARD_TYPE_MAP[it.typeId]?.shortName || 'card')}-back.png`, canvas: it.backCanvas }))
      if (zipItems.length === 1) downloadCanvas(zipItems[0].canvas, zipItems[0].name, 'image/png')
      else await downloadZip(zipItems, (fileName || `NetCafe_Batch_IDs_${todayStr()}`) + '-backs')
    } catch (e) { console.error(e); alert(e?.message || 'Download failed.') }
    finally { setExporting('') }
  }

  const toggleAdjust = (id) => updateItem(id, { showAdjust: !itemsRef.current.find(x => x.id === id)?.showAdjust })

  const applyManualAdjust = (id, adj) => {
    const item = itemsRef.current.find(x => x.id === id)
    if (!item) return
    updateItem(id, {
      frontCanvas: adj.frontCanvas,
      backCanvas: adj.backCanvas,
      frontRect: adj.frontRect,
      backRect: adj.backRect,
      method: adj.method || 'manual-adjust',
      showAdjust: false,
      cropValidation: { ...(item.cropValidation || {}), warnings: [...(item.cropValidation?.warnings || []), 'Manual adjustment applied by operator.'] },
    })
    setSheetPages([]) // invalidate sheet
  }

  const layoutOptions = [
    { id: 'side-by-side', label: 'Front + back side-by-side' },
    { id: 'stacked', label: 'Front + back stacked' },
    { id: 'auto', label: 'Auto (most space-efficient)' },
  ]

  const renderSlot = (index) => {
    const item = items[index]
    return (
      <div className={`batch-slot ${item ? 'filled' : 'empty'} ${item?.status ? `st-${item.status}` : ''}`} key={item?.id || `slot-${index}`}>
        <div className="batch-slot-head">
          <div className="batch-slot-num">Document {index + 1}</div>
          {item ? (
            <div className="batch-slot-actions">
              <button className="link-btn" onClick={() => handleReplaceClick(item.id)} disabled={anyProcessing}>Replace</button>
              <button className="link-btn danger" onClick={() => removeItem(item.id)} disabled={anyProcessing}>Remove</button>
            </div>
          ) : (
            <div className="batch-slot-actions">
              <button className="link-btn" onClick={() => inputRef.current?.click()} disabled={items.length >= MAX_CARDS || anyProcessing}>Upload</button>
            </div>
          )}
        </div>
        {item ? (
          <div className="batch-slot-body">
            <p className="upload-item-name" title={item.name}>{item.name}</p>
            <p className="upload-item-meta">{formatBytes(item.size || item.file?.size)} • {item.file?.type || (item.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image')} • {CARD_TYPE_MAP[item.typeId]?.shortName || 'Card'}</p>
            <div className="batch-slot-row">
              <label className="mini-label" style={{margin:0}}>Document type</label>
              <select className="mini-select" value={item.typeId} onChange={(e) => handleTypeChange(item.id, e.target.value)} disabled={anyProcessing}>
                {CARD_TYPES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="batch-slot-status">
              <span className={`status-pill status-${item.status}`}>{statusLabel(item)}</span>
              {item.error && <span className="batch-slot-error">{item.error}</span>}
            </div>
          </div>
        ) : (
          <div className="batch-slot-empty" onClick={() => !anyProcessing && inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e)=>{if(e.key==='Enter'||e.key===' ') {e.preventDefault(); inputRef.current?.click()}}}>
            <span className="batch-slot-empty-plus">+</span>
            <span>Upload PDF / JPG / PNG</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="tool-page">
      <section className="tool-hero">
        <div className="container tool-hero-inner">
          <div className="tool-breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <span>5 in 1 Card</span>
          </div>
          <div className="tool-hero-badge-row">
            <span className="pill">Batch Print</span>
            <span className="pill pill-muted">1 to 5 Documents</span>
          </div>
          <h1 className="tool-title">5-in-1 Smart Batch ID Maker</h1>
          <p className="tool-lead">
            Upload up to 5 different ID documents (mixed categories), select the correct template per file, process each independently, and generate a print-ready A4 sheet (PDF/PNG) with correct physical card sizes.
          </p>
          <div className="tool-hero-meta">
            <span className="tool-meta-chip"><span className="meta-dot"></span>Up to 5 documents (mixed types)</span>
            <span className="tool-meta-chip"><span className="meta-dot"></span>Per-file template &amp; password</span>
            <span className="tool-meta-chip"><span className="meta-dot"></span>A4 300 DPI • multi-page if needed</span>
          </div>
        </div>
      </section>

      <section className="tool-workspace">
        <div className="container">
          <div className="multi-steps-bar">
            <button className={`multi-step-pill ${step === 1 ? 'active' : ''} ${step > 1 ? 'done' : ''}`} onClick={() => !anyProcessing && setStep(1)}>
              <span className="multi-step-num">1</span> Upload Documents
            </button>
            <span className="multi-step-line" aria-hidden="true"></span>
            <button className={`multi-step-pill ${step === 2 ? 'active' : ''} ${step > 2 ? 'done' : ''}`} onClick={() => !anyProcessing && items.length > 0 && goToReview()}>
              <span className="multi-step-num">2</span> Review, Templates &amp; Process
            </button>
            <span className="multi-step-line" aria-hidden="true"></span>
            <button className={`multi-step-pill ${step === 3 ? 'active' : ''}`} onClick={() => !anyProcessing && sheetPages.length > 0 && setStep(3)}>
              <span className="multi-step-num">3</span> A4 Sheet &amp; Export
            </button>
          </div>

          <input ref={inputRef} type="file" accept=".pdf,image/*,.jpg,.jpeg,.png,.webp" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          <input ref={replaceInputRef} type="file" accept=".pdf,image/*,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={handleReplaceFile} />

          {/* STEP 1 */}
          {step === 1 && (
            <div className="workspace-card">
              <div className="workspace-card-head">
                <div>
                  <p className="workspace-step">Step 1</p>
                  <h2 className="workspace-title">Upload 1 to 5 documents (PDF or images)</h2>
                  <p className="workspace-sub">Each slot can be a different ID type. Mix Aadhaar, PAN, Voter, DL, etc. in one batch. Files stay in your browser.</p>
                </div>
                <div className="workspace-head-aside">
                  <span className="pill pill-muted">{items.length} / {MAX_CARDS} Documents</span>
                </div>
              </div>
              <div className="workspace-body">
                <div
                  className={`dropzone ${dragOver ? 'dragover' : ''} ${items.length > 0 ? 'has-file' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
                  role="button"
                  tabIndex={0}
                >
                  <div className="dropzone-icon"><UploadIcon /></div>
                  <p className="dropzone-title">Drag &amp; drop ID documents here</p>
                  <p className="dropzone-sub">PDF, JPG, JPEG, PNG. Up to 5 files. Different document types in any order.</p>
                  <span className="btn btn-primary btn-sm dropzone-btn">Choose Files (Max 5)</span>
                </div>

                <div className="batch-slots-grid">
                  {[0,1,2,3,4].map(renderSlot)}
                </div>

                {globalError && <div className="error-box" style={{marginTop: 18}}>{globalError}</div>}

                <div className="workspace-actions">
                  <button className="btn btn-primary" onClick={goToReview} disabled={items.length === 0}>
                    Next: Review, Templates &amp; Passwords
                  </button>
                  {items.length > 0 && items.length < MAX_CARDS && (
                    <button className="btn btn-outline" onClick={() => inputRef.current?.click()}>Add More Files</button>
                  )}
                  {items.length > 0 && <button className="btn btn-ghost" onClick={clearAll}>Clear all</button>}
                </div>

                <div className="workspace-notes">
                  <div className="note-item"><CheckIcon /> <span>Per-file document type, template, and password (independent).</span></div>
                  <div className="note-item"><CheckIcon /> <span>Auto-detects type from filename; you can change it.</span></div>
                  <div className="note-item"><CheckIcon /> <span>Files stay in your browser — nothing is uploaded to a server.</span></div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="workspace-card">
              <div className="workspace-card-head">
                <div>
                  <p className="workspace-step">Step 2</p>
                  <h2 className="workspace-title">Review, select templates, and process</h2>
                  <p className="workspace-sub">Each document is processed independently. Set the correct type/template/password per file, then process. One failed file will not break others.</p>
                </div>
                <div className="workspace-head-aside">
                  <span className="pill pill-muted">{doneCount}/{items.length} Ready</span>
                </div>
              </div>
              <div className="workspace-body">
                <div className="batch-layout-row">
                  <label className="mini-label" style={{margin:0}}>A4 layout</label>
                  <select className="mini-select" value={layoutMode} onChange={(e)=>setLayoutMode(e.target.value)} disabled={anyProcessing}>
                    {layoutOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                  <span className="batch-layout-hint">Multi-page is used automatically if cards don't fit at correct physical size.</span>
                </div>

                <div className="review-list">
                  {items.map((item, idx) => (
                    <div className={`review-item ${item.status === 'needs-password' ? 'needs-password' : ''} ${item.status === 'error' ? 'has-error' : ''} ${item.status === 'done' ? 'is-done' : ''}`} key={item.id}>
                      <div className="review-item-top">
                        <div className="upload-item-index">{idx + 1}</div>
                        <div className="review-item-main">
                          <p className="upload-item-name">{item.name}</p>
                          <p className="upload-item-meta">
                            {formatBytes(item.size || item.file?.size)} • {item.file?.type || (item.name?.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Image')}
                            {item.status === 'done' && <span className="status-ok"> • Completed</span>}
                            {item.status === 'processing' && <span className="status-warn"> • {item.progressMessage || 'Processing…'} {item.progress ? `(${item.progress}%)` : ''}</span>}
                            {item.status === 'needs-password' && <span className="status-warn"> • Password required</span>}
                            {item.status === 'error' && <span className="status-err"> • Failed</span>}
                          </p>
                        </div>
                        <div className="review-actions">
                          <button className="icon-remove" title="Move up" onClick={() => moveItem(item.id, -1)} disabled={anyProcessing || idx===0}>↑</button>
                          <button className="icon-remove" title="Move down" onClick={() => moveItem(item.id, 1)} disabled={anyProcessing || idx===items.length-1}>↓</button>
                          <button className="icon-remove" title="Replace file" onClick={() => handleReplaceClick(item.id)} disabled={anyProcessing}>↻</button>
                          <button className="icon-remove" title="Remove" onClick={() => removeItem(item.id)} disabled={anyProcessing}><XIcon /></button>
                        </div>
                      </div>

                      <div className="review-grid">
                        <div>
                          <label className="mini-label">Document type</label>
                          <select className="mini-select" value={item.typeId} onChange={(e) => handleTypeChange(item.id, e.target.value)} disabled={anyProcessing}>
                            {CARD_TYPES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="mini-label">Template (admin-calibrated)</label>
                          <select className="mini-select" value={item.templateId} onChange={(e) => handleTemplateChange(item.id, e.target.value)} disabled={anyProcessing || !item.templatesLoaded}>
                            {!item.templatesLoaded && <option value="">Loading templates…</option>}
                            {item.templatesLoaded && item.templates.length === 0 && <option value="">No approved template found</option>}
                            {item.templates.map(tpl => (
                              <option key={tpl.id} value={tpl.id}>
                                {(tpl.name || tpl.version || tpl.id)}{tpl.issuer ? ` — ${tpl.issuer}` : ''}{tpl.status === 'active' ? ' (Active)' : ` (${tpl.status})`}
                              </option>
                            ))}
                          </select>
                          {item.templatesLoaded && item.templates.length === 0 && (item.typeId === 'pan' || item.typeId === 'voter') && (
                            <p className="form-error" style={{marginTop:8}}>Document layout not verified. Please select another available template or request administrator review.</p>
                          )}
                        </div>
                        <div>
                          <label className="mini-label">PDF password (only if needed)</label>
                          <input
                            type="text"
                            className="text-input text-input-sm"
                            placeholder={CARD_TYPE_MAP[item.typeId]?.passwordHint ? 'Enter password if PDF is locked' : 'Leave blank if not password-protected'}
                            value={item.password}
                            onChange={(e) => updateItem(item.id, { password: e.target.value, error: item.status === 'needs-password' ? '' : item.error, status: item.status === 'needs-password' ? 'pending' : item.status })}
                          />
                          {CARD_TYPE_MAP[item.typeId]?.passwordHint && <p className="password-hint">{CARD_TYPE_MAP[item.typeId].passwordHint}</p>}
                        </div>
                      </div>

                      {item.status === 'processing' && (
                        <div className="progress-box" style={{marginTop:12}} aria-live="polite">
                          <div className="progress-bar-track"><div className="progress-bar-fill" style={{width: `${Math.max(4, item.progress || 0)}%`}} /></div>
                          <p className="progress-text">{item.progressMessage || 'Processing'} {item.progress ? `(${item.progress}%)` : ''}</p>
                        </div>
                      )}

                      {item.error && <p className="form-error" style={{marginTop: 10}}>{item.error}</p>}

                      {item.recognition && (
                        <div className="rec-mini" style={{marginTop:10}}>
                          <span className={`rec-mini-badge ${item.recognition.detected ? 'ok' : 'warn'}`}>
                            {item.recognition.detected ? 'Recognized' : 'Needs review'}
                          </span>
                          <span className="rec-mini-text">
                            {item.recognition.message || ''}
                            {item.templateUsed?.name ? ` • Template: ${item.templateUsed.name}` : ''}
                          </span>
                        </div>
                      )}

                      {item.status === 'done' && (
                        <div className="batch-preview-row">
                          <div className="batch-preview-card">
                            <div className="batch-preview-label">Front</div>
                            {item.frontCanvas ? <img src={item.frontCanvas.toDataURL('image/png')} alt="Front preview" /> : <div className="individual-empty">No front</div>}
                          </div>
                          <div className="batch-preview-card">
                            <div className="batch-preview-label">Back</div>
                            {item.backCanvas && item.backRect ? <img src={item.backCanvas.toDataURL('image/png')} alt="Back preview" /> : <div className="individual-empty">No back side — single-sided document.</div>}
                          </div>
                          <div className="batch-preview-meta">
                            <div><strong>Type:</strong> {CARD_TYPE_MAP[item.typeId]?.name || item.typeId}</div>
                            <div><strong>Template:</strong> {item.templateUsed?.name || item.templateUsed?.id || '—'}</div>
                            {item.templateUsed?.issuer && <div><strong>Issuer:</strong> {item.templateUsed.issuer}</div>}
                            {item.templateUsed?.version && <div><strong>Version:</strong> {String(item.templateUsed.version)}</div>}
                            <div><strong>Method:</strong> {item.method || '—'}</div>
                            {item.recognition?.confidence != null && <div><strong>Confidence:</strong> {Math.round((item.recognition.confidence || 0) * 100)}%</div>}
                            {item.cropValidation?.warnings?.length > 0 && <div className="status-warn"><strong>Warnings:</strong> {item.cropValidation.warnings.join(' ')}</div>}
                          </div>
                        </div>
                      )}

                      <div className="batch-item-actions">
                        <button className="btn btn-outline btn-sm" onClick={() => processOne(item.id)} disabled={anyProcessing}>{item.status === 'done' ? 'Reprocess' : (item.status === 'needs-password' ? 'Retry unlock & process' : 'Process this file')}</button>
                        {item.status === 'done' && item.sourceCanvas && (
                          <button className="btn btn-ghost btn-sm" onClick={() => toggleAdjust(item.id)} disabled={anyProcessing}>{item.showAdjust ? 'Hide crop adjust' : 'Adjust crop'}</button>
                        )}
                        <button className="btn btn-ghost btn-sm" onClick={() => handleReplaceClick(item.id)} disabled={anyProcessing}>Replace file</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => removeItem(item.id)} disabled={anyProcessing}>Remove</button>
                      </div>

                      {item.showAdjust && item.sourceCanvas && (
                        <ManualCropAdjuster
                          sourceCanvas={item.sourceCanvas}
                          sourceWidth={item.sourceWidth}
                          sourceHeight={item.sourceHeight}
                          frontRect={item.frontRect}
                          backRect={item.backRect}
                          cardType={item.typeId}
                          templateUsed={item.templateUsed}
                          onResetAuto={() => processOne(item.id)}
                          onApply={(adj) => applyManualAdjust(item.id, adj)}
                        />
                      )}
                    </div>
                  ))}
                </div>

                {globalError && <div className="error-box" style={{marginTop: 18}}>{globalError}</div>}

                {sheetPages.length > 0 && (
                  <div className="notice-box" style={{marginTop:16, padding:'12px 14px', border:'1px solid #bfdbfe', background:'#eff6ff', borderRadius:10, color:'#1e3a8a'}}>
                    <strong>A4 sheet ready ({sheetMeta.pageCount} page{sheetMeta.pageCount === 1 ? '' : 's'}, {sheetMeta.layout}).</strong>{' '}
                    {sheetMeta.warning ? sheetMeta.warning + ' ' : ''}
                    <button className="link-btn" onClick={() => setStep(3)} style={{marginLeft:8}}>Open A4 preview &amp; export</button>
                  </div>
                )}

                <div className="workspace-actions">
                  <button className="btn btn-primary" onClick={processAll} disabled={anyProcessing || items.length === 0}>
                    {anyProcessing ? <><Spinner /> Processing…</> : (hasIssues ? 'Process / Retry All' : 'Process All & Generate A4 Sheet')}
                  </button>
                  {doneCount > 0 && (
                    <button className="btn btn-outline" onClick={generateSheetFromDone} disabled={anyProcessing}>
                      Generate Sheet from Ready Cards ({doneCount})
                    </button>
                  )}
                  <button className="btn btn-outline" onClick={() => setStep(1)} disabled={anyProcessing}>Back to Upload</button>
                  {items.length < MAX_CARDS && <button className="btn btn-ghost" onClick={() => { setStep(1); setTimeout(() => inputRef.current?.click(), 100) }} disabled={anyProcessing}>Add more files</button>}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: RESULT */}
          {step === 3 && sheetPages.length > 0 && (
            <div className="result-card">
              <div className="result-head">
                <div>
                  <p className="workspace-step">Ready</p>
                  <h2 className="workspace-title">Your multi-card A4 print sheet is ready</h2>
                  <p className="workspace-sub">{doneCount} card{doneCount === 1 ? '' : 's'} arranged on {sheetPages.length} A4 page{sheetPages.length === 1 ? '' : 's'} ({sheetMeta.layout}). Physical card size preserved (no stretching).</p>
                </div>
                <div className="result-head-actions">
                  <button className="btn btn-outline btn-sm" onClick={() => setStep(2)}>Back to Edit</button>
                  <button className="btn btn-ghost btn-sm" onClick={clearAll}>Start over</button>
                </div>
              </div>

              {sheetMeta.warning && <div className="error-box" style={{marginBottom:16}}>{sheetMeta.warning}</div>}

              <div className="result-layout">
                <div className="result-preview">
                  <div className="preview-frame">
                    <div className="preview-frame-head">
                      <span>A4 Layout Preview (300 DPI) — {sheetPages.length} page{sheetPages.length === 1 ? '' : 's'}</span>
                      <span className="pill">Ready to Print</span>
                    </div>
                    <div className="preview-canvas-wrap" style={{display:'grid', gap:12}}>
                      {sheetPages.map((p, i) => (
                        <div key={i}>
                          {sheetPages.length > 1 && <div style={{fontSize:12, fontWeight:700, color:'#475569', margin:'6px 0'}}>Page {i+1}</div>}
                          <img src={p.toDataURL('image/png')} alt={`5-in-1 A4 print layout page ${i+1}`} className="preview-img" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="result-side">
                  <div className="result-panel">
                    <h3 className="result-panel-title">Print & Download</h3>
                    <div className="result-specs">
                      <div className="result-spec"><span>Sheet size</span><strong>A4 (210×297mm)</strong></div>
                      <div className="result-spec"><span>Cards on sheet</span><strong>{doneCount} card{doneCount === 1 ? '' : 's'}</strong></div>
                      <div className="result-spec"><span>Layout</span><strong>{sheetMeta.layout}</strong></div>
                      <div className="result-spec"><span>Pages</span><strong>{sheetPages.length}</strong></div>
                      <div className="result-spec"><span>Resolution</span><strong>300 DPI</strong></div>
                    </div>
                    <div className="file-name-field">
                      <label htmlFor="mc-filename">File name</label>
                      <input id="mc-filename" className="text-input" value={fileName} onChange={(e) => setFileName(e.target.value)} />
                    </div>
                    <div className="result-actions">
                      <button className="btn btn-primary" onClick={doPrint}>Print A4 Sheet</button>
                      <button className="btn btn-outline" onClick={doDownloadPdf} disabled={exporting==='pdf'}>{exporting==='pdf' ? 'Preparing PDF…' : 'Download A4 PDF'}</button>
                      <button className="btn btn-outline" onClick={doDownloadPng} disabled={exporting==='png'}>{exporting==='png' ? 'Preparing PNG…' : (sheetPages.length > 1 ? 'Download A4 PNGs (ZIP)' : 'Download A4 PNG')}</button>
                      <button className="btn btn-outline" onClick={doDownloadZip} disabled={exporting==='zip'}>{exporting==='zip' ? 'Preparing ZIP…' : 'Download ZIP (All Images)'}</button>
                      <button className="btn btn-outline" onClick={doDownloadAllFronts} disabled={exporting==='fronts'}>{exporting==='fronts' ? 'Preparing…' : 'Download Front Images'}</button>
                      <button className="btn btn-outline" onClick={doDownloadAllBacks} disabled={exporting==='backs'}>{exporting==='backs' ? 'Preparing…' : 'Download Back Images'}</button>
                    </div>
                    <p className="print-tip"><strong>Print tip:</strong> Set Scale to 100% (Actual Size), Paper to A4, Margins to None. Turn on Background graphics for best results.</p>
                  </div>

                  <div className="result-panel">
                    <h3 className="result-panel-title">Cards in this sheet</h3>
                    <ul className="sheet-card-list">
                      {items.filter(x => x.status === 'done').map((x, i) => (
                        <li key={x.id}>
                          <span className="sheet-card-num">{i + 1}</span>
                          <span className="sheet-card-name">{CARD_TYPE_MAP[x.typeId]?.name || 'Card'}</span>
                          <span className="sheet-card-ok">Ready</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Info */}
      <section className="tool-info">
        <div className="container tool-info-layout">
          <div className="tool-info-main">
            <p className="section-label">Why use 5-in-1</p>
            <h2 className="section-title" style={{fontSize:'clamp(24px,3.2vw,34px)'}}>Save paper, time, and lamination cost</h2>
            <p className="tool-info-text">
              For CSC operators, cyber cafes, and photo studios, printing ID cards one-by-one wastes A4 photo paper and lamination pouches. The NETCAFE 5-in-1 tool batches up to 5 cards on A4 sheet(s) with precise spacing and correct physical card size.
            </p>
            <p className="tool-info-text">
              Mix and match any supported card type in one batch — for example 1 Aadhaar + 1 PAN + 1 Voter ID + 1 Ayushman + 1 e-Shram. Each card is processed independently using its selected admin template.
            </p>
            <div className="tool-info-grid">
              <div className="info-block">
                <h3>Mix any 14 card types</h3>
                <p>Combine Aadhaar, PAN, Voter, DL, Ayushman, ABHA, e-Shram, Labour, Kisan, APAAR, UAN, UDID, PMJAY, and 10 Lakh cards in one batch.</p>
              </div>
              <div className="info-block">
                <h3>Per-file template &amp; password</h3>
                <p>Each file has its own document type, admin template selection, and PDF password handling.</p>
              </div>
              <div className="info-block">
                <h3>Correct physical layout</h3>
                <p>Preserves card aspect ratio and physical size. If cards don't fit on one page, extra A4 pages are added (no distortion).</p>
              </div>
              <div className="info-block">
                <h3>Privacy</h3>
                <p>Files are processed in your browser session. No document passwords/IDs are stored by the admin template system.</p>
              </div>
            </div>
          </div>
          <div className="tool-info-side">
            <div className="side-card">
              <h3 className="side-card-title">5-in-1 layout specs</h3>
              <div className="side-specs">
                <div className="side-spec"><span>Card standard</span><strong>CR80 (ID-1) default</strong></div>
                <div className="side-spec"><span>Card size</span><strong>85.60 × 54.00 mm</strong></div>
                <div className="side-spec"><span>Sheet size</span><strong>A4 (210 × 297 mm)</strong></div>
                <div className="side-spec"><span>Top margin</span><strong>0.35 cm</strong></div>
                <div className="side-spec"><span>Row gap</span><strong>0.40 cm</strong></div>
                <div className="side-spec"><span>Max cards</span><strong>5 (10 sides)</strong></div>
                <div className="side-spec"><span>Resolution</span><strong>300 DPI</strong></div>
              </div>
            </div>
            <div className="side-card">
              <h3 className="side-card-title">Need a single card tool?</h3>
              <ul className="related-list">
                <li><Link to="/aadhaar"><span>Aadhaar Card Crop</span><ArrowIcon /></Link></li>
                <li><Link to="/pan"><span>PAN Card Crop</span><ArrowIcon /></Link></li>
                <li><Link to="/voter"><span>Voter ID (e-EPIC)</span><ArrowIcon /></Link></li>
                <li><Link to="/ayushman"><span>Ayushman Card</span><ArrowIcon /></Link></li>
                <li><Link to="/smart-cropper-online"><span>Smart Cropper Online</span><ArrowIcon /></Link></li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function UploadIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/><path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2"/></svg>
}
function XIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
}
function CheckIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{flexShrink:0}}><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
}
function ArrowIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
}
function Spinner() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{animation:'spin 0.8s linear infinite'}}><circle cx="12" cy="12" r="9" strokeOpacity="0.25"/><path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round"/></svg>
}
