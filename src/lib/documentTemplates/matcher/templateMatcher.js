/**
 * Template matcher - scores templates against observed document evidence.
 * Uses measured evidence only. No cloud AI. No personal-text logging.
 */

import { DOCUMENT_TEMPLATES } from '../registry';
import { clamp01, buildConfidenceLabel, summarizeEvidence } from './confidence';
import { normalizeText, findMatchedMarkers } from './matchingRules';

function normalizeMarker(s) {
  return normalizeText(s);
}

function textHasMarker(textNorm, marker) {
  if (!marker) return false;
  return textNorm.includes(normalizeMarker(marker));
}

function countMarkerHits(textNorm, markers) {
  if (!markers || markers.length === 0) return { count: 0, matched: [] };
  const matched = [];
  for (const m of markers) {
    if (textHasMarker(textNorm, m)) matched.push(m);
  }
  return { count: matched.length, matched };
}

function getOrientation(width, height) {
  if (!width || !height) return 'unknown';
  const ratio = width / height;
  if (ratio > 1.08) return 'landscape';
  if (ratio < 0.92) return 'portrait';
  return 'square';
}

function computeBand(frontRect, pageHeight) {
  if (!frontRect || !pageHeight) return 'unknown';
  const cy = (frontRect.y + (frontRect.h || 0) / 2) / pageHeight;
  if (cy < 0.33) return 'top';
  if (cy < 0.66) return 'middle';
  return 'bottom';
}

function computeArrangement(frontRect, backRect) {
  if (!frontRect || !backRect) return frontRect ? 'single' : 'unknown';
  const yDiff = Math.abs((frontRect.y || 0) - (backRect.y || 0));
  const xDiff = Math.abs((frontRect.x || 0) - (backRect.x || 0));
  if (xDiff > yDiff) return 'side-by-side';
  return 'stacked';
}

export function extractLayoutFeatures({ width, height, frontRect = null, backRect = null, regions = [] } = {}) {
  const aspectRatio = width && height ? width / height : null;
  return {
    pageWidthPx: width || null,
    pageHeightPx: height || null,
    aspectRatio,
    orientation: getOrientation(width, height),
    hasCardLikeRegions: Array.isArray(regions) && regions.length > 0,
    regionCount: Array.isArray(regions) ? regions.length : 0,
    frontBackDetected: !!(frontRect && backRect),
    arrangement: computeArrangement(frontRect, backRect),
    band: computeBand(frontRect, height),
  };
}

export function matchTemplates({
  text = '',
  page = {},
  layout = {},
  templates = DOCUMENT_TEMPLATES,
  limit = 8,
} = {}) {
  const textNorm = normalizeText(text);
  const hasText = textNorm.length > 0;
  const pageW = page.widthPt || page.viewportWidthPt || page.pageWidthPt || null;
  const pageH = page.heightPt || page.viewportHeightPt || page.pageHeightPt || null;
  const observedAspect = pageW && pageH ? (pageW / pageH) : (layout.aspectRatio || null);
  const observedOrientation = page.orientation || layout.orientation || getOrientation(pageW, pageH);
  const pageCount = page.numPages || page.pageCount || null;

  const scored = templates.map((t) => {
    let score = 0;
    let maxScore = 0;
    const evidence = {
      issuerMatch: false,
      categoryTextMatch: false,
      dimensionsMatch: false,
      orientationMatch: false,
      layoutMatch: false,
      pageCountMatch: false,
      sideArrangementMatch: false,
      textLayerAvailable: hasText,
    };
    const matchedMarkers = [];
    const reasons = [];

    // 1) Issuer markers (max 30)
    const issuerMarkers = t.matching?.issuerMarkers || [];
    const issuerMax = 30;
    maxScore += issuerMax;
    if (issuerMarkers.length > 0) {
      const { count, matched } = countMarkerHits(textNorm, issuerMarkers);
      if (count > 0) {
        evidence.issuerMatch = true;
        score += Math.min(issuerMax, 18 + (count - 1) * 6);
        matchedMarkers.push(...matched.map((m) => `issuer:${m}`));
        reasons.push(`issuer markers (${count})`);
      }
    } else {
      // No issuer markers defined: don't penalize.
      maxScore -= issuerMax;
    }

    // 2) Optional/category markers (max 20)
    const optionalMarkers = t.matching?.optionalMarkers || [];
    const optMax = 20;
    maxScore += optMax;
    if (optionalMarkers.length > 0) {
      const { count, matched } = countMarkerHits(textNorm, optionalMarkers);
      if (count > 0) {
        evidence.categoryTextMatch = true;
        score += Math.min(optMax, 8 + count * 4);
        matchedMarkers.push(...matched.slice(0, 8).map((m) => `text:${m}`));
        reasons.push(`text markers (${count})`);
      }
    } else {
      maxScore -= optMax;
    }

    // 3) Required markers (hard-ish gate: if defined and missing, strong penalty) (max 10)
    const requiredMarkers = t.matching?.requiredMarkers || [];
    if (requiredMarkers.length > 0) {
      const reqMax = 10;
      maxScore += reqMax;
      const { count, matched } = countMarkerHits(textNorm, requiredMarkers);
      if (count === requiredMarkers.length) {
        score += reqMax;
        matchedMarkers.push(...matched.map((m) => `required:${m}`));
        reasons.push('required markers');
      } else if (count > 0) {
        score += Math.round(reqMax * (count / requiredMarkers.length) * 0.4);
        reasons.push(`partial required markers (${count}/${requiredMarkers.length})`);
      } else {
        score -= 10;
        reasons.push('required markers missing');
      }
    }

    // 4) Negative markers penalty
    const negativeMarkers = t.matching?.negativeMarkers || [];
    if (negativeMarkers.length > 0) {
      const { count, matched } = countMarkerHits(textNorm, negativeMarkers);
      if (count > 0) {
        score -= 18;
        matchedMarkers.push(...matched.map((m) => `negative:${m}`));
        reasons.push(`negative markers (${count})`);
      }
    }

    // 5) Page count (max 5)
    maxScore += 5;
    if (pageCount && Array.isArray(t.matching?.pageCount) && t.matching.pageCount.length > 0) {
      if (t.matching.pageCount.includes(pageCount)) {
        score += 5;
        evidence.pageCountMatch = true;
        reasons.push('page count');
      } else {
        // small penalty for clear mismatch
        score -= 2;
      }
    }

    // 6) Dimensions/orientation (max 15)
    maxScore += 15;
    if (observedAspect) {
      const expected = t.matching?.aspectRatio;
      if (Array.isArray(expected) && expected.length === 2) {
        const [minA, maxA] = expected;
        if (observedAspect >= minA && observedAspect <= maxA) {
          score += 10;
          evidence.dimensionsMatch = true;
          reasons.push('aspect ratio');
        } else {
          // close?
          const dist = observedAspect < minA ? (minA - observedAspect) : (observedAspect - maxA);
          if (dist < 0.08) { score += 4; reasons.push('aspect ratio close'); }
        }
      }
      // Orientation
      if (t.page?.orientation && observedOrientation !== 'unknown') {
        if (t.page.orientation === observedOrientation) {
          score += 5;
          evidence.orientationMatch = true;
          reasons.push('orientation');
        }
      } else {
        // neutral
        score += 2;
      }
    }

    // 7) Layout structure (max 20)
    maxScore += 20;
    if (layout && (layout.band || layout.arrangement)) {
      let layoutScore = 0;
      if (t.layout?.sides === 'front-back') {
        if (layout.frontBackDetected) { layoutScore += 8; evidence.sideArrangementMatch = true; reasons.push('front/back detected'); }
        else if (layout.hasCardLikeRegions) { layoutScore += 4; reasons.push('card-like region detected'); }
      }
      if (t.layout?.arrangement && layout.arrangement && layout.arrangement !== 'unknown') {
        if (t.layout.arrangement === layout.arrangement) { layoutScore += 6; evidence.layoutMatch = true; reasons.push('arrangement'); }
        else if (layout.arrangement === 'single' && t.layout.sides === 'front-back') { layoutScore += 1; }
      }
      if (t.layout?.band && layout.band && layout.band !== 'unknown') {
        if (t.layout.band === layout.band) { layoutScore += 6; evidence.layoutMatch = true; reasons.push(`band:${layout.band}`); }
        else {
          // adjacent bands get partial credit
          const bands = ['top', 'middle', 'bottom'];
          const a = bands.indexOf(t.layout.band);
          const b = bands.indexOf(layout.band);
          if (a >= 0 && b >= 0 && Math.abs(a - b) === 1) { layoutScore += 2; }
        }
      }
      score += Math.min(20, layoutScore);
    }

    // 8) Small bonus when text layer is unavailable but layout is good (scanned PDFs)
    if (!hasText && evidence.layoutMatch) {
      score += 3;
      maxScore += 3;
      reasons.push('layout-only (no text layer)');
    }

    // Normalize
    const rawMax = Math.max(1, maxScore);
    const confidence = clamp01(score / rawMax);
    const label = buildConfidenceLabel(confidence);
    const meetsThreshold = confidence >= (t.confidenceThreshold ?? 0.55);
    return {
      templateId: t.id,
      category: t.category,
      issuer: t.issuer,
      version: t.version,
      status: t.status,
      confidence,
      confidenceLabel: label,
      meetsThreshold,
      score: Math.round(score * 100) / 100,
      maxScore: rawMax,
      matchedMarkers: Array.from(new Set(matchedMarkers)).slice(0, 20),
      evidence,
      reasons: reasons.slice(0, 12),
    };
  });

  scored.sort((a, b) => b.confidence - a.confidence || b.score - a.score);

  // Keep top N
  const top = scored.slice(0, limit);
  return top;
}

export function pickBestTemplateMatch(matches, { minConfidence = 0.45 } = {}) {
  if (!matches || matches.length === 0) return null;
  const best = matches[0];
  const second = matches[1];
  if (!best) return null;
  if (best.confidence < minConfidence) return { ...best, ambiguous: true, reason: 'low_confidence' };
  if (second && (best.confidence - second.confidence) < 0.06 && best.category !== second.category) {
    return { ...best, ambiguous: true, reason: 'close_categories' };
  }
  return { ...best, ambiguous: false, reason: null };
}
