import { Link } from 'react-router-dom'
import { CARD_TYPE_MAP, CARD_TYPES } from '../lib/cardConfig'

const CATEGORY_LABELS = Object.fromEntries(CARD_TYPES.map((c) => [c.id, c.name]))

export default function RecognitionPanel({
  recognition,
  processing = false,
  progressMessage = '',
  userSelectedCategory = null,
  onChooseCategory = null,
  compact = false,
}) {
  if (!recognition && !processing) return null

  const showAnalyzing = processing && !recognition
  const det = recognition || null
  const detectedCategory = det?.category || null
  const detectedName = detectedCategory ? (CATEGORY_LABELS[detectedCategory] || detectedCategory) : null
  const selectedName = userSelectedCategory ? (CATEGORY_LABELS[userSelectedCategory] || userSelectedCategory) : null
  const isMismatch = !!(detectedCategory && userSelectedCategory && detectedCategory !== userSelectedCategory && det?.detected)

  if (showAnalyzing) {
    return (
      <div className={`rec-panel ${compact ? 'compact' : ''}`} aria-live="polite">
        <div className="rec-head">
          <span className="rec-badge pending">Analyzing</span>
          <strong>Analyzing document…</strong>
        </div>
        <ul className="rec-steps">
          <li className={progressMessage ? 'done' : ''}>Reading PDF structure</li>
          <li className={/analyz/i.test(progressMessage) ? 'active' : ''}>Identifying issuing authority</li>
          <li className={/match/i.test(progressMessage) ? 'active' : ''}>Matching document template</li>
          <li>Recognition result</li>
        </ul>
      </div>
    )
  }

  if (!det) return null

  const confidencePct = Math.round((det.confidence || 0) * 100)
  const status = det.detected ? 'detected' : 'uncertain'
  const title = det.detected ? 'Document detected' : 'Document layout not recognized confidently'

  return (
    <div className={`rec-panel ${compact ? 'compact' : ''} ${status}`} aria-live="polite">
      <div className="rec-head">
        <span className={`rec-badge ${status}`}>{det.detected ? 'Recognized' : 'Needs review'}</span>
        <strong>{title}</strong>
      </div>

      {det.detected && (
        <div className="rec-grid">
          <div className="rec-row"><span>Category</span><strong>{detectedName || 'Unknown'}</strong></div>
          <div className="rec-row"><span>Issuer</span><strong>{det.issuer || 'Not identified'}</strong></div>
          <div className="rec-row"><span>Template</span><strong>{det.version || det.selectedTemplateId || '—'}</strong></div>
          <div className="rec-row"><span>Confidence</span><strong>{confidencePct}% ({det.confidenceLabel || 'n/a'})</strong></div>
        </div>
      )}

      {!det.detected && (
        <p className="rec-note">
          {det.reason === 'recognition_error'
            ? 'Recognition could not be completed for this file. You can still continue with manual selection.'
            : 'We could not confidently match this file to a known template. Please confirm or select the correct document category.'}
        </p>
      )}

      {isMismatch && (
        <div className="rec-mismatch">
          <strong>Possible mismatch:</strong> this file looks more like <strong>{detectedName}</strong>, but you selected <strong>{selectedName}</strong>. The selected category will be used (your selection overrides auto-detection).
        </div>
      )}

      {det.evidence && (
        <details className="rec-details">
          <summary>Recognition evidence</summary>
          <div className="rec-evidence">
            <p className="rec-note" style={{marginTop:0}}>{det.evidence.summary || 'No strong evidence matched.'}</p>
            <ul className="rec-evidence-list">
              <li>Text layer: {det.evidence.textLayerAvailable ? 'available' : 'not available / not detected'}</li>
              <li>Issuer marker: {det.evidence.issuerMatch ? 'matched' : 'not matched'}</li>
              <li>Document text marker: {det.evidence.categoryTextMatch ? 'matched' : 'not matched'}</li>
              <li>Page dimensions/orientation: {det.evidence.dimensionsMatch || det.evidence.orientationMatch ? 'matched/close' : 'not matched'}</li>
              <li>Layout structure: {det.evidence.layoutMatch || det.evidence.sideArrangementMatch ? 'matched' : 'not matched'}</li>
            </ul>
            {Array.isArray(det.evidence.matchedMarkers) && det.evidence.matchedMarkers.length > 0 && (
              <p className="rec-note"><strong>Matched markers:</strong> {det.evidence.matchedMarkers.slice(0, 10).join(', ')}</p>
            )}
            {Array.isArray(det.debug?.topReasons) && det.debug.topReasons.length > 0 && (
              <p className="rec-note"><strong>Scoring reasons:</strong> {det.debug.topReasons.join(', ')}</p>
            )}
            <p className="rec-note rec-muted">Confidence is based on measured matching evidence (markers, page/layout signals). Synthetic test matches are not official-template verification.</p>
          </div>
        </details>
      )}

      {!det.detected && (
        <div className="rec-manual">
          <p className="rec-manual-label">Select the correct document category:</p>
          <div className="rec-manual-actions">
            {['aadhaar', 'pan', 'voter', 'dl'].map((id) => (
              onChooseCategory ? (
                <button key={id} type="button" className={`btn btn-outline btn-sm ${userSelectedCategory===id?'active':''}`} onClick={() => onChooseCategory(id)}>{CATEGORY_LABELS[id]}</button>
              ) : (
                <Link key={id} className="btn btn-outline btn-sm" to={`/${id}`}>{CATEGORY_LABELS[id]}</Link>
              )
            ))}
            {onChooseCategory ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChooseCategory('')}>Other / choose manually</button>
            ) : (
              <Link className="btn btn-ghost btn-sm" to="/id-maker">Other / choose manually</Link>
            )}
          </div>
        </div>
      )}

      {det.detected && Array.isArray(det.alternatives) && det.alternatives.length > 1 && (
        <details className="rec-details">
          <summary>Other possible matches</summary>
          <ul className="rec-alt-list">
            {det.alternatives.slice(0, 4).map((a) => (
              <li key={a.templateId}>
                <span>{CATEGORY_LABELS[a.category] || a.category} — {a.issuer || a.version}</span>
                <span className="rec-alt-score">{Math.round((a.confidence || 0) * 100)}%</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
