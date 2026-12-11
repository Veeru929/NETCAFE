/**
 * Confidence scoring for template matching.
 * Score is based on measured evidence only (no arbitrary claims).
 */

export function clamp01(n) {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function scoreToConfidence(score, maxScore) {
  if (!maxScore || maxScore <= 0) return 0;
  return clamp01(score / maxScore);
}

export function buildConfidenceLabel(confidence) {
  if (confidence >= 0.8) return 'high';
  if (confidence >= 0.55) return 'medium';
  if (confidence >= 0.3) return 'low';
  return 'very_low';
}

export function summarizeEvidence(evidence) {
  const parts = [];
  if (evidence.issuerMatch) parts.push('issuer marker');
  if (evidence.categoryTextMatch) parts.push('document text marker');
  if (evidence.dimensionsMatch) parts.push('page dimensions');
  if (evidence.orientationMatch) parts.push('orientation');
  if (evidence.layoutMatch) parts.push('layout structure');
  if (evidence.pageCountMatch) parts.push('page count');
  if (evidence.sideArrangementMatch) parts.push('front/back arrangement');
  if (parts.length === 0) return 'No strong evidence matched.';
  return `Matched evidence: ${parts.join(', ')}.`;
}
