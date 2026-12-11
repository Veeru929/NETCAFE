/**
 * Public recognition API.
 *
 * identifyDocumentTemplate() inspects evidence and returns the best matching
 * template/variant (or an "unknown / manual selection required" result).
 */

import { DOCUMENT_TEMPLATES, TEMPLATE_BY_ID, getTemplatesForCategory } from '../registry';
import { matchTemplates, pickBestTemplateMatch, extractLayoutFeatures } from './templateMatcher';
import { buildConfidenceLabel, summarizeEvidence } from './confidence';
import { normalizeText } from './matchingRules';

export { extractLayoutFeatures };

/**
 * @param {{
 *   text?: string,
 *   page?: { widthPt?: number, heightPt?: number, numPages?: number, pageCount?: number, orientation?: string },
 *   layout?: object,
 *   userSelectedCategory?: string|null,
 *   templates?: Array<object>
 * }} input
 */
export function identifyDocumentTemplate(input = {}) {
  const {
    text = '',
    page = {},
    layout = {},
    userSelectedCategory = null,
    templates = DOCUMENT_TEMPLATES,
  } = input;

  const matches = matchTemplates({ text, page, layout, templates, limit: 10 });
  const best = pickBestTemplateMatch(matches, { minConfidence: 0.42 });
  const top = best || null;

  const hasText = normalizeText(text).length > 0;
  const bestTemplate = top ? (TEMPLATE_BY_ID[top.templateId] || null) : null;

  // Determine if manual selection is needed
  let requiresManualSelection = false;
  let reason = null;
  if (!top) {
    requiresManualSelection = true;
    reason = 'no_match';
  } else if (top.ambiguous || top.confidence < (bestTemplate?.confidenceThreshold ?? 0.55)) {
    requiresManualSelection = true;
    reason = top.reason || 'low_confidence';
  } else {
    requiresManualSelection = false;
  }

  // User selection override (explicit) — never overridden by auto detection.
  const userOverrideCategory = userSelectedCategory || null;

  // Category-level aggregation for display
  const categoryScores = new Map();
  for (const m of matches) {
    const prev = categoryScores.get(m.category) || 0;
    if (m.confidence > prev) categoryScores.set(m.category, m.confidence);
  }
  const rankedCategories = Array.from(categoryScores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, confidence]) => ({ category, confidence, confidenceLabel: buildConfidenceLabel(confidence) }));

  const evidenceSummary = top ? summarizeEvidence(top.evidence) : 'No strong evidence matched.';
  const textLayerAvailable = hasText;

  return {
    detected: !!(top && !requiresManualSelection),
    category: top?.category || null,
    issuer: top?.issuer || null,
    version: top?.version || null,
    selectedTemplateId: top?.templateId || null,
    confidence: top?.confidence || 0,
    confidenceLabel: top ? buildConfidenceLabel(top.confidence) : 'very_low',
    alternatives: matches.slice(0, 5).map((m) => ({
      templateId: m.templateId,
      category: m.category,
      issuer: m.issuer,
      version: m.version,
      confidence: m.confidence,
      confidenceLabel: buildConfidenceLabel(m.confidence),
      status: m.status,
    })),
    rankedCategories: rankedCategories.slice(0, 6),
    evidence: {
      issuerMatch: !!top?.evidence?.issuerMatch,
      categoryTextMatch: !!top?.evidence?.categoryTextMatch,
      dimensionsMatch: !!top?.evidence?.dimensionsMatch,
      orientationMatch: !!top?.evidence?.orientationMatch,
      layoutMatch: !!top?.evidence?.layoutMatch,
      pageCountMatch: !!top?.evidence?.pageCountMatch,
      sideArrangementMatch: !!top?.evidence?.sideArrangementMatch,
      textLayerAvailable,
      matchedMarkers: top?.matchedMarkers || [],
      summary: evidenceSummary,
    },
    requiresManualSelection,
    reason,
    userOverrideCategory,
    debug: {
      topReasons: top?.reasons || [],
      hasText,
      pageCount: page.numPages || page.pageCount || null,
      orientation: page.orientation || layout.orientation || null,
      band: layout.band || null,
      arrangement: layout.arrangement || null,
    },
  };
}

/**
 * Pick the crop template for a category (best known variant for the observed layout).
 * If user selected a category, that category wins (override). Recognition is informational.
 */
export function selectTemplateForCategory(category, { text = '', page = {}, layout = {} } = {}) {
  const candidates = getTemplatesForCategory(category);
  if (!candidates.length) return null;
  const matches = matchTemplates({ text, page, layout, templates: candidates, limit: 5 });
  const best = matches[0];
  if (best) return TEMPLATE_BY_ID[best.templateId] || candidates[0];
  return candidates[0];
}
