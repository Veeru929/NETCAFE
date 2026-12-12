/**
 * NetCafe card processing module.
 *
 * Phase 3 foundation:
 * - PDF/image loading, validation, rendering delegated to pdfEngine.js
 * - Password/worker/parse errors are typed and user-readable
 * - Full-page rendering preserves original page content
 * - Coordinate mapping metadata is returned for debugging/calibration
 *
 * Detection/cropping/composition logic remains here (Phase 4/5 will improve it).
 */

import { A4, CR80, MM_TO_PX } from './cardConfig';
import { getProfileForCardType, normalizedToPixelRect } from './cardProfiles';
import {
  ACCEPTED_IMAGE_EXTENSIONS,
  ACCEPTED_PDF_EXTENSIONS,
  PDF_ERROR_CODES,
  PdfEngineError,
  canvasRectToNormalizedRect,
  canvasRectToPdfPointRect,
  configurePdfWorker,
  describeCoordinateMapping,
  detectFileKind,
  extractPdfPageText,
  fileToDataUrl as engineFileToDataUrl,
  getPdfWorkerConfig,
  getUserErrorMessage,
  isImageFile,
  isPasswordError as engineIsPasswordError,
  isPasswordRequiredError,
  isIncorrectPasswordError,
  isPdfFile,
  loadImageElement,
  releaseCanvas,
  releaseRenderedDocument,
  renderDocumentFileToCanvas,
  renderImageFileToCanvas,
  renderPdfFileToCanvas,
  validateDocumentFile,
} from './pdfEngine';
import { identifyDocumentTemplate, extractLayoutFeatures, selectTemplateForCategory } from './documentTemplates';

// --- Backward-compatible exports / helpers ---

export { getPdfWorkerConfig, configurePdfWorker, describeCoordinateMapping };

export function isPdf(file) {
  return isPdfFile(file);
}

export function isImage(file) {
  // Keep backward compat (accept common images)
  const name = String(file?.name || '').toLowerCase();
  const type = String(file?.type || '').toLowerCase();
  return type.startsWith('image/') || /\.(jpe?g|png|webp|bmp)$/i.test(name);
}

export async function fileToDataUrl(file) {
  return engineFileToDataUrl(file);
}

export async function loadImage(src) {
  return loadImageElement(src);
}

export function isPasswordError(err) {
  return engineIsPasswordError(err);
}

export function isPasswordRequired(err) {
  return isPasswordRequiredError(err);
}

export function isPasswordIncorrect(err) {
  return isIncorrectPasswordError(err);
}

export function getProcessingErrorMessage(err, fallback = 'Could not process this file. Please try a clearer PDF or image.') {
  return getUserErrorMessage(err, fallback);
}

export async function validateUploadFile(file, options = {}) {
  // Phase 3: strict signature-based validation.
  return validateDocumentFile(file, {
    allowPdf: true,
    allowImages: true,
    maxBytes: 30 * 1024 * 1024,
    ...options,
  });
}

// --- Debug overlay (developer-only; no personal data logged) ---

export function isDebugModeEnabled() {
  try {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search || '');
    if (params.get('debug') === '1') return true;
    return window.localStorage?.getItem('netcafe_debug') === '1';
  } catch {
    return false;
  }
}

export function drawDebugOverlay(sourceCanvas, options = {}) {
  const {
    metadata = null,
    frontRect = null,
    backRect = null,
    label = 'Debug overlay',
    extraLines = [],
    cropValidation = null,
    templateUsed = null,
    recognition = null,
  } = options;
  if (!sourceCanvas) return null;

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  // Scale down for display to avoid huge debug canvases.
  const maxW = 1600;
  const scale = srcW > maxW ? maxW / srcW : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const drawRect = (r, color, text, opts = {}) => {
    if (!r) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, Math.round((opts.lineWidth || 2) * scale));
    if (opts.dash) ctx.setLineDash(opts.dash);
    ctx.strokeRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale);
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = `${Math.max(11, Math.round(13 * scale))}px monospace`;
    ctx.fillText(text, r.x * scale + 4, Math.max(14, r.y * scale + 14));
    if (opts.subtext) {
      ctx.fillText(opts.subtext, r.x * scale + 4, Math.max(28, r.y * scale + 28));
    }
    ctx.restore();
  };

  const drawBounds = (bounds, color, labelText) => {
    if (!bounds) return;
    drawRect(bounds, color, labelText, { lineWidth: 1, dash: [6, 4] });
  };

  // Content bounds (if available)
  const frontBounds = cropValidation?.front?.metrics?.contentBounds || null;
  const backBounds = cropValidation?.back?.metrics?.contentBounds || null;
  drawBounds(frontBounds, 'rgba(22,163,74,0.8)', 'FRONT CONTENT');
  drawBounds(backBounds, 'rgba(37,99,235,0.8)', 'BACK CONTENT');

  drawRect(frontRect, '#16a34a', 'FRONT CROP');
  drawRect(backRect, '#2563eb', 'BACK CROP');

  // Number/QR area markers (Aadhaar-specific visual aid)
  if (frontRect) {
    const numZoneH = Math.max(10, Math.round(frontRect.h * 0.22));
    const numZone = { x: frontRect.x, y: frontRect.y + frontRect.h - numZoneH, w: frontRect.w, h: numZoneH };
    drawRect(numZone, 'rgba(220,38,38,0.9)', 'NUMBER AREA (must be inside)', { lineWidth: 1.5, dash: [4, 3] });
  }
  if (backRect) {
    const qrZone = { x: backRect.x + Math.round(backRect.w * 0.55), y: backRect.y + Math.round(backRect.h * 0.08), w: Math.round(backRect.w * 0.38), h: Math.round(backRect.h * 0.55) };
    drawRect(qrZone, 'rgba(234,88,12,0.9)', 'QR/ID ZONE (must be inside)', { lineWidth: 1.5, dash: [4, 3] });
  }

  // Info panel
  const lines = [
    label,
    `source canvas: ${srcW} x ${srcH}px`,
  ];
  if (metadata) {
    lines.push(`page: ${metadata.pageNumber || 1}/${metadata.numPages || 1}  rotation: ${metadata.rotation ?? metadata.pageRotate ?? 0}°`);
    lines.push(`viewport(scale 1): ${fmtNum(metadata.pageWidthPt)} x ${fmtNum(metadata.pageHeightPt)} pt`);
    lines.push(`viewport(render): ${fmtNum(metadata.viewportWidth)} x ${fmtNum(metadata.viewportHeight)} @ scale ${fmtNum(metadata.renderScale)}`);
    lines.push(`canvas: ${metadata.canvasWidth} x ${metadata.canvasHeight}px`);
    if (metadata.mediaBox) lines.push(`MediaBox: [${metadata.mediaBox.raw?.join(', ')}]`);
    if (metadata.cropBox) lines.push(`CropBox:  [${metadata.cropBox.raw?.join(', ')}]`);
    lines.push(`map: canvasPx = pdfPoint * ${fmtNum(metadata.renderScale)}`);
  }
  if (templateUsed) {
    lines.push(`template: ${templateUsed.id || '-'} (${templateUsed.status || '-'})`);
  }
  if (recognition?.selectedTemplateId) {
    lines.push(`recognized template: ${recognition.selectedTemplateId} conf=${Math.round((recognition.confidence||0)*100)}%`);
  }
  if (frontRect) {
    const n = canvasRectToNormalizedRect(frontRect, srcW, srcH);
    lines.push(`FRONT px: x=${frontRect.x} y=${frontRect.y} w=${frontRect.w} h=${frontRect.h}`);
    lines.push(`FRONT norm: x=${n.x.toFixed(4)} y=${n.y.toFixed(4)} w=${n.w.toFixed(4)} h=${n.h.toFixed(4)}`);
  }
  if (backRect) {
    const n = canvasRectToNormalizedRect(backRect, srcW, srcH);
    lines.push(`BACK  px: x=${backRect.x} y=${backRect.y} w=${backRect.w} h=${backRect.h}`);
    lines.push(`BACK  norm: x=${n.x.toFixed(4)} y=${n.y.toFixed(4)} w=${n.w.toFixed(4)} h=${n.h.toFixed(4)}`);
  }
  if (cropValidation?.front?.metrics) {
    const m = cropValidation.front.metrics;
    lines.push(`FRONT safe: top=${m.topSafe} bottom=${m.bottomSafe} left=${m.leftSafe} right=${m.rightSafe} coverage=${(m.coverage*100).toFixed(1)}% numberArea=${m.numberAreaSafe}`);
  }
  if (cropValidation?.back?.metrics) {
    const m = cropValidation.back.metrics;
    lines.push(`BACK  safe: top=${m.topSafe} bottom=${m.bottomSafe} left=${m.leftSafe} right=${m.rightSafe} coverage=${(m.coverage*100).toFixed(1)}% qr/back=${m.qrAreaSafe}`);
  }
  if (cropValidation?.warnings?.length) {
    for (const wmsg of cropValidation.warnings) lines.push(`WARN: ${wmsg}`);
  }
  for (const l of extraLines) lines.push(String(l));

  const pad = 8;
  const lineH = Math.max(14, Math.round(15 * scale));
  const boxW = Math.min(w - 20, Math.max(340, Math.round(w * 0.72)));
  const boxH = lines.length * lineH + pad * 2;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(10, 10, boxW, boxH);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `${Math.max(10, Math.round(11 * scale))}px monospace`;
  lines.forEach((line, i) => {
    ctx.fillText(String(line), 10 + pad, 10 + pad + (i + 1) * lineH - 4);
  });
  ctx.restore();

  return canvas;
}

function fmtNum(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

// --- Rendering wrappers (Phase 3 foundation) ---

export async function renderPdfToCanvas(file, { scale = 3, password = '', pageNumber = 1, onProgress = null } = {}) {
  // Backward-compatible wrapper over the engine.
  const result = await renderPdfFileToCanvas(file, { scale, password, pageNumber, onProgress });
  return result;
}

/**
 * Render PDF or image file to a canvas.
 * (Backward-compatible shape; now includes metadata/fileKind.)
 */
export async function renderFileToCanvas(file, { scale = 3, password = '', onProgress = null, pageNumber = 1 } = {}) {
  const kind = await detectFileKind(file).catch(() => null);
  if (kind?.kind === 'pdf') {
    return await renderPdfFileToCanvas(file, { scale, password, onProgress, pageNumber });
  }
  // Image path (validates signature for jpg/png/webp).
  if (kind?.kind === 'jpeg' || kind?.kind === 'png' || kind?.kind === 'webp') {
    const img = await renderImageFileToCanvas(file, { validate: false });
    return img;
  }
  // Fallback to strict validation to throw a clear error.
  await validateDocumentFile(file, { allowPdf: true, allowImages: true });
  // Should not reach here.
  throw new PdfEngineError(PDF_ERROR_CODES.UNSUPPORTED_FILE, undefined, `Unsupported file: ${file?.name || ''}`);
}

function isNearWhite(r, g, b, threshold = 242) {
  return r >= threshold && g >= threshold && b >= threshold;
}

function isNearColor(r, g, b, cr, cg, cb, tol = 30) {
  return Math.abs(r - cr) <= tol && Math.abs(g - cg) <= tol && Math.abs(b - cb) <= tol;
}

/**
 * Build a binary ink mask on a downscaled grid for fast region detection.
 */
function buildInkGrid(ctx, width, height, cellSize = 8) {
  const cols = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const grid = new Uint8Array(rows * cols);
  const img = ctx.getImageData(0, 0, width, height).data;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      let ink = 0;
      let total = 0;
      const x0 = gx * cellSize;
      const y0 = gy * cellSize;
      const x1 = Math.min(x0 + cellSize, width);
      const y1 = Math.min(y0 + cellSize, height);
      // sample pixels in cell (step for speed)
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const i = (y * width + x) * 4;
          const r = img[i], g = img[i + 1], b = img[i + 2], a = img[i + 3];
          total++;
          if (a > 10 && !isNearWhite(r, g, b, 235)) {
            ink++;
          }
        }
      }
      // cell is "ink" if it has enough non-white pixels
      grid[gy * cols + gx] = (total > 0 && ink / total > 0.03) ? 1 : 0;
    }
  }
  return { grid, rows, cols, cellSize };
}

/**
 * Find bounding boxes of connected ink regions.
 */
function findInkRegions(grid, rows, cols, cellSize, width, height) {
  const visited = new Uint8Array(rows * cols);
  const regions = [];
  const stack = [];

  const idx = (r, c) => r * cols + c;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = idx(r, c);
      if (visited[i] || !grid[i]) continue;
      // BFS
      let minR = r, maxR = r, minC = c, maxC = c;
      let count = 0;
      stack.length = 0;
      stack.push(i);
      visited[i] = 1;
      while (stack.length) {
        const cur = stack.pop();
        const cr = Math.floor(cur / cols);
        const cc = cur % cols;
        count++;
        if (cr < minR) minR = cr;
        if (cr > maxR) maxR = cr;
        if (cc < minC) minC = cc;
        if (cc > maxC) maxC = cc;
        // 4-neighborhood
        const neighbors = [
          cr > 0 ? idx(cr - 1, cc) : -1,
          cr < rows - 1 ? idx(cr + 1, cc) : -1,
          cc > 0 ? idx(cr, cc - 1) : -1,
          cc < cols - 1 ? idx(cr, cc + 1) : -1,
        ];
        for (const ni of neighbors) {
          if (ni >= 0 && !visited[ni] && grid[ni]) {
            visited[ni] = 1;
            stack.push(ni);
          }
        }
      }
      const x = minC * cellSize;
      const y = minR * cellSize;
      const w = Math.min((maxC - minC + 1) * cellSize, width - x);
      const h = Math.min((maxR - minR + 1) * cellSize, height - y);
      regions.push({ x, y, w, h, area: w * h, cells: count });
    }
  }
  return regions;
}

function rectAspect(r) {
  return r.w / r.h;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Expand a rect by padding, clamped to canvas bounds.
 */
function padRect(r, pad, width, height) {
  const x = clamp(r.x - pad, 0, width);
  const y = clamp(r.y - pad, 0, height);
  const x2 = clamp(r.x + r.w + pad, 0, width);
  const y2 = clamp(r.y + r.h + pad, 0, height);
  return { x, y, w: x2 - x, h: y2 - y };
}

/**
 * Merge overlapping/nearby rectangles.
 */
function mergeRects(rects, gap = 20) {
  const out = rects.map(r => ({ ...r }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j];
        const overlap = !(
          a.x + a.w + gap < b.x ||
          b.x + b.w + gap < a.x ||
          a.y + a.h + gap < b.y ||
          b.y + b.h + gap < a.y
        );
        if (overlap) {
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          const x2 = Math.max(a.x + a.w, b.x + b.w);
          const y2 = Math.max(a.y + a.h, b.y + b.h);
          out[i] = { x, y, w: x2 - x, h: y2 - y, area: (x2 - x) * (y2 - y) };
          out.splice(j, 1);
          merged = true;
          break;
        }
      }
      if (merged) break;
    }
  }
  return out;
}

/**
 * Score how card-like a rectangle is.
 */
function cardScore(r, pageW, pageH) {
  const aspect = rectAspect(r);
  // CR80 landscape aspect ~1.585. Also allow portrait.
  const landscapeDiff = Math.abs(aspect - CR80.aspect);
  const portraitDiff = Math.abs(aspect - 1 / CR80.aspect);
  const bestDiff = Math.min(landscapeDiff, portraitDiff);
  const aspectScore = Math.max(0, 1 - bestDiff / 1.2);

  // size score: card should be a reasonable portion of the page (not tiny, not the whole page)
  const areaRatio = (r.w * r.h) / (pageW * pageH);
  let sizeScore = 0;
  if (areaRatio < 0.005) sizeScore = 0;
  else if (areaRatio > 0.85) sizeScore = 0.05; // whole page - bad
  else if (areaRatio >= 0.02 && areaRatio <= 0.35) sizeScore = 1;
  else if (areaRatio < 0.02) sizeScore = areaRatio / 0.02;
  else sizeScore = Math.max(0.1, 1 - (areaRatio - 0.35) / 0.5);

  // prefer wider-than-tall (landscape cards)
  const orientBonus = aspect > 1.1 && aspect < 2.0 ? 0.15 : 0;

  return aspectScore * 0.55 + sizeScore * 0.35 + orientBonus;
}

/**
 * Try to detect card-like regions from the rendered canvas.
 * Returns an array of {x,y,w,h} in canvas pixels.
 */
export function detectCardRegions(canvas, ctx, width, height, options = {}) {
  const cellSize = Math.max(6, Math.round(width / 300)); // adaptive
  const { grid, rows, cols } = buildInkGrid(ctx, width, height, cellSize);
  let regions = findInkRegions(grid, rows, cols, cellSize, width, height);

  // Merge nearby regions (letters/logos inside a card may be split)
  regions = mergeRects(regions, cellSize * 2);

  // Filter tiny noise
  const minArea = width * height * 0.008;
  regions = regions.filter(r => r.w * r.h >= minArea);

  // Score and sort
  const scored = regions.map(r => ({ ...r, score: cardScore(r, width, height) }));
  scored.sort((a, b) => b.score - a.score);

  // Pick candidates that look like cards
  const candidates = scored.filter(r => r.score > 0.25);

  // If we got plausible candidates, use them
  if (candidates.length > 0) {
    // take top candidates, up to 4, then refine to 2
    return candidates.slice(0, 6).map(r => padRect(r, Math.round(cellSize * 1.5), width, height));
  }

  // Fallback: use projection-based detection
  const proj = projectionDetect(ctx, width, height);
  if (proj.length > 0) return proj;

  return [];
}

/**
 * Fallback detection using row/column projection profiles.
 */
function projectionDetect(ctx, width, height) {
  const img = ctx.getImageData(0, 0, width, height).data;
  const rowInk = new Float32Array(height);
  const colInk = new Float32Array(width);

  const step = 2;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], 235)) {
        rowInk[y]++;
        colInk[x]++;
      }
    }
  }
  // smooth / threshold
  const rowThresh = (width / step) * 0.01;
  const colThresh = (height / step) * 0.01;

  const rowBands = findBands(rowInk, rowThresh, Math.round(height * 0.01));
  const colBands = findBands(colInk, colThresh, Math.round(width * 0.01));

  // Build rects from band intersections by checking actual content
  const rects = [];
  for (const rb of rowBands) {
    for (const cb of colBands) {
      // check if this intersection has content
      const areaInk = sampleRegionInk(img, width, height, cb.start, rb.start, cb.end - cb.start, rb.end - rb.start);
      if (areaInk > 0.02) {
        rects.push({ x: cb.start, y: rb.start, w: cb.end - cb.start, h: rb.end - rb.start });
      }
    }
  }

  return rects
    .filter(r => r.w > width * 0.1 && r.h > height * 0.03)
    .map(r => ({ ...r, score: cardScore(r, width, height) }))
    .filter(r => r.score > 0.2)
    .sort((a, b) => b.score - a.score);
}

function findBands(profile, thresh, minGap) {
  const bands = [];
  let inBand = false;
  let start = 0;
  for (let i = 0; i < profile.length; i++) {
    const active = profile[i] > thresh;
    if (active && !inBand) {
      start = i;
      inBand = true;
    } else if (!active && inBand) {
      // look ahead for small gap
      let gapEnd = i;
      while (gapEnd < profile.length && gapEnd - i < minGap && profile[gapEnd] <= thresh) gapEnd++;
      if (gapEnd < profile.length && profile[gapEnd] > thresh) {
        // continue band
        i = gapEnd;
        continue;
      }
      bands.push({ start, end: i });
      inBand = false;
    }
  }
  if (inBand) bands.push({ start, end: profile.length - 1 });
  return bands;
}

function sampleRegionInk(img, width, height, x, y, w, h) {
  let ink = 0;
  let total = 0;
  const step = 3;
  for (let yy = y; yy < y + h && yy < height; yy += step) {
    for (let xx = x; xx < x + w && xx < width; xx += step) {
      const i = (yy * width + xx) * 4;
      total++;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], 235)) ink++;
    }
  }
  return total ? ink / total : 0;
}

/**
 * Refine a detected region by trimming whitespace margins.
 */
export function trimWhitespace(ctx, rect, width, height, threshold = 250) {
  const img = ctx.getImageData(0, 0, width, height).data;
  let { x, y, w, h } = rect;
  x = Math.max(0, Math.floor(x));
  y = Math.max(0, Math.floor(y));
  w = Math.min(width - x, Math.floor(w));
  h = Math.min(height - y, Math.floor(h));

  const isRowEmpty = (yy) => {
    let ink = 0;
    for (let xx = x; xx < x + w; xx += 2) {
      const i = (yy * width + xx) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], threshold)) ink++;
      if (ink > 3) return false;
    }
    return true;
  };
  const isColEmpty = (xx) => {
    let ink = 0;
    for (let yy = y; yy < y + h; yy += 2) {
      const i = (yy * width + xx) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], threshold)) ink++;
      if (ink > 3) return false;
    }
    return true;
  };

  // trim top
  while (h > 20 && isRowEmpty(y)) { y++; h--; }
  // trim bottom
  while (h > 20 && isRowEmpty(y + h - 1)) { h--; }
  // trim left
  while (w > 20 && isColEmpty(x)) { x++; w--; }
  // trim right
  while (w > 20 && isColEmpty(x + w - 1)) { w--; }

  // small padding back
  const pad = 4;
  return padRect({ x, y, w, h }, pad, width, height);
}

/**
 * Given detected regions, pick the best front/back pair.
 */
export function pickFrontBack(regions, width, height) {
  if (!regions || regions.length === 0) return { front: null, back: null, all: [] };

  // Normalize: ensure landscape orientation for card-like rects
  const norm = regions.map(r => {
    const aspect = r.w / r.h;
    // if it's portrait but card-like when rotated, keep as is but note
    return { ...r, aspect, isPortrait: aspect < 1 };
  });

  // Filter to card-ish shapes
  const cardish = norm.filter(r => {
    const a = r.aspect;
    return (a >= 1.2 && a <= 2.1) || (a >= 0.48 && a <= 0.85);
  });

  const pool = cardish.length >= 1 ? cardish : norm;

  // Sort by score desc then by position (top-to-bottom, left-to-right)
  const byScore = [...pool].sort((a, b) => (b.score || 0) - (a.score || 0));
  const top = byScore.slice(0, 8);

  if (top.length === 1) {
    const r = top[0];
    // If it's a very wide region, it might contain front and back side by side
    if (r.aspect > 2.6) {
      const mid = Math.round(r.w / 2);
      return {
        front: { x: r.x, y: r.y, w: mid, h: r.h },
        back: { x: r.x + mid, y: r.y, w: r.w - mid, h: r.h },
        all: top,
      };
    }
    // If it's tall, might be front/back stacked
    if (r.aspect < 0.75 && r.h > r.w * 1.8) {
      const mid = Math.round(r.h / 2);
      return {
        front: { x: r.x, y: r.y, w: r.w, h: mid },
        back: { x: r.x, y: r.y + mid, w: r.w, h: r.h - mid },
        all: top,
      };
    }
    return { front: r, back: null, all: top };
  }

  // Two or more: pick the two best, order them (front = left/top, back = right/bottom)
  const best2 = byScore.slice(0, 2);
  // sort by position: top-to-bottom then left-to-right
  best2.sort((a, b) => {
    const yDiff = a.y - b.y;
    if (Math.abs(yDiff) > Math.min(a.h, b.h) * 0.5) return yDiff;
    return a.x - b.x;
  });

  return { front: best2[0], back: best2[1] || null, all: top };
}

/**
 * Crop a region from source canvas and fit to CR80 size canvas.
 */
export function cropToCard(sourceCanvas, rect, { widthPx = CR80.widthPx, heightPx = CR80.heightPx, padding = 0 } = {}) {
  const out = document.createElement('canvas');
  out.width = widthPx;
  out.height = heightPx;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  let { x, y, w, h } = rect;
  // apply padding (in source pixels, can be negative to crop in)
  x = x - padding;
  y = y - padding;
  w = w + padding * 2;
  h = h + padding * 2;

  // clamp to source bounds
  const sx = Math.max(0, x);
  const sy = Math.max(0, y);
  const sw = Math.min(sourceCanvas.width - sx, w - (sx - x));
  const sh = Math.min(sourceCanvas.height - sy, h - (sy - y));

  if (sw <= 0 || sh <= 0) {
    return out;
  }

  // Fit source rect into target while preserving aspect ratio
  const srcAspect = sw / sh;
  const dstAspect = widthPx / heightPx;
  let dw, dh, dx, dy;
  if (srcAspect > dstAspect) {
    // source is wider
    dw = widthPx;
    dh = Math.round(widthPx / srcAspect);
    dx = 0;
    dy = Math.round((heightPx - dh) / 2);
  } else {
    dh = heightPx;
    dw = Math.round(heightPx * srcAspect);
    dy = 0;
    dx = Math.round((widthPx - dw) / 2);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
  return out;
}

/**
 * If the whole image already looks like a single card (or a card pair), handle it.
 */
function detectWholeImageAsCard(width, height) {
  const aspect = width / height;
  const a4Portrait = 210 / 297; // 0.7071
  const a4Landscape = 297 / 210; // 1.4142

  // If it looks like a full A4/Letter page, don't treat as a card.
  const isA4Like =
    Math.abs(aspect - a4Portrait) < 0.05 ||
    Math.abs(aspect - a4Landscape) < 0.05 ||
    Math.abs(aspect - 0.7727) < 0.04 || // US Letter portrait
    Math.abs(aspect - 1.2941) < 0.04;   // US Letter landscape
  if (isA4Like) return null;

  // Single landscape card (CR80 is ~1.586)
  if (aspect >= 1.45 && aspect <= 1.80) {
    return { type: 'single', front: { x: 0, y: 0, w: width, h: height }, back: null };
  }
  // Single portrait card (CR80 portrait is ~0.631)
  if (aspect >= 0.56 && aspect <= 0.69) {
    return { type: 'single-portrait', front: { x: 0, y: 0, w: width, h: height }, back: null };
  }
  // Two cards side by side (each ~CR80 landscape)
  if (aspect >= 2.9 && aspect <= 3.6) {
    const mid = Math.round(width / 2);
    return {
      type: 'pair-h',
      front: { x: 0, y: 0, w: mid, h: height },
      back: { x: mid, y: 0, w: width - mid, h: height },
    };
  }
  // Two cards stacked vertically
  if (aspect >= 0.75 && aspect <= 0.92) {
    const mid = Math.round(height / 2);
    return {
      type: 'pair-v',
      front: { x: 0, y: 0, w: width, h: mid },
      back: { x: 0, y: mid, w: width, h: height - mid },
    };
  }
  // Tall image containing two portrait cards stacked (each ~0.63 aspect, combined ~0.315)
  // not common, skip
  return null;
}

function scoreRectInk(imgData, width, height, rect) {
  // Clamp rect to image bounds
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const w = Math.min(Math.floor(rect.w), width - x);
  const h = Math.min(Math.floor(rect.h), height - y);
  if (w <= 10 || h <= 10) return 0;
  const ink = sampleRegionInk(imgData, width, height, x, y, w, h);
  const padX = Math.floor(w * 0.12);
  const padY = Math.floor(h * 0.12);
  const inner = sampleRegionInk(imgData, width, height, x + padX, y + padY, w - padX * 2, h - padY * 2);
  // Penalize regions that are too blank or too full (whole-page)
  const score = inner * 0.7 + ink * 0.3;
  if (ink > 0.92) return score * 0.3; // probably a big page block
  if (ink < 0.01) return 0;
  return score;
}

function cardShapeScore(rect) {
  if (!rect) return 0;
  const a = rect.w / Math.max(1, rect.h);
  const landscapeDiff = Math.abs(a - CR80.aspect);
  const portraitDiff = Math.abs(a - (1 / CR80.aspect));
  // side-by-side pair
  const pairDiff = Math.abs(a - CR80.aspect * 2);
  const best = Math.min(landscapeDiff, portraitDiff, pairDiff * 0.8);
  // score 1.0 at perfect, ~0 at very wrong
  return Math.max(0.05, Math.min(1, 1 - best / 1.8));
}

function pickBestProfileVariant(profile, imgData, width, height, options = {}) {
  if (!profile || !profile.variants || profile.variants.length === 0) return null;
  const { detectedFront = null, pageWidth = width, pageHeight = height } = options;
  let best = null;
  let bestScore = -1;
  for (const variant of profile.variants) {
    const front = normalizedToPixelRect(variant.front, width, height);
    const back = normalizedToPixelRect(variant.back, width, height);
    const frontScore = scoreRectInk(imgData, width, height, front);
    const backScore = scoreRectInk(imgData, width, height, back);
    // Both sides should have content; prefer balanced pairs
    const pairScore = frontScore * 0.55 + backScore * 0.45;
    const minSide = Math.min(frontScore, backScore);
    let combined = pairScore * 0.75 + minSide * 0.25;

    // Proximity to auto-detected card region (strong signal).
    if (detectedFront && pageWidth && pageHeight) {
      const iou = rectIoU(front, detectedFront);
      // distance between centers, normalized by page diagonal-ish
      const cx1 = front.x + front.w / 2, cy1 = front.y + front.h / 2;
      const cx2 = detectedFront.x + detectedFront.w / 2, cy2 = detectedFront.y + detectedFront.h / 2;
      const dist = Math.hypot((cx1 - cx2) / pageWidth, (cy1 - cy2) / pageHeight);
      const proximity = Math.max(0, 1 - dist / 0.35);
      combined = combined * 0.55 + iou * 0.20 + proximity * 0.25;
    }

    if (combined > bestScore) {
      bestScore = combined;
      best = { front, back, score: combined, variant: variant.name, frontScore, backScore, templateId: variant.templateId || null };
    }
  }
  if (!best) return null;
  // Require minimum content
  if (best.frontScore < 0.015) return null;
  return best;
}

function refineRectByTrimming(ctx, rect, width, height) {
  try {
    return trimWhitespace(ctx, rect, width, height, 242);
  } catch {
    return rect;
  }
}

function findSecondCard(canvas, ctx, width, height, frontRect) {
  // Look for another card-like region by scanning areas not overlapping front
  // Simple heuristic: check right side and below
  const candidates = [];

  // Right of front
  const rightX = frontRect.x + frontRect.w + Math.round(width * 0.01);
  if (rightX + frontRect.w * 0.6 < width) {
    const r = { x: rightX, y: frontRect.y, w: frontRect.w, h: frontRect.h };
    const ink = sampleRegionInk(ctx.getImageData(0,0,width,height).data, width, height, r.x, r.y, Math.min(r.w, width-r.x), Math.min(r.h, height-r.y));
    if (ink > 0.02) candidates.push({ ...r, ink });
  }

  // Below front
  const belowY = frontRect.y + frontRect.h + Math.round(height * 0.01);
  if (belowY + frontRect.h * 0.6 < height) {
    const r = { x: frontRect.x, y: belowY, w: frontRect.w, h: frontRect.h };
    const ink = sampleRegionInk(ctx.getImageData(0,0,width,height).data, width, height, r.x, r.y, Math.min(r.w, width-r.x), Math.min(r.h, height-r.y));
    if (ink > 0.02) candidates.push({ ...r, ink });
  }

  // Left of front
  const leftX = frontRect.x - frontRect.w - Math.round(width * 0.01);
  if (leftX >= 0) {
    const r = { x: leftX, y: frontRect.y, w: frontRect.w, h: frontRect.h };
    const ink = sampleRegionInk(ctx.getImageData(0,0,width,height).data, width, height, r.x, r.y, r.w, r.h);
    if (ink > 0.02) candidates.push({ ...r, ink });
  }

  // Above front
  const aboveY = frontRect.y - frontRect.h - Math.round(height * 0.01);
  if (aboveY >= 0) {
    const r = { x: frontRect.x, y: aboveY, w: frontRect.w, h: frontRect.h };
    const ink = sampleRegionInk(ctx.getImageData(0,0,width,height).data, width, height, r.x, r.y, r.w, r.h);
    if (ink > 0.02) candidates.push({ ...r, ink });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.ink - a.ink);
  return candidates[0];
}


// --- Content-preservation / crop-safety helpers (Phase 5) ---

function rectArea(r) { return Math.max(0, r.w) * Math.max(0, r.h); }

function rectIntersection(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const w = Math.max(0, x2 - x);
  const h = Math.max(0, y2 - y);
  return { x, y, w, h, area: w * h };
}

function rectIoU(a, b) {
  const inter = rectIntersection(a, b).area;
  const union = rectArea(a) + rectArea(b) - inter;
  return union > 0 ? inter / union : 0;
}

function getImageDataCached(ctx, width, height, _cache) {
  // Simple single-entry cache to avoid repeated getImageData() calls.
  if (_cache && _cache.img && _cache.width === width && _cache.height === height) return _cache.img;
  const img = ctx.getImageData(0, 0, width, height).data;
  if (_cache) { _cache.img = img; _cache.width = width; _cache.height = height; }
  return img;
}

function clampRectToCanvas(r, width, height) {
  if (!r) return r;
  const x = clamp(Math.round(r.x), 0, Math.max(0, width - 10));
  const y = clamp(Math.round(r.y), 0, Math.max(0, height - 10));
  const w = clamp(Math.round(r.w), 20, width - x);
  const h = clamp(Math.round(r.h), 20, height - y);
  return { x, y, w, h };
}

/**
 * Compute the bounding box of non-white content inside a search rect.
 * Returns null if no meaningful content is found.
 */
function findContentBounds(ctx, width, height, searchRect, options = {}) {
  const {
    whiteThreshold = 242,
    minInkPerRow = 2,
    minInkPerCol = 2,
    sampleStep = 2,
    cache = null,
  } = options;
  const img = getImageDataCached(ctx, width, height, cache);
  const sx = clamp(Math.floor(searchRect.x), 0, width - 1);
  const sy = clamp(Math.floor(searchRect.y), 0, height - 1);
  const ex = clamp(Math.floor(searchRect.x + searchRect.w), sx + 1, width);
  const ey = clamp(Math.floor(searchRect.y + searchRect.h), sy + 1, height);

  let top = -1, bottom = -1, left = -1, right = -1;

  for (let y = sy; y < ey; y += 1) {
    let ink = 0;
    for (let x = sx; x < ex; x += sampleStep) {
      const i = (y * width + x) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], whiteThreshold)) ink++;
      if (ink >= minInkPerRow) { top = y; break; }
    }
    if (top !== -1) break;
  }
  if (top === -1) return null;
  for (let y = ey - 1; y >= top; y -= 1) {
    let ink = 0;
    for (let x = sx; x < ex; x += sampleStep) {
      const i = (y * width + x) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], whiteThreshold)) ink++;
      if (ink >= minInkPerRow) { bottom = y; break; }
    }
    if (bottom !== -1) break;
  }
  for (let x = sx; x < ex; x += 1) {
    let ink = 0;
    for (let y = top; y <= bottom; y += sampleStep) {
      const i = (y * width + x) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], whiteThreshold)) ink++;
      if (ink >= minInkPerCol) { left = x; break; }
    }
    if (left !== -1) break;
  }
  for (let x = ex - 1; x >= left; x -= 1) {
    let ink = 0;
    for (let y = top; y <= bottom; y += sampleStep) {
      const i = (y * width + x) * 4;
      if (!isNearWhite(img[i], img[i + 1], img[i + 2], whiteThreshold)) ink++;
      if (ink >= minInkPerCol) { right = x; break; }
    }
    if (right !== -1) break;
  }
  if (left === -1 || right === -1 || bottom === -1) return null;
  return { x: left, y: top, w: (right - left + 1), h: (bottom - top + 1) };
}

/**
 * Expand a proposed crop rect so it fully contains visible content nearby.
 * This is the main safety net against bottom/top clipping.
 */
function expandRectToContentBounds(ctx, rect, width, height, options = {}) {
  const {
    searchMarginPx = Math.round(Math.max(width, height) * 0.02),
    paddingPx = Math.round(Math.max(width, height) * 0.004),
    maxExpandPx = Math.round(Math.max(width, height) * 0.06),
    whiteThreshold = 242,
    cache = null,
  } = options;
  if (!rect) return { rect, expanded: false, bounds: null, base: null };

  const base = clampRectToCanvas(rect, width, height);
  const search = clampRectToCanvas({
    x: base.x - searchMarginPx,
    y: base.y - searchMarginPx,
    w: base.w + searchMarginPx * 2,
    h: base.h + searchMarginPx * 2,
  }, width, height);
  const bounds = findContentBounds(ctx, width, height, search, { whiteThreshold, cache, minInkPerRow: 2, minInkPerCol: 2, sampleStep: 2 });
  if (!bounds) return { rect: base, expanded: false, bounds: null, base };

  // Expand to include content bounds + padding. Do NOT shrink below content bounds.
  const minX = Math.max(0, bounds.x - paddingPx);
  const minY = Math.max(0, bounds.y - paddingPx);
  const maxX2 = Math.min(width, bounds.x + bounds.w + paddingPx);
  const maxY2 = Math.min(height, bounds.y + bounds.h + paddingPx);

  let x = Math.min(base.x, minX);
  let y = Math.min(base.y, minY);
  let x2 = Math.max(base.x + base.w, maxX2);
  let y2 = Math.max(base.y + base.h, maxY2);

  // Limit runaway expansion. Only override the cap when the overflow is within
  // the search margin (real content near edge found by content-bounds scan).
  // If content bounds were found within the search area, trust them — the search
  // margin already constrains how far we look.
  const capOverridePx = Math.max(searchMarginPx, Math.round(Math.max(width, height) * 0.03));
  const clampLow = (val, limit, contentLimit) => {
    // val is the proposed expanded edge (smaller = further left/up)
    const capped = Math.max(val, limit);
    if (contentLimit < limit && (limit - contentLimit) <= capOverridePx) return contentLimit; // real overflow within search margin
    return capped;
  };
  const clampHigh = (val, limit, contentLimit) => {
    const capped = Math.min(val, limit);
    if (contentLimit > limit && (contentLimit - limit) <= capOverridePx) return contentLimit;
    return capped;
  };
  x = clampLow(x, base.x - maxExpandPx, minX);
  y = clampLow(y, base.y - maxExpandPx, minY);
  x2 = clampHigh(x2, base.x + base.w + maxExpandPx, maxX2);
  y2 = clampHigh(y2, base.y + base.h + maxExpandPx, maxY2);

  const expandedRect = clampRectToCanvas({ x, y, w: x2 - x, h: y2 - y }, width, height);
  const expanded = (expandedRect.x < base.x - 1) || (expandedRect.y < base.y - 1) || (expandedRect.x + expandedRect.w > base.x + base.w + 1) || (expandedRect.y + expandedRect.h > base.y + base.h + 1);
  return { rect: expandedRect, expanded, bounds, base };
}

/**
 * Ensure a crop rect has at least the CR80 aspect ratio coverage around its center.
 * Prevents a too-short rect from clipping top/bottom content.
 */
function ensureMinCardAspect(rect, width, height, options = {}) {
  const { aspect = CR80.aspect, paddingRatio = 0.02, maxExpandRatio = 0.12 } = options;
  if (!rect) return rect;
  const r = clampRectToCanvas(rect, width, height);
  const minHFromW = r.w / aspect;
  const minWFromH = r.h * aspect;
  let { x, y, w, h } = r;

  // If too short for its width (common clipping bug), expand height.
  if (h < minHFromW * 0.97) {
    const targetH = Math.min(height, Math.round(minHFromW * (1 + paddingRatio)));
    const extra = targetH - h;
    y = Math.round(y - extra / 2);
    h = targetH;
  }
  // If too narrow for its height, expand width.
  if (w < minWFromH * 0.97) {
    const targetW = Math.min(width, Math.round(minWFromH * (1 + paddingRatio)));
    const extra = targetW - w;
    x = Math.round(x - extra / 2);
    w = targetW;
  }

  // Cap expansion to avoid runaway growth.
  const maxW = Math.round(r.w * (1 + maxExpandRatio) + width * 0.01);
  const maxH = Math.round(r.h * (1 + maxExpandRatio) + height * 0.01);
  if (w > maxW) { const d = w - maxW; x += Math.round(d / 2); w = maxW; }
  if (h > maxH) { const d = h - maxH; y += Math.round(d / 2); h = maxH; }

  return clampRectToCanvas({ x, y, w, h }, width, height);
}

/**
 * Validate a card crop: ensures content is not clipped on any side.
 * Returns { ok, issues, adjustedRect, metrics }.
 */
function validateAndRepairCardCrop(ctx, rect, width, height, options = {}) {
  const {
    side = 'front',
    cardType = null,
    minContentCoverage = 0.985,
    paddingPx = Math.max(4, Math.round(Math.min(width, height) * 0.004)),
    cache = null,
  } = options;
  const issues = [];
  if (!rect) return { ok: false, issues: ['missing_rect'], adjustedRect: rect, metrics: null };

  // 1) Ensure aspect-correct minimum (prevents too-short profile crops).
  let adjusted = ensureMinCardAspect(rect, width, height, { aspect: CR80.aspect, paddingRatio: 0.015 });

  // 2) Expand to include visible content bounds.
  // Use generous margins so we don't miss bottom number strips / QR / edge text.
  // (Content bounds still require actual non-white pixels.)
  const marginFactor = cardType === 'aadhaar' ? 0.04 : 0.03;
  const maxExpandFactor = cardType === 'aadhaar' ? 0.12 : 0.10;
  const expanded = expandRectToContentBounds(ctx, adjusted, width, height, {
    searchMarginPx: Math.round(Math.max(width, height) * marginFactor),
    paddingPx,
    maxExpandPx: Math.round(Math.max(width, height) * maxExpandFactor),
    whiteThreshold: 242,
    cache,
  });
  adjusted = expanded.rect;

  // 3) Re-apply min aspect after expansion.
  adjusted = ensureMinCardAspect(adjusted, width, height, { aspect: CR80.aspect, paddingRatio: 0.01 });

  // 4) Final clamp & content-bounds check.
  adjusted = clampRectToCanvas(adjusted, width, height);
  const boundsSearchMargin = Math.round(Math.max(width, height) * (cardType === 'aadhaar' ? 0.04 : 0.03));
  const bounds = expanded.bounds || findContentBounds(ctx, width, height, padRect(adjusted, boundsSearchMargin, width, height), { whiteThreshold: 242, cache });

  let coverage = 1;
  let bottomSafe = true;
  let topSafe = true;
  let leftSafe = true;
  let rightSafe = true;
  if (bounds) {
    const inter = rectIntersection(adjusted, bounds);
    coverage = bounds.w * bounds.h > 0 ? inter.area / (bounds.w * bounds.h) : 1;
    const tol = Math.max(2, Math.round(Math.min(width, height) * 0.002));
    leftSafe = adjusted.x <= bounds.x + tol;
    rightSafe = (adjusted.x + adjusted.w) >= (bounds.x + bounds.w - tol);
    topSafe = adjusted.y <= bounds.y + tol;
    bottomSafe = (adjusted.y + adjusted.h) >= (bounds.y + bounds.h - tol);
    if (!leftSafe) issues.push('content_clipped_left');
    if (!rightSafe) issues.push('content_clipped_right');
    if (!topSafe) issues.push('content_clipped_top');
    if (!bottomSafe) issues.push('content_clipped_bottom');
    if (coverage < minContentCoverage) issues.push('content_coverage_low');
  }

  // 5) If still clipping content, force-expand to bounds.
  if (bounds && (!leftSafe || !rightSafe || !topSafe || !bottomSafe)) {
    adjusted = clampRectToCanvas({
      x: Math.min(adjusted.x, bounds.x - paddingPx),
      y: Math.min(adjusted.y, bounds.y - paddingPx),
      w: Math.max(adjusted.x + adjusted.w, bounds.x + bounds.w + paddingPx) - Math.min(adjusted.x, bounds.x - paddingPx),
      h: Math.max(adjusted.y + adjusted.h, bounds.y + bounds.h + paddingPx) - Math.min(adjusted.y, bounds.y - paddingPx),
    }, width, height);
    // Re-check
    const inter2 = rectIntersection(adjusted, bounds);
    coverage = bounds.w * bounds.h > 0 ? inter2.area / (bounds.w * bounds.h) : 1;
    const tol = Math.max(2, Math.round(Math.min(width, height) * 0.002));
    leftSafe = adjusted.x <= bounds.x + tol;
    rightSafe = (adjusted.x + adjusted.w) >= (bounds.x + bounds.w - tol);
    topSafe = adjusted.y <= bounds.y + tol;
    bottomSafe = (adjusted.y + adjusted.h) >= (bounds.y + bounds.h - tol);
  }

  // Aadhaar-specific: number area is near the bottom of the front card.
  // We don't read the number (privacy); we just ensure the bottom content is safe.
  let numberAreaSafe = true;
  let qrAreaSafe = true;
  if (cardType === 'aadhaar') {
    if (side === 'front') {
      numberAreaSafe = bottomSafe;
      if (!numberAreaSafe) issues.push('aadhaar_number_area_at_risk');
    } else {
      qrAreaSafe = topSafe && bottomSafe && leftSafe && rightSafe;
      if (!qrAreaSafe) issues.push('aadhaar_back_content_at_risk');
    }
  }

  const ok = issues.length === 0 && coverage >= minContentCoverage;
  return {
    ok,
    issues,
    adjustedRect: adjusted,
    metrics: {
      coverage,
      topSafe, bottomSafe, leftSafe, rightSafe,
      numberAreaSafe,
      qrAreaSafe,
      contentBounds: bounds,
      originalRect: rect,
    },
  };
}

function fallbackCropRect(width, height, cardType, side) {
  const pageW = width;
  const pageH = height;
  const aspect = pageW / pageH;
  // If it doesn't look like an A4-like page, just return the whole image
  const isPageLike = aspect > 0.55 && aspect < 0.9; // portrait page
  const isLandscapePage = aspect > 1.1 && aspect < 1.8;

  // Card type specific hints (proportions of page)
  // NOTE: Aadhaar hint is CR80-aspect-correct (h ~= w*210/CR80.aspect/297). 
  // Content-preservation validation will still expand if actual content extends beyond.
  const hints = {
    aadhaar:    { y: 0.690, h: 0.200, leftX: 0.040, rightX: 0.515, w: 0.445 },
    pan:        { y: 0.120, h: 0.150, leftX: 0.040, rightX: 0.520, w: 0.44 },
    voter:      { y: 0.060, h: 0.170, leftX: 0.040, rightX: 0.520, w: 0.44 },
    dl:         { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    ayushman:   { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    abha:       { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    eshram:     { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    uan:        { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    udid:       { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    kisan:      { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    labour:     { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    apaar:      { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    pmjay:      { y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
    health10lakh:{ y: 0.100, h: 0.160, leftX: 0.040, rightX: 0.520, w: 0.44 },
  };

  const hint = hints[cardType] || { y: 0.55, h: 0.15, leftX: 0.06, rightX: 0.52, w: 0.42 };

  let cardW = Math.round(pageW * hint.w);
  let cardH = Math.round(cardW / CR80.aspect);
  // If computed height is too tall for the hint band, use height
  const maxH = Math.round(pageH * hint.h);
  if (cardH > maxH * 1.4 && maxH > 0) {
    cardH = maxH;
    cardW = Math.round(cardH * CR80.aspect);
  }

  const topY = Math.round(pageH * hint.y);
  const leftX = Math.round(pageW * hint.leftX);
  const rightX = Math.round(pageW * hint.rightX);

  if (side === 'front') {
    return { x: clamp(leftX, 0, pageW - 50), y: clamp(topY, 0, pageH - 50), w: Math.min(cardW, pageW - leftX), h: Math.min(cardH, pageH - topY) };
  }
  return { x: clamp(rightX, 0, pageW - 50), y: clamp(topY, 0, pageH - 50), w: Math.min(cardW, pageW - rightX), h: Math.min(cardH, pageH - topY) };
}


/**
 * Main: process an uploaded file into front/back card canvases.
 */


/**
 * Main: process an uploaded file into front/back card canvases.
 *
 * Phase 3: uses the engine for validation/loading/rendering, returns coordinate
 * metadata for debugging/calibration, and reports real progress stages.
 */
export async function processCardFile(file, { password = '', cardType = null, scale = 3, onProgress = null, pageNumber = 1, adminTemplate = null } = {}) {
  const report = (stage, percent, message, extra = {}) => {
    try { if (typeof onProgress === 'function') onProgress({ stage, percent, message, ...extra }); } catch { /* never break processing */ }
  };

  report('validating', 5, 'Checking file...');
  // Render full source page/canvas via Phase 3 engine (validates signature, handles password/worker).
  report('loading', 15, isPdf(file) ? 'Loading PDF...' : 'Loading image...');
  const rendered = await renderFileToCanvas(file, { scale, password, onProgress: (p) => {
    // Map PDF.js load progress (0-100ish) into 15-40 range
    if (p && typeof p.loaded === 'number' && typeof p.total === 'number' && p.total > 0) {
      const pct = 15 + Math.min(25, Math.round((p.loaded / p.total) * 25));
      report('loading', pct, 'Loading PDF data...');
    }
  }, pageNumber });

  const { canvas, ctx, width, height } = rendered;
  const renderMetadata = rendered.metadata || null;
  const fileKind = rendered.fileKind || (rendered.kind ? { kind: rendered.kind } : null);

  report('rendered', 45, 'Page rendered. Reading document structure...');

  // Phase 4: extract text markers (PDF only). Do NOT log or store raw personal text.
  let textExtraction = { hasTextLayer: false, charCount: 0, itemCount: 0 };
  let extractedText = '';
  const isPdfDoc = (fileKind?.kind === 'pdf') || isPdf(file);
  if (isPdfDoc && rendered.handle) {
    try {
      report('analyzing', 48, 'Analyzing document text...');
      const te = await extractPdfPageText(rendered.handle, pageNumber, { maxChars: 20000 });
      textExtraction = {
        hasTextLayer: !!te.hasTextLayer,
        charCount: te.charCount || 0,
        itemCount: te.itemCount || 0,
        pageNumber: te.pageNumber || pageNumber,
      };
      extractedText = te.text || '';
    } catch (e) {
      // Text extraction is best-effort only.
      textExtraction = { hasTextLayer: false, charCount: 0, itemCount: 0, error: String(e?.message || e) };
      extractedText = '';
    }
  }

  report('analyzing', 50, 'Analyzing document layout...');

  // Admin-configured template (highest priority when active for this card type).
  const adminTpl = (adminTemplate && adminTemplate.crop?.front && (adminTemplate.crop?.back || adminTemplate.singleSided || adminTemplate.backRect === null) && (!cardType || adminTemplate.category === cardType))
    ? adminTemplate
    : null;
  if (adminTpl) {
    try {
      report('detecting', 60, 'Applying admin-configured template...');
      const frontPageNum = Math.max(1, Number(adminTpl.frontPage || pageNumber || 1));
      const backPageNum = Math.max(1, Number(adminTpl.backPage || pageNumber || 1));
      // Render front page
      const frontRendered = (frontPageNum === (rendered.metadata?.pageNumber || pageNumber))
        ? rendered
        : await renderFileToCanvas(file, { scale, password, pageNumber: frontPageNum, onProgress: null });
      const backRendered = (backPageNum === (frontRendered.metadata?.pageNumber || frontPageNum))
        ? frontRendered
        : await renderFileToCanvas(file, { scale, password, pageNumber: backPageNum, onProgress: null });

      const frontSrcCanvas = frontRendered.canvas;
      const backSrcCanvas = backRendered.canvas;
      const frontW = frontRendered.width;
      const frontH = frontRendered.height;
      const backW = backRendered.width;
      const backH = backRendered.height;

      const frontRect = normalizedToPixelRect(adminTpl.crop.front, frontW, frontH);
      const hasBack = !!(adminTpl.crop.back && !adminTpl.singleSided);
      const backRect = hasBack ? normalizedToPixelRect(adminTpl.crop.back, backW, backH) : null;
      // Clamp
      const clampR = (r, w, h) => ({
        x: clamp(Math.round(r.x), 0, w - 10),
        y: clamp(Math.round(r.y), 0, h - 10),
        w: clamp(Math.round(r.w), 20, w - clamp(Math.round(r.x),0,w-10)),
        h: clamp(Math.round(r.h), 20, h - clamp(Math.round(r.y),0,h-10)),
      });
      const fR = clampR(frontRect, frontW, frontH);
      const bR = backRect ? clampR(backRect, backW, backH) : null;

      const frontCanvas = cropToCard(frontSrcCanvas, fR);
      let backCanvas;
      if (bR) {
        backCanvas = cropToCard(backSrcCanvas, bR);
      } else {
        // Single-sided template: produce a blank back canvas (no fabricated content, no text labels).
        backCanvas = document.createElement('canvas');
        backCanvas.width = frontCanvas.width;
        backCanvas.height = frontCanvas.height;
        const bctx = backCanvas.getContext('2d');
        bctx.fillStyle = '#ffffff';
        bctx.fillRect(0, 0, backCanvas.width, backCanvas.height);
      }

      // Build minimal debug/validation info
      const cropValidation = {
        front: { ok: true, issues: [], metrics: { source: 'admin-template' }, before: null, after: fR },
        back: { ok: true, issues: hasBack ? [] : ['Single-sided template (no back crop)'], metrics: { source: 'admin-template' }, before: null, after: bR || { x:0,y:0,w:0,h:0, note:'single-sided' } },
        warnings: hasBack ? [] : ['Single-sided template: no back side crop configured.'],
      };

      try { if (frontRendered !== rendered) await releaseRenderedDocument({ handle: frontRendered.handle, pdf: frontRendered.pdf }); } catch {}
      try { if (backRendered !== rendered && backRendered !== frontRendered) await releaseRenderedDocument({ handle: backRendered.handle, pdf: backRendered.pdf }); } catch {}
      try { await releaseRenderedDocument({ handle: rendered.handle, pdf: rendered.pdf }); } catch {}

      report('done', 100, 'Done');
      return {
        sourceCanvas: frontSrcCanvas,
        frontCanvas,
        backCanvas,
        frontRect: fR,
        backRect: bR,
        width: frontW,
        height: frontH,
        method: 'admin-template',
        metadata: frontRendered.metadata || renderMetadata,
        mapping: {
          adminTemplateId: adminTpl.id,
          adminTemplateName: adminTpl.name || adminTpl.version || null,
          frontPage: frontPageNum,
          backPage: hasBack ? backPageNum : null,
          singleSided: !hasBack,
          front: { canvasPx: fR, normalized: adminTpl.crop.front },
          back: hasBack ? { canvasPx: bR, normalized: adminTpl.crop.back } : null,
        },
        fileKind,
        workerUsed: rendered.workerUsed ?? null,
        recognition: { detected: true, category: adminTpl.category, confidence: 1, method: 'admin-template', selectedTemplateId: adminTpl.id, requiresManualSelection: false },
        textExtraction,
        cropValidation,
        cropConfidence: 'high',
        templateUsed: { id: adminTpl.id, category: adminTpl.category, issuer: adminTpl.issuer || null, version: adminTpl.version || null, status: adminTpl.status || 'active', variantName: adminTpl.name || 'admin-template' },
      };
    } catch (e) {
      console.warn('Admin template application failed, falling back to auto-detection:', e);
      // fall through to normal detection
    }
  }

  // Case 1: the image itself is already a card or a pair
  let whole = null;
  try { whole = detectWholeImageAsCard(width, height); } catch (e) { console.warn('whole-image detect failed', e); }
  let frontRect = null;
  let backRect = null;
  let method = 'auto';
  let aadhaarCropConfidence = 'high';

  if (whole) {
    frontRect = whole.front;
    backRect = whole.back;
    method = 'whole-image';
  } else {
    // Full-page PDF/image: try profile + auto-detection and pick the best.
    report('detecting', 55, 'Detecting card layout...');
    const imgData = ctx.getImageData(0, 0, width, height).data;
    const candidates = [];

    // B) General auto-detection on full page
    try {
      const regions = detectCardRegions(canvas, ctx, width, height, { cardType });
      const trimmed = regions.map(r => {
        try { return { ...trimWhitespace(ctx, r, width, height, 242), score: r.score }; }
        catch { return r; }
      });
      const picked = pickFrontBack(trimmed, width, height);
      if (picked.front) {
        const fInk = scoreRectInk(imgData, width, height, picked.front);
        const bInk = picked.back ? scoreRectInk(imgData, width, height, picked.back) : 0;
        const fShape = cardShapeScore(picked.front);
        const bShape = picked.back ? cardShapeScore(picked.back) : 0.5;
        const fScore = fInk * fShape;
        const bScore = bInk * bShape;
        candidates.push({
          source: 'auto',
          front: picked.front,
          back: picked.back || null,
          score: fScore * 0.6 + bScore * 0.4,
          frontScore: fScore,
          backScore: bScore,
        });
      }
    } catch (e) {
      console.warn('Auto-detect failed', e);
    }

    // C) Bottom-strip detection (common for Aadhaar cutout at bottom)
    try {
      report('detecting', 62, 'Scanning lower page area...');
      const stripTop = Math.round(height * 0.40);
      const stripH = height - stripTop;
      const strip = ctx.getImageData(0, stripTop, width, stripH);
      const stripCanvas = document.createElement('canvas');
      stripCanvas.width = width;
      stripCanvas.height = stripH;
      const stripCtx = stripCanvas.getContext('2d', { willReadFrequently: true });
      stripCtx.putImageData(strip, 0, 0);
      const stripRegions = detectCardRegions(stripCanvas, stripCtx, width, stripH, { cardType });
      const stripTrimmed = stripRegions.map(r => {
        try {
          const t = trimWhitespace(stripCtx, r, width, stripH, 242);
          return { ...t, y: t.y + stripTop, score: r.score };
        } catch { return { ...r, y: r.y + stripTop }; }
      });
      const stripPicked = pickFrontBack(stripTrimmed, width, height);
      if (stripPicked.front) {
        const fInk = scoreRectInk(imgData, width, height, stripPicked.front);
        const bInk = stripPicked.back ? scoreRectInk(imgData, width, height, stripPicked.back) : 0;
        const fShape = cardShapeScore(stripPicked.front);
        const bShape = stripPicked.back ? cardShapeScore(stripPicked.back) : 0.5;
        const fScore = fInk * fShape;
        const bScore = bInk * bShape;
        candidates.push({
          source: 'bottom-strip',
          front: stripPicked.front,
          back: stripPicked.back || null,
          score: fScore * 0.6 + bScore * 0.4,
          frontScore: fScore,
          backScore: bScore,
        });
      }
      releaseCanvas(stripCanvas);
    } catch (e) {
      console.warn('bottom-strip detection failed', e);
    }

    // D) Top-strip detection (common for PAN/Voter/DL at top of page)
    // DISABLED for Aadhaar: top strip often contains the Aadhaar document header/instructions,
    // which was causing wrong "top area" crops. Full-page auto-detection already finds
    // top-layout Aadhaar cards (e.g. masked top) when present.
    if (cardType !== 'aadhaar') {
      try {
        report('detecting', 68, 'Scanning upper page area...');
        const stripH = Math.round(height * 0.55);
        const strip = ctx.getImageData(0, 0, width, stripH);
        const stripCanvas = document.createElement('canvas');
        stripCanvas.width = width;
        stripCanvas.height = stripH;
        const stripCtx = stripCanvas.getContext('2d', { willReadFrequently: true });
        stripCtx.putImageData(strip, 0, 0);
        const stripRegions = detectCardRegions(stripCanvas, stripCtx, width, stripH, { cardType });
        const stripTrimmed = stripRegions.map(r => {
          try { return { ...trimWhitespace(stripCtx, r, width, stripH, 242), score: r.score }; }
          catch { return r; }
        });
        const stripPicked = pickFrontBack(stripTrimmed, width, height);
        if (stripPicked.front) {
          const fInk = scoreRectInk(imgData, width, height, stripPicked.front);
          const bInk = stripPicked.back ? scoreRectInk(imgData, width, height, stripPicked.back) : 0;
          const fShape = cardShapeScore(stripPicked.front);
          const bShape = stripPicked.back ? cardShapeScore(stripPicked.back) : 0.5;
          const fScore = fInk * fShape;
          const bScore = bInk * bShape;
          candidates.push({
            source: 'top-strip',
            front: stripPicked.front,
            back: stripPicked.back || null,
            score: fScore * 0.6 + bScore * 0.4,
            frontScore: fScore,
            backScore: bScore,
          });
        }
        releaseCanvas(stripCanvas);
      } catch (e) {
        console.warn('top-strip detection failed', e);
      }
    }

    // A) Profile-based candidates (known layouts for this card type)
    // Evaluated AFTER auto-detection so we can prefer variants closest to detected regions.
    // Guard: skip portrait-A4 band profile variants on landscape pages (e.g. rotated A4 scans).
    // Our A4 cutout profiles assume portrait page coordinates; on landscape pages they are wrong.
    try {
      const profile = getProfileForCardType(cardType);
      const pageIsLandscape = width > height * 1.15;
      const profileIsPortraitA4Band = !!(profile?.variants?.length); // all current A4 cutout profiles are portrait-band layouts
      if (profile && !(pageIsLandscape && profileIsPortraitA4Band)) {
        // Pick the best non-profile detected front as proximity anchor.
        const nonProfile = candidates.filter(c => c.front && c.frontScore > 0.01);
        nonProfile.sort((a, b) => (b.score || 0) - (a.score || 0));
        const cardShaped = nonProfile.filter(c => cardShapeScore(c.front) > 0.35);
        const detectedFront = (cardShaped[0] || nonProfile[0])?.front || null;
        const bestProfile = pickBestProfileVariant(profile, imgData, width, height, { detectedFront, pageWidth: width, pageHeight: height });
        if (bestProfile && bestProfile.score > 0.015) {
          candidates.push({
            source: 'profile',
            front: bestProfile.front,
            back: bestProfile.back,
            score: bestProfile.score,
            frontScore: bestProfile.frontScore,
            backScore: bestProfile.backScore,
            variant: bestProfile.variant,
            templateId: bestProfile.templateId || null,
          });
        }
      } else if (profile && pageIsLandscape && profileIsPortraitA4Band) {
        console.warn('Skipping portrait-A4 profile candidates for landscape page (possible rotated scan) — manual review may be needed.');
      }
    } catch (e) {
      console.warn('Profile candidate failed', e);
    }

    // Pick the best candidate
    // Prefer candidates that have both front and back with decent content.
    const valid = candidates.filter(c => c.front && (c.frontScore || 0) > 0.01);
    valid.sort((a, b) => {
      const aHasBack = a.back && (a.backScore || 0) > 0.01 ? 1 : 0;
      const bHasBack = b.back && (b.backScore || 0) > 0.01 ? 1 : 0;
      if (aHasBack !== bHasBack) return bHasBack - aHasBack;

      // CRITICAL: Prefer strong auto-detected card-shaped candidates over fixed profile
      // positions. Fixed profiles can be "close but wrong" for real-world layout variants
      // (shifted up/down), causing the crop to include header/top area and clip the
      // bottom/number area. Auto-detection is based on actual page content.
      const aStrongDetect = a.source !== 'profile' && cardShapeScore(a.front) > 0.55 && (a.frontScore || 0) > 0.03 ? 1 : 0;
      const bStrongDetect = b.source !== 'profile' && cardShapeScore(b.front) > 0.55 && (b.frontScore || 0) > 0.03 ? 1 : 0;
      if (aStrongDetect !== bStrongDetect) return bStrongDetect - aStrongDetect;

      // Prefer profile only as tiebreaker when no strong detection exists.
      const aProfileBonus = a.source === 'profile' ? 0.015 : 0;
      const bProfileBonus = b.source === 'profile' ? 0.015 : 0;
      return (b.score + bProfileBonus) - (a.score + aProfileBonus);
    });

    const chosen = valid[0] || null;
    if (chosen) {
      frontRect = chosen.front;
      backRect = chosen.back;
      method = chosen.source;
    }

    // Confidence gate for Aadhaar: if no strong card-shaped auto detection was found,
    // do not silently trust a guessed profile/heuristic crop.
    if (cardType === 'aadhaar') {
      const strongDetected = valid.find(c => c.source !== 'profile' && cardShapeScore(c.front) > 0.55 && (c.frontScore || 0) > 0.03);
      const hasGoodBack = chosen?.back && (chosen.backScore || 0) > 0.01 && cardShapeScore(chosen.back) > 0.45;
      if (!strongDetected) {
        aadhaarCropConfidence = 'low';
      } else if (!hasGoodBack) {
        aadhaarCropConfidence = 'medium';
      }
    }

    // If we got a front but no back, try to find a matching back near it
    if (frontRect && !backRect) {
      try {
        backRect = findSecondCard(canvas, ctx, width, height, frontRect);
      } catch (e) {
        console.warn('second card detection failed', e);
      }
    }

    // NOTE: do not shrink-trim blindly here; content-preservation validation
    // runs after template matching and will safely expand/adjust as needed.
  }

  report('matching', 74, 'Matching document template...');
  // Phase 4: recognition (evidence-based). Does NOT override explicit user-selected category.
  let recognition = null;
  try {
    const frontShapeOk = frontRect ? cardShapeScore(frontRect) > 0.35 : false;
    const layoutFeatures = extractLayoutFeatures({ width, height, frontRect: frontShapeOk ? frontRect : null, backRect: frontShapeOk ? backRect : null, regions: [] });
    // enrich with orientation/page count metadata
    const pageMeta = renderMetadata || {};
    const pageInfo = {
      widthPt: pageMeta.pageWidthPt,
      heightPt: pageMeta.pageHeightPt,
      numPages: pageMeta.numPages || rendered.pageCount || 1,
      orientation: layoutFeatures.orientation,
    };
    recognition = identifyDocumentTemplate({
      text: extractedText,
      page: pageInfo,
      layout: layoutFeatures,
      userSelectedCategory: cardType || null,
    });
    // Attach explicit user selection info for UI (override)
    if (cardType) {
      recognition.userOverrideCategory = cardType;
      recognition.userSelectedCategory = cardType;
      recognition.selectionOverriddenByUser = true;
      // Keep detected category as informational; do not replace user's choice.
    } else {
      recognition.selectionOverriddenByUser = false;
    }
    // If the user selected a category, also select best template within that category.
    if (cardType) {
      const selectedTemplate = selectTemplateForCategory(cardType, { text: extractedText, page: pageInfo, layout: layoutFeatures });
      recognition.selectedCategoryTemplate = selectedTemplate ? {
        templateId: selectedTemplate.id,
        category: selectedTemplate.category,
        issuer: selectedTemplate.issuer,
        version: selectedTemplate.version,
        status: selectedTemplate.status,
        variantName: selectedTemplate.layout?.variantName || null,
      } : null;
    } else {
      recognition.selectedCategoryTemplate = null;
    }
  } catch (e) {
    console.warn('Document recognition failed (non-blocking):', e);
    recognition = {
      detected: false,
      category: null,
      selectedTemplateId: null,
      confidence: 0,
      confidenceLabel: 'very_low',
      alternatives: [],
      evidence: { summary: 'Recognition failed (non-blocking).' },
      requiresManualSelection: true,
      reason: 'recognition_error',
      error: String(e?.message || e),
    };
  }

  report('cropping', 78, recognition?.detected ? `Template matched (${recognition.category}). Preparing crop...` : 'Preparing card crop...');

  // --- Template-driven crop selection (Phase 4/5 integration) ---
  // If we have a user-selected card type (or confident detection), prefer the
  // best template/profile crop for that category, then validate/repair against
  // actual page content. This prevents "correct template, wrong coordinates".
  const activeCardType = cardType || recognition?.category || null;
  const templateSelection = (() => {
    try {
      if (!activeCardType) return null;
      const shapeOk = frontRect ? cardShapeScore(frontRect) > 0.35 : false;
      const t = selectTemplateForCategory(activeCardType, { text: extractedText, page: renderMetadata ? { widthPt: renderMetadata.pageWidthPt, heightPt: renderMetadata.pageHeightPt, numPages: renderMetadata.numPages || 1 } : {}, layout: extractLayoutFeatures({ width, height, frontRect: shapeOk ? frontRect : null, backRect: shapeOk ? backRect : null, regions: [] }) });
      // Guard: do not force a portrait-A4 band template onto a landscape/rotated page.
      // Our Aadhaar A4 templates assume portrait A4 coordinates; on landscape pages
      // (e.g. rotated scans) applying them produces wrong crops.
      const isPortraitBandTemplate = !!(t && (t.layout?.orientation === 'portrait' || ['top','middle','bottom'].includes(t.layout?.band)));
      if (t && isPortraitBandTemplate && width > height * 1.15) {
        return null;
      }
      return t;
    } catch { return null; }
  })();

  // Operator-saved geometry override (geometry only, no personal data).
  const operatorOverride = (() => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const keys = [];
      if (templateSelection?.id) keys.push(`netcafe_template_override_${templateSelection.id}`);
      if (activeCardType) keys.push(`netcafe_template_override_${activeCardType}`);
      for (const k of keys) {
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const crop = parsed?.crop;
        if (crop?.front && crop?.back && [crop.front, crop.back].every(r => [r.x,r.y,r.w,r.h].every(v => typeof v === 'number' && v >= 0 && v <= 1))) {
          return { key: k, ...parsed };
        }
      }
      return null;
    } catch { return null; }
  })();

  // If a calibrated/preliminary template exists for the active type, compute its rects.
  let templateRects = null;
  if (operatorOverride?.crop?.front && operatorOverride?.crop?.back) {
    templateRects = {
      templateId: operatorOverride.templateId || templateSelection?.id || activeCardType,
      variantName: (templateSelection?.layout?.variantName || templateSelection?.id || activeCardType) + ' (operator-override)',
      front: normalizedToPixelRect(operatorOverride.crop.front, width, height),
      back: normalizedToPixelRect(operatorOverride.crop.back, width, height),
      status: 'operator-override',
      source: 'operator-override',
    };
  } else if (templateSelection?.layout?.crop?.front && templateSelection?.layout?.crop?.back) {
    templateRects = {
      templateId: templateSelection.id,
      variantName: templateSelection.layout.variantName || templateSelection.id,
      front: normalizedToPixelRect(templateSelection.layout.crop.front, width, height),
      back: normalizedToPixelRect(templateSelection.layout.crop.back, width, height),
      status: templateSelection.status,
    };
  }

  // Fallback: if nothing detected, use profile hint or generic heuristic
  if (!frontRect) {
    if (templateRects) {
      frontRect = templateRects.front;
      backRect = backRect || templateRects.back;
      method = 'template';
    } else {
      const profile = getProfileForCardType(activeCardType);
      const pageIsLandscape = width > height * 1.15;
      const profileIsPortraitA4Band = !!(profile?.variants?.length); // portrait A4 cutout profiles
      if (profile && profile.variants && profile.variants[0] && !(pageIsLandscape && profileIsPortraitA4Band)) {
        const v = profile.variants[0];
        frontRect = normalizedToPixelRect(v.front, width, height);
        backRect = backRect || normalizedToPixelRect(v.back, width, height);
        method = 'profile-fallback';
      } else {
        frontRect = fallbackCropRect(width, height, activeCardType, 'front');
        backRect = backRect || fallbackCropRect(width, height, activeCardType, 'back');
        method = 'heuristic-fallback';
      }
    }
  }

  // If we used auto-detection but have a template for the same type, sanity-check:
  // when auto result is clearly too small/too short vs CR80 aspect, prefer template.
  // Operator override (geometry-only) always wins over auto-detection.
  if (frontRect && templateRects && method !== 'whole-image') {
    if (operatorOverride) {
      frontRect = templateRects.front;
      backRect = templateRects.back;
      method = 'operator-override';
    } else {
      const aspect = frontRect.w / Math.max(1, frontRect.h);
      const looksTooShort = frontRect.h < (frontRect.w / CR80.aspect) * 0.82;
      const looksTooSmall = (frontRect.w * frontRect.h) < width * height * 0.01;
      const pageIsLandscape = width > height * 1.15;
      const templateIsPortraitBand = !!(templateSelection?.layout?.orientation === 'portrait' || ['top','middle','bottom'].includes(templateSelection?.layout?.band));
      // Do not force portrait-A4 band template rects onto a landscape/rotated page.
      if ((looksTooShort || looksTooSmall) && method !== 'template' && !(pageIsLandscape && templateIsPortraitBand)) {
        frontRect = templateRects.front;
        backRect = backRect || templateRects.back;
        method = 'template-safety';
      }
    }
  }

  // If front detected but still no back, try to find second
  if (frontRect && !backRect) {
    try {
      backRect = findSecondCard(canvas, ctx, width, height, frontRect);
    } catch (e) {
      console.warn('second card detection failed', e);
    }
  }

  // If we have a template but no back found, use template back.
  if (frontRect && !backRect && templateRects?.back) {
    backRect = templateRects.back;
  }

  // --- Content-preservation validation (Phase 5 critical safety net) ---
  // Never clip card content. Expand to content bounds and ensure CR80 aspect.
  report('validating', 84, 'Validating crop boundaries...');
  const imgDataCache = { img: null, width, height };
  let cropValidation = { front: null, back: null, warnings: [] };

  const shouldValidate = method !== 'whole-image';
  if (frontRect && shouldValidate) {
    try {
      const v = validateAndRepairCardCrop(ctx, frontRect, width, height, { side: 'front', cardType: activeCardType, cache: imgDataCache });
      cropValidation.front = { ok: v.ok, issues: v.issues, metrics: v.metrics, before: frontRect, after: v.adjustedRect };
      frontRect = v.adjustedRect;
      if (!v.ok) cropValidation.warnings.push(`Front crop adjusted for content safety (${v.issues.join(', ')})`);
    } catch (e) {
      console.warn('Front crop validation failed (non-blocking):', e);
      cropValidation.warnings.push('Front crop validation error (non-blocking)');
    }
  }
  if (backRect && shouldValidate) {
    try {
      const v = validateAndRepairCardCrop(ctx, backRect, width, height, { side: 'back', cardType: activeCardType, cache: imgDataCache });
      cropValidation.back = { ok: v.ok, issues: v.issues, metrics: v.metrics, before: backRect, after: v.adjustedRect };
      backRect = v.adjustedRect;
      if (!v.ok) cropValidation.warnings.push(`Back crop adjusted for content safety (${v.issues.join(', ')})`);
    } catch (e) {
      console.warn('Back crop validation failed (non-blocking):', e);
      cropValidation.warnings.push('Back crop validation error (non-blocking)');
    }
  }

  // Aadhaar confidence gate: never silently produce a wrong crop.
  const isAadhaarFlow = (activeCardType === 'aadhaar' || cardType === 'aadhaar');
  if (isAadhaarFlow && aadhaarCropConfidence === 'low') {
    cropValidation.warnings.push('Could not confidently identify the Aadhaar card. Please review the crop.');
  } else if (isAadhaarFlow && aadhaarCropConfidence === 'medium') {
    cropValidation.warnings.push('Aadhaar card detected, but back side was not confidently identified. Please review the crop.');
  }

  // Final safety clamp
  const clampRect = (r) => {
    if (!r) return r;
    const x = clamp(Math.round(r.x), 0, width - 10);
    const y = clamp(Math.round(r.y), 0, height - 10);
    const w = clamp(Math.round(r.w), 20, width - x);
    const h = clamp(Math.round(r.h), 20, height - y);
    return { x, y, w, h };
  };
  frontRect = clampRect(frontRect);
  backRect = clampRect(backRect);

  let frontCanvas, backCanvas = null;
  try {
    frontCanvas = cropToCard(canvas, frontRect);
    backCanvas = backRect ? cropToCard(canvas, backRect) : null;
  } catch (e) {
    console.warn('cropToCard failed, using fallback', e);
    frontCanvas = cropToCard(canvas, { x: 0, y: 0, w: width, h: Math.round(height * 0.4) });
    backCanvas = null;
  }

  // Coordinate mapping (Phase 3): preserve for debug/calibration.
  const mapping = {
    source: {
      widthPx: width,
      heightPx: height,
      kind: fileKind?.kind || rendered.kind || null,
    },
    render: renderMetadata ? describeCoordinateMapping(renderMetadata) : null,
    front: frontRect ? {
      canvasPx: frontRect,
      normalized: canvasRectToNormalizedRect(frontRect, width, height),
      pdfPoint: renderMetadata ? canvasRectToPdfPointRect(frontRect, renderMetadata) : null,
    } : null,
    back: backRect ? {
      canvasPx: backRect,
      normalized: canvasRectToNormalizedRect(backRect, width, height),
      pdfPoint: renderMetadata ? canvasRectToPdfPointRect(backRect, renderMetadata) : null,
    } : null,
  };

  // Release PDF.js document handle (but keep rendered canvas which we return).
  try { await releaseRenderedDocument({ handle: rendered.handle, pdf: rendered.pdf }); } catch {}

  // Privacy: do not retain raw extracted text.
  extractedText = '';

  report('done', 100, 'Done');

  return {
    sourceCanvas: canvas,
    frontCanvas,
    backCanvas,
    frontRect,
    backRect,
    width,
    height,
    method,
    metadata: renderMetadata,
    mapping,
    fileKind,
    workerUsed: rendered.workerUsed ?? null,
    recognition,
    textExtraction,
    cropValidation,
    cropConfidence: aadhaarCropConfidence,
    templateUsed: templateSelection ? {
      id: templateSelection.id,
      category: templateSelection.category,
      issuer: templateSelection.issuer,
      version: templateSelection.version,
      status: templateSelection.status,
      variantName: templateSelection.layout?.variantName || null,
    } : null,
  };
}

/**
 * Compose a single-card A4 sheet (front + back side by side) at 300 DPI.
 * Final output is clean: no FRONT/BACK/DPI/template text labels.
 */
export function composeA4Single(frontCanvas, backCanvas, { title = '' } = {}) {
  const sheet = document.createElement('canvas');
  sheet.width = A4.widthPx;
  sheet.height = A4.heightPx;
  const ctx = sheet.getContext('2d');

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  const cardW = CR80.widthPx;
  const cardH = CR80.heightPx;
  const gap = Math.round(8 * MM_TO_PX); // 8mm gap
  const topMargin = Math.round(15 * MM_TO_PX); // 15mm top margin
  const totalW = cardW * 2 + gap;
  const startX = Math.round((sheet.width - totalW) / 2);
  const y = topMargin;

  // Draw cards (no text labels on final output)
  if (frontCanvas) {
    ctx.drawImage(frontCanvas, startX, y, cardW, cardH);
  }
  drawCutBorder(ctx, startX, y, cardW, cardH);

  const bx = startX + cardW + gap;
  if (backCanvas) {
    ctx.drawImage(backCanvas, bx, y, cardW, cardH);
  } else {
    // Blank placeholder (no technical text)
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, y, cardW, cardH);
    ctx.strokeStyle = '#dddddd';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(bx + 1, y + 1, cardW - 2, cardH - 2);
    ctx.setLineDash([]);
    ctx.restore();
  }
  drawCutBorder(ctx, bx, y, cardW, cardH);

  return sheet;
}

function drawCutBorder(ctx, x, y, w, h, markLen = 18) {
  ctx.save();
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.strokeRect(x, y, w, h);
  // corner marks (shorten them when the rows sit close together)
  const m = Math.max(6, Math.min(18, markLen));
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#555555';
  // top-left
  ctx.beginPath(); ctx.moveTo(x - m, y); ctx.lineTo(x - 4, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - m); ctx.lineTo(x, y - 4); ctx.stroke();
  // top-right
  ctx.beginPath(); ctx.moveTo(x + w + 4, y); ctx.lineTo(x + w + m, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w, y - m); ctx.lineTo(x + w, y - 4); ctx.stroke();
  // bottom-left
  ctx.beginPath(); ctx.moveTo(x - m, y + h); ctx.lineTo(x - 4, y + h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + h + 4); ctx.lineTo(x, y + h + m); ctx.stroke();
  // bottom-right
  ctx.beginPath(); ctx.moveTo(x + w + 4, y + h); ctx.lineTo(x + w + m, y + h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w, y + h + 4); ctx.lineTo(x + w, y + h + m); ctx.stroke();
  ctx.restore();
}

function mmToPx(mm) { return Math.round(mm * MM_TO_PX); }

function drawCardFitted(ctx, canvas, x, y, boxW, boxH) {
  if (!canvas) return;
  const srcW = canvas.width || 1;
  const srcH = canvas.height || 1;
  const srcAspect = srcW / srcH;
  const boxAspect = boxW / boxH;
  let dw, dh, dx, dy;
  if (srcAspect > boxAspect) {
    dw = boxW; dh = Math.round(boxW / srcAspect); dx = x; dy = y + Math.round((boxH - dh) / 2);
  } else {
    dh = boxH; dw = Math.round(boxH * srcAspect); dy = y; dx = x + Math.round((boxW - dw) / 2);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, dx, dy, dw, dh);
}

function getCardMm(card) {
  const w = Number(card?.widthMm) || CR80.widthMm;
  const h = Number(card?.heightMm) || CR80.heightMm;
  // clamp to sane printable range
  return {
    widthMm: Math.max(40, Math.min(120, w)),
    heightMm: Math.max(25, Math.min(90, h)),
  };
}

/**
 * Compose A4 sheet(s) for multiple cards. Returns { pages, layout, pageCount, cardsPerPage, warning }.
 * cards: [{frontCanvas, backCanvas, label, widthMm?, heightMm?}]
 * options.layout: 'side-by-side' | 'stacked' | 'auto'
 * Final output is clean: no FRONT/BACK/DPI/template text labels.
 */
export function composeA4MultiPages(cards, { showLabels = false, layout = 'side-by-side', title = '' } = {}) {
  const list = (cards || []).filter(Boolean);
  if (list.length === 0) {
    return { pages: [], layout, pageCount: 0, cardsPerPage: 0, warning: '' };
  }

  // Normalize per-card sizes (default CR80)
  const normalized = list.map(c => ({ ...c, ...getCardMm(c) }));

  const modes = layout === 'auto' ? ['side-by-side', 'stacked'] : [layout];
  let chosen = null;

  for (const mode of modes) {
    const plan = planA4Layout(normalized, mode, { showLabels });
    if (plan.ok) { chosen = { ...plan, mode }; break; }
    if (!chosen) chosen = { ...plan, mode }; // keep first as fallback
  }
  // If auto and side-by-side didn't fit, try stacked then pick the one that fits or the one with fewer pages
  if (layout === 'auto') {
    const plans = ['side-by-side', 'stacked'].map(mode => ({ mode, ...planA4Layout(normalized, mode, { showLabels }) }));
    const fitting = plans.find(p => p.ok) || plans.sort((a,b)=>a.pageCount-b.pageCount || (b.cardsPerPage-a.cardsPerPage))[0];
    chosen = fitting;
  }

  const pages = renderPlannedPages(normalized, chosen, { showLabels, title });
  return {
    pages,
    layout: chosen.mode,
    pageCount: pages.length,
    cardsPerPage: chosen.cardsPerPage,
    warning: chosen.warning || '',
  };
}

// Spacing presets, from roomy to tight. The plan picks the first preset that puts
// every card on ONE A4 page, so 5 CR80 cards fit on a single sheet.
const SPACING_PRESETS = [
  { marginMm: 10, gapMm: 4 },
  { marginMm: 8, gapMm: 3 },
  { marginMm: 6, gapMm: 2 },
  { marginMm: 5, gapMm: 1.5 },
];

function buildA4Plan(cards, mode, { marginMm, gapMm }, cardW, cardH) {
  const topMargin = mmToPx(marginMm);
  const sideMargin = mmToPx(marginMm);
  const colGap = mmToPx(gapMm);
  const rowGap = mmToPx(gapMm);
  const headerH = 0; // no header text on final output
  const footerH = 0; // no footer text on final output
  const labelH = 0; // no text labels on final output
  const sideLabelH = 0; // no FRONT/BACK text labels on final output
  const usableW = A4.widthPx - sideMargin * 2;
  const usableH = A4.heightPx - topMargin - topMargin - headerH - footerH;

  let blockW, blockH;
  if (mode === 'stacked') {
    // front above back
    blockW = cardW;
    blockH = cardH + mmToPx(2) + cardH;
  } else {
    // side-by-side (default)
    blockW = cardW * 2 + colGap;
    blockH = cardH;
  }

  const colsPerRow = Math.max(1, Math.floor((usableW + colGap) / (blockW + colGap)));
  const rowsPerPage = Math.max(1, Math.floor((usableH + rowGap) / (blockH + rowGap)));
  const cardsPerPage = Math.max(1, colsPerRow * rowsPerPage);
  const pageCount = Math.max(1, Math.ceil(cards.length / cardsPerPage));
  const fits = blockW <= usableW && blockH <= usableH;

  return { mode, fits, cardsPerPage, pageCount, colsPerRow, rowsPerPage, cardW, cardH, blockW, blockH, colGap, rowGap, topMargin, sideMargin, headerH, footerH, labelH, sideLabelH, usableW, usableH };
}

function planA4Layout(cards, mode, { showLabels } = {}) {
  // Use the max card size on the page (preserves the physical size of each card)
  const maxWmm = Math.max(...cards.map(c => c.widthMm));
  const maxHmm = Math.max(...cards.map(c => c.heightMm));
  const cardW = mmToPx(maxWmm);
  const cardH = mmToPx(maxHmm);

  let plan = null;
  for (const preset of SPACING_PRESETS) {
    plan = buildA4Plan(cards, mode, preset, cardW, cardH);
    if (plan.fits && plan.pageCount === 1) break;
  }

  const ok = plan.fits;
  let warning = '';
  if (!ok) warning = 'Cards do not fit at the configured physical size on one A4 page with this layout.';
  else if (plan.pageCount > 1) warning = `Cards do not fit on one A4 page at correct physical size; using ${plan.pageCount} pages.`;
  return { ...plan, ok, warning };
}

function renderPlannedPages(cards, plan, { showLabels, title }) {
  const pages = [];
  const { cardsPerPage, pageCount, colsPerRow, cardW, cardH, blockW, blockH, colGap, rowGap, topMargin, sideMargin, headerH, labelH, sideLabelH, mode } = plan;
  // Shorter corner marks when rows sit close together, so marks never cross.
  const markLen = Math.max(6, Math.min(18, Math.floor(Math.min(colGap, rowGap) / 2) - 1));
  const total = Math.max(1, pageCount);

  for (let p = 0; p < total; p++) {
    const sheet = document.createElement('canvas');
    sheet.width = A4.widthPx;
    sheet.height = A4.heightPx;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    // No technical text labels on final output (no FRONT/BACK/DPI/template name).

    const pageItems = cards.slice(p * cardsPerPage, p * cardsPerPage + cardsPerPage);
    const totalW = colsPerRow * blockW + (colsPerRow - 1) * colGap;
    const startX = Math.round((sheet.width - totalW) / 2);

    pageItems.forEach((card, idx) => {
      const globalIdx = p * cardsPerPage + idx;
      const col = idx % colsPerRow;
      const row = Math.floor(idx / colsPerRow);
      const x = startX + col * (blockW + colGap);
      const y = topMargin + headerH + row * (blockH + rowGap);

      const topY = y + labelH;

      if (mode === 'stacked') {
        // front on top, back below
        if (card.frontCanvas) drawCardFitted(ctx, card.frontCanvas, x, topY, cardW, cardH);
        else drawPlaceholder(ctx, x, topY, cardW, cardH, '');
        drawCutBorder(ctx, x, topY, cardW, cardH, markLen);

        const by = topY + cardH + sideLabelH + mmToPx(2);
        if (card.backCanvas) drawCardFitted(ctx, card.backCanvas, x, by, cardW, cardH);
        else drawPlaceholder(ctx, x, by, cardW, cardH, '');
        drawCutBorder(ctx, x, by, cardW, cardH, markLen);
      } else {
        // side-by-side
        if (card.frontCanvas) drawCardFitted(ctx, card.frontCanvas, x, topY, cardW, cardH);
        else drawPlaceholder(ctx, x, topY, cardW, cardH, '');
        drawCutBorder(ctx, x, topY, cardW, cardH, markLen);

        const bx = x + cardW + colGap;
        if (card.backCanvas) drawCardFitted(ctx, card.backCanvas, bx, topY, cardW, cardH);
        else drawPlaceholder(ctx, bx, topY, cardW, cardH, '');
        drawCutBorder(ctx, bx, topY, cardW, cardH, markLen);
      }
    });

    pages.push(sheet);
  }

  return pages;
}

/**
 * Compose a 5-in-1 A4 sheet with up to 5 cards (each front+back).
 * cards: [{frontCanvas, backCanvas, label}]
 */
export function composeA4Multi(cards, { showLabels = false } = {}) {
  // Clean final output (no FRONT/BACK/DPI/template labels). Kept for backward compatibility.
  const sheet = document.createElement('canvas');
  sheet.width = A4.widthPx;
  sheet.height = A4.heightPx;
  const ctx = sheet.getContext('2d');

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  const cardW = CR80.widthPx;
  const cardH = CR80.heightPx;
  const colGap = Math.round(4 * MM_TO_PX);
  const rowGap = Math.round(4 * MM_TO_PX);
  const topMargin = Math.round(10 * MM_TO_PX);
  const totalW = cardW * 2 + colGap;
  const startX = Math.round((sheet.width - totalW) / 2);

  let y = topMargin;

  cards.slice(0, 5).forEach((card) => {
    if (card.frontCanvas) {
      ctx.drawImage(card.frontCanvas, startX, y, cardW, cardH);
    } else {
      drawPlaceholder(ctx, startX, y, cardW, cardH, '');
    }
    drawCutBorder(ctx, startX, y, cardW, cardH);

    const bx = startX + cardW + colGap;
    if (card.backCanvas) {
      ctx.drawImage(card.backCanvas, bx, y, cardW, cardH);
    } else {
      drawPlaceholder(ctx, bx, y, cardW, cardH, '');
    }
    drawCutBorder(ctx, bx, y, cardW, cardH);

    y += cardH + rowGap;
  });

  return sheet;
}

function drawPlaceholder(ctx, x, y, w, h, text) {
  ctx.save();
  ctx.fillStyle = '#fafafa';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#dddddd';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.setLineDash([]);
  ctx.fillStyle = '#bbbbbb';
  ctx.font = '20px DM Sans, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2);
  ctx.restore();
}

export function canvasToDataUrl(canvas, type = 'image/png', quality = 0.95) {
  return canvas.toDataURL(type, quality);
}

export function downloadCanvas(canvas, filename, type = 'image/png', quality = 0.95) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL(type, quality);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Print a canvas image by opening a print window.
 */
export function printCanvas(canvas, title = 'Print') {
  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    // fallback: print via iframe
    printViaIframe(dataUrl, title);
    return;
  }
  win.document.write(`<!DOCTYPE html>
<html><head><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  img { width: 210mm; height: 297mm; display: block; }
  @media print {
    html, body { margin: 0; padding: 0; }
    img { width: 210mm; height: 297mm; }
  }
</style></head>
<body>
  <img src="${dataUrl}" alt="Print sheet" />
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  <\/script>
</body></html>`);
  win.document.close();
}

function printViaIframe(dataUrl, title) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title>
  <style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0}img{width:210mm;height:297mm;display:block}</style>
  </head><body><img src="${dataUrl}" />
  <script>window.onload=function(){setTimeout(function(){window.print();},250)}<\/script>
  </body></html>`);
  doc.close();
  setTimeout(() => { document.body.removeChild(iframe); }, 5000);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}



/**
 * Load an image file to a canvas (for passport photo etc).
 * (Engine-backed decode for better memory handling.)
 */
export async function imageFileToCanvas(file) {
  const result = await renderImageFileToCanvas(file, { validate: true });
  return { canvas: result.canvas, ctx: result.ctx, width: result.width, height: result.height, img: null, metadata: result.metadata };
}

export function cleanupProcessingResult(result) {
  if (!result) return;
  try { releaseCanvas(result.sourceCanvas); } catch {}
  try { releaseCanvas(result.frontCanvas); } catch {}
  try { releaseCanvas(result.backCanvas); } catch {}
  try { releaseCanvas(result.sheetCanvas); } catch {}
}

export function downloadDebugOverlay(sourceCanvas, options = {}, filename = 'netcafe-debug-overlay.png') {
  const c = drawDebugOverlay(sourceCanvas, options);
  if (c) downloadCanvas(c, filename, 'image/png');
  return c;
}
