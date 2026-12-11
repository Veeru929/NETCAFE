/**
 * PDF/image loading + rendering foundation for NetCafe.
 *
 * Responsibilities (Phase 3):
 * - Validate file type/signature before processing
 * - Load PDFs via PDF.js with worker + safe fallback
 * - Password handling (required / incorrect) with typed errors
 * - Render full pages with correct viewport/rotation/crop/media boxes
 * - Accurate coordinate mapping (PDF points <-> viewport <-> canvas pixels)
 * - Image decoding/rendering as a separate path
 * - Resource cleanup (PDF docs, canvases, object URLs, buffers)
 *
 * Does NOT do document-specific crop detection/calibration (later phases).
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// --- Worker configuration ---
// Use the bundled worker URL resolved by Vite. This works in dev and production builds.
let workerConfigured = false;
let workerConfigError = null;
let lastWorkerFallbackUsed = false;
let lastWorkerFallbackReason = '';

export function getPdfWorkerConfig() {
  return {
    workerSrc: pdfjsLib.GlobalWorkerOptions?.workerSrc || null,
    workerConfigured,
    workerUrl: pdfjsWorkerUrl,
    workerConfigError: workerConfigError ? String(workerConfigError) : null,
    lastWorkerFallbackUsed,
    lastWorkerFallbackReason,
  };
}

export function configurePdfWorker() {
  try {
    if (!pdfjsWorkerUrl) {
      throw new Error('PDF.js worker URL could not be resolved by the bundler.');
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
    workerConfigured = true;
    workerConfigError = null;
    return getPdfWorkerConfig();
  } catch (err) {
    workerConfigured = false;
    workerConfigError = err;
    console.error('PDF worker configuration failed:', err);
    return getPdfWorkerConfig();
  }
}

// Configure eagerly (safe in browser; tests can inspect state).
configurePdfWorker();

// --- Errors ---

export const PDF_ERROR_CODES = {
  INVALID_FILE: 'INVALID_FILE',
  UNSUPPORTED_FILE: 'UNSUPPORTED_FILE',
  CORRUPTED_PDF: 'CORRUPTED_PDF',
  PASSWORD_REQUIRED: 'PASSWORD_REQUIRED',
  INCORRECT_PASSWORD: 'INCORRECT_PASSWORD',
  PDF_PARSE_FAILURE: 'PDF_PARSE_FAILURE',
  WORKER_LOADING_FAILURE: 'WORKER_LOADING_FAILURE',
  PAGE_RENDER_FAILURE: 'PAGE_RENDER_FAILURE',
  UNSUPPORTED_PAGE_STRUCTURE: 'UNSUPPORTED_PAGE_STRUCTURE',
  MEMORY_ALLOCATION_FAILURE: 'MEMORY_ALLOCATION_FAILURE',
  CANVAS_RENDER_FAILURE: 'CANVAS_RENDER_FAILURE',
  IMAGE_DECODE_FAILURE: 'IMAGE_DECODE_FAILURE',
};

const USER_MESSAGES = {
  [PDF_ERROR_CODES.INVALID_FILE]: 'The selected file could not be read. Please choose a valid PDF or image file.',
  [PDF_ERROR_CODES.UNSUPPORTED_FILE]: 'This file type is not supported. Please upload a PDF, JPG, JPEG, or PNG file.',
  [PDF_ERROR_CODES.CORRUPTED_PDF]: 'This PDF appears to be damaged or incomplete. Please download the file again and try.',
  [PDF_ERROR_CODES.PASSWORD_REQUIRED]: 'This PDF is password protected. Please enter the password to continue.',
  [PDF_ERROR_CODES.INCORRECT_PASSWORD]: 'The password is incorrect. Please check and try again.',
  [PDF_ERROR_CODES.PDF_PARSE_FAILURE]: 'This PDF could not be opened. The file may be corrupted or use an unsupported PDF structure.',
  [PDF_ERROR_CODES.WORKER_LOADING_FAILURE]: 'The PDF viewer component could not be loaded. Please refresh the page and try again.',
  [PDF_ERROR_CODES.PAGE_RENDER_FAILURE]: 'This PDF page could not be rendered. Try a clearer/original PDF file.',
  [PDF_ERROR_CODES.UNSUPPORTED_PAGE_STRUCTURE]: 'This PDF page structure is not supported. Please try another file.',
  [PDF_ERROR_CODES.MEMORY_ALLOCATION_FAILURE]: 'This file is too large to process in the browser right now. Try a smaller file or close other tabs.',
  [PDF_ERROR_CODES.CANVAS_RENDER_FAILURE]: 'The document could not be drawn on screen. Try a smaller file or a different browser.',
  [PDF_ERROR_CODES.IMAGE_DECODE_FAILURE]: 'This image could not be opened. Please upload a valid JPG or PNG image.',
};

export class PdfEngineError extends Error {
  constructor(code, userMessage, technicalMessage, cause = null) {
    super(userMessage || USER_MESSAGES[code] || code);
    this.name = 'PdfEngineError';
    this.code = code;
    this.userMessage = userMessage || USER_MESSAGES[code] || String(code);
    this.technicalMessage = technicalMessage || this.message;
    this.cause = cause || undefined;
  }
}

export function makeError(code, technicalMessage, cause, userMessage) {
  return new PdfEngineError(code, userMessage, technicalMessage, cause);
}

export function isPdfEngineError(err) {
  return !!err && (err.name === 'PdfEngineError' || err instanceof PdfEngineError);
}

export function isPasswordRequiredError(err) {
  if (!err) return false;
  if (isPdfEngineError(err)) return err.code === PDF_ERROR_CODES.PASSWORD_REQUIRED;
  return err?.name === 'PasswordException' && (err?.code === 1 || /no password/i.test(err?.message || ''));
}

export function isIncorrectPasswordError(err) {
  if (!err) return false;
  if (isPdfEngineError(err)) return err.code === PDF_ERROR_CODES.INCORRECT_PASSWORD;
  return err?.name === 'PasswordException' && (err?.code === 2 || /incorrect password/i.test(err?.message || ''));
}

export function isPasswordError(err) {
  return isPasswordRequiredError(err) || isIncorrectPasswordError(err) || err?.name === 'PasswordException';
}

export function getUserErrorMessage(err, fallback = USER_MESSAGES[PDF_ERROR_CODES.PDF_PARSE_FAILURE]) {
  if (!err) return fallback;
  if (isPdfEngineError(err)) return err.userMessage;
  if (isIncorrectPasswordError(err)) return USER_MESSAGES[PDF_ERROR_CODES.INCORRECT_PASSWORD];
  if (isPasswordRequiredError(err)) return USER_MESSAGES[PDF_ERROR_CODES.PASSWORD_REQUIRED];
  const msg = String(err?.message || '');
  if (/password/i.test(msg) && /incorrect/i.test(msg)) return USER_MESSAGES[PDF_ERROR_CODES.INCORRECT_PASSWORD];
  if (/worker/i.test(msg) && /loading|failed|import|script/i.test(msg)) return USER_MESSAGES[PDF_ERROR_CODES.WORKER_LOADING_FAILURE];
  if (/out of memory|allocation|memory/i.test(msg)) return USER_MESSAGES[PDF_ERROR_CODES.MEMORY_ALLOCATION_FAILURE];
  if (/invalid pdf|corrupt|malformed|xref|stream/i.test(msg)) return USER_MESSAGES[PDF_ERROR_CODES.CORRUPTED_PDF];
  return fallback;
}

// --- File validation ---

export const ACCEPTED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
export const ACCEPTED_PDF_EXTENSIONS = ['.pdf'];

function getExtension(name = '') {
  const lower = String(name).toLowerCase();
  const i = lower.lastIndexOf('.');
  return i >= 0 ? lower.slice(i) : '';
}

function bytesToAscii(bytes) {
  return Array.from(bytes).map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '')).join('');
}

export async function readFileSignature(file, length = 16) {
  if (!file) throw makeError(PDF_ERROR_CODES.INVALID_FILE, 'No file provided.');
  const slice = file.slice(0, Math.min(length, file.size || length));
  const buffer = await slice.arrayBuffer();
  return new Uint8Array(buffer);
}

export function detectFileKindFromSignature(signatureBytes, fileName = '', mimeType = '') {
  const bytes = signatureBytes instanceof Uint8Array ? signatureBytes : new Uint8Array(signatureBytes || []);
  const ext = getExtension(fileName);
  const mime = String(mimeType || '').toLowerCase();
  const ascii = bytesToAscii(bytes.slice(0, 8));

  // PDF: %PDF-
  if (bytes.length >= 5 && ascii.startsWith('%PDF-')) {
    return { kind: 'pdf', mime: 'application/pdf', ext: '.pdf', reason: 'signature' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return { kind: 'png', mime: 'image/png', ext: '.png', reason: 'signature' };
  }
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'jpeg', mime: 'image/jpeg', ext: '.jpg', reason: 'signature' };
  }
  // WEBP: RIFF....WEBP
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return { kind: 'webp', mime: 'image/webp', ext: '.webp', reason: 'signature' };
  }

  // Fallback: trusted extension + mime agreement (only when signature inconclusive, e.g. empty/short)
  // But do NOT accept arbitrary files just because extension says pdf.
  if (mime === 'application/pdf' || ext === '.pdf') {
    // If signature is not PDF, this is suspicious.
    if (bytes.length >= 4) {
      return { kind: 'unknown', mime, ext, reason: 'pdf-mismatch' };
    }
  }
  if (mime === 'image/png' || ext === '.png') {
    if (bytes.length >= 8) return { kind: 'unknown', mime, ext, reason: 'png-mismatch' };
  }
  if (mime === 'image/jpeg' || ext === '.jpg' || ext === '.jpeg') {
    if (bytes.length >= 3) return { kind: 'unknown', mime, ext, reason: 'jpeg-mismatch' };
  }
  if (mime === 'image/webp' || ext === '.webp') {
    if (bytes.length >= 12) return { kind: 'unknown', mime, ext, reason: 'webp-mismatch' };
  }
  return { kind: 'unknown', mime, ext, reason: 'unknown' };
}

export async function detectFileKind(file) {
  const sig = await readFileSignature(file, 16);
  return detectFileKindFromSignature(sig, file?.name || '', file?.type || '');
}

export async function validateDocumentFile(file, {
  maxBytes = 30 * 1024 * 1024, // 30 MB safety limit for browser processing
  allowPdf = true,
  allowImages = true,
} = {}) {
  if (!file) {
    throw makeError(PDF_ERROR_CODES.INVALID_FILE, 'No file selected.');
  }
  if (typeof file.size !== 'number' || file.size <= 0) {
    throw makeError(PDF_ERROR_CODES.INVALID_FILE, `File is empty or unreadable: ${file.name || 'unnamed'}.`);
  }
  if (file.size > maxBytes) {
    throw makeError(
      PDF_ERROR_CODES.MEMORY_ALLOCATION_FAILURE,
      `File too large (${file.size} bytes > ${maxBytes} bytes).`,
      null,
      `This file is too large to process in the browser (${Math.round(file.size / (1024 * 1024))} MB). Please use a smaller file.`
    );
  }

  let kindInfo;
  try {
    kindInfo = await detectFileKind(file);
  } catch (err) {
    throw makeError(PDF_ERROR_CODES.INVALID_FILE, `Could not read file signature: ${err?.message || err}`, err);
  }

  const { kind } = kindInfo;
  if (kind === 'pdf' && !allowPdf) {
    throw makeError(PDF_ERROR_CODES.UNSUPPORTED_FILE, 'PDF files are not allowed here.');
  }
  if ((kind === 'jpeg' || kind === 'png' || kind === 'webp') && !allowImages) {
    throw makeError(PDF_ERROR_CODES.UNSUPPORTED_FILE, 'Image files are not allowed here.');
  }
  if (kind === 'unknown') {
    const ext = getExtension(file.name);
    const looksAccepted = [...ACCEPTED_PDF_EXTENSIONS, ...ACCEPTED_IMAGE_EXTENSIONS, '.webp'].includes(ext) ||
      String(file.type || '').toLowerCase().includes('pdf') ||
      String(file.type || '').toLowerCase().startsWith('image/');
    if (looksAccepted) {
      // Extension/MIME claimed supported type but signature did not match.
      throw makeError(
        PDF_ERROR_CODES.UNSUPPORTED_FILE,
        `File signature did not match expected type (name=${file.name}, type=${file.type}, ext=${ext}, reason=${kindInfo.reason}).`,
        null,
        'This file does not look like a valid PDF/JPG/PNG. Please upload the original file.'
      );
    }
    throw makeError(PDF_ERROR_CODES.UNSUPPORTED_FILE, `Unsupported file signature for ${file.name || 'file'}.`);
  }

  return {
    ok: true,
    kind,
    mime: kindInfo.mime,
    ext: kindInfo.ext,
    name: file.name || '',
    size: file.size,
  };
}

export function isPdfFile(file) {
  // Synchronous best-effort check (used by existing code paths) - prefer validateDocumentFile.
  const ext = getExtension(file?.name || '');
  const mime = String(file?.type || '').toLowerCase();
  return mime === 'application/pdf' || ext === '.pdf';
}

export function isImageFile(file) {
  const ext = getExtension(file?.name || '');
  const mime = String(file?.type || '').toLowerCase();
  return mime === 'image/jpeg' || mime === 'image/png' || ['.jpg', '.jpeg', '.png'].includes(ext);
}

// --- Canvas / memory helpers ---

export function releaseCanvas(canvas) {
  if (!canvas) return;
  try {
    const ctx = canvas.getContext('2d');
    if (ctx && canvas.width && canvas.height) {
      // Clear to release pixel backing store sooner in some browsers.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  } catch {
    // ignore
  }
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // ignore
  }
}

export function createCanvas(width, height) {
  let w = Math.max(1, Math.floor(width));
  let h = Math.max(1, Math.floor(height));
  const maxPixels = 24_000_000; // ~24MP safety cap for browser canvas memory
  const pixels = w * h;
  if (pixels > maxPixels) {
    const scale = Math.sqrt(maxPixels / pixels);
    w = Math.max(1, Math.floor(w * scale));
    h = Math.max(1, Math.floor(h * scale));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, width: w, height: h, scaledDown: pixels > maxPixels };
}

export function clampNumber(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// --- PDF loading ---

function normalizePdfError(err, { during = 'load' } = {}) {
  if (isPdfEngineError(err)) return err;
  if (isPasswordRequiredError(err)) {
    return makeError(PDF_ERROR_CODES.PASSWORD_REQUIRED, err?.message || 'Password required', err);
  }
  if (isIncorrectPasswordError(err)) {
    return makeError(PDF_ERROR_CODES.INCORRECT_PASSWORD, err?.message || 'Incorrect password', err);
  }

  const name = String(err?.name || '');
  const message = String(err?.message || err || '');
  const lower = message.toLowerCase();

  if (name === 'PasswordException') {
    // code 1 = NEED_PASSWORD, 2 = INCORRECT_PASSWORD (pdfjs)
    if (err?.code === 1) return makeError(PDF_ERROR_CODES.PASSWORD_REQUIRED, message, err);
    if (err?.code === 2) return makeError(PDF_ERROR_CODES.INCORRECT_PASSWORD, message, err);
    if (lower.includes('incorrect')) return makeError(PDF_ERROR_CODES.INCORRECT_PASSWORD, message, err);
    return makeError(PDF_ERROR_CODES.PASSWORD_REQUIRED, message, err);
  }

  if (lower.includes('worker') && (lower.includes('setting up fake worker') || lower.includes('failed to fetch') || lower.includes('dynamically imported module') || lower.includes('script error') || lower.includes('networkerror'))) {
    return makeError(PDF_ERROR_CODES.WORKER_LOADING_FAILURE, message, err);
  }
  if (lower.includes('out of memory') || lower.includes('allocation failed') || name === 'RangeError') {
    return makeError(PDF_ERROR_CODES.MEMORY_ALLOCATION_FAILURE, message, err);
  }
  if (name === 'InvalidPDFException' || lower.includes('invalid pdf structure') || lower.includes('invalid or corrupt pdf') || lower.includes('bad xref') || lower.includes('xref')) {
    return makeError(PDF_ERROR_CODES.CORRUPTED_PDF, message, err);
  }
  if (name === 'MissingPDFException' || lower.includes('missing pdf')) {
    return makeError(PDF_ERROR_CODES.CORRUPTED_PDF, message, err);
  }
  if (name === 'UnexpectedResponseException') {
    return makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, message, err);
  }
  if (during === 'render') {
    return makeError(PDF_ERROR_CODES.PAGE_RENDER_FAILURE, message, err);
  }
  return makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, message, err);
}

async function readSourceBytes(source) {
  if (!source) throw makeError(PDF_ERROR_CODES.INVALID_FILE, 'Missing PDF source.');
  if (source instanceof Uint8Array) return { bytes: source.slice(), owned: true };
  if (source instanceof ArrayBuffer) return { bytes: new Uint8Array(source.slice(0)), owned: true };
  if (ArrayBuffer.isView(source)) return { bytes: new Uint8Array(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength)), owned: true };
  if (typeof source === 'object' && typeof source.arrayBuffer === 'function') {
    // File/Blob
    const ab = await source.arrayBuffer();
    return { bytes: new Uint8Array(ab), owned: true };
  }
  throw makeError(PDF_ERROR_CODES.INVALID_FILE, 'Unsupported PDF source type.');
}

/**
 * Load a PDF document via PDF.js.
 *
 * @param {File|Blob|ArrayBuffer|Uint8Array} source
 * @param {{password?: string, onProgress?: (p:{loaded:number,total:number})=>void, disableWorker?: boolean, signal?: AbortSignal}} options
 * @returns {Promise<{pdf: any, numPages: number, bytes: Uint8Array, workerUsed: boolean, loadingTask: any, _password: undefined}>}
 */
export async function loadPdfDocument(source, options = {}) {
  const {
    password = '',
    onProgress = null,
    disableWorker = false,
    signal = null,
  } = options;

  // Validate signature if we have a File/Blob name/type.
  if (source && typeof source === 'object' && typeof source.arrayBuffer === 'function' && typeof source.size === 'number') {
    await validateDocumentFile(source, { allowPdf: true, allowImages: false });
  }

  const { bytes } = await readSourceBytes(source);
  // Basic PDF signature check on bytes (covers ArrayBuffer/Uint8Array sources too)
  const sig = bytesToAscii(bytes.slice(0, 8));
  if (!sig.startsWith('%PDF-')) {
    // Wipe copy before throwing.
    bytes.fill(0);
    throw makeError(PDF_ERROR_CODES.CORRUPTED_PDF, `Missing %PDF- signature (got ${JSON.stringify(sig)}).`);
  }

  const attempt = async (useWorker) => {
    const docOptions = {
      data: bytes,
      password: password || '',
      useSystemFonts: true,
      isEvalSupported: false,
      // Avoid retaining owner password metadata in document where possible.
      stopAtErrors: false,
    };
    if (useWorker) {
      // Worker configured globally via GlobalWorkerOptions.workerSrc.
      // Keep default worker behavior.
    } else {
      docOptions.disableWorker = true;
    }

    const loadingTask = pdfjsLib.getDocument(docOptions);
    if (onProgress && typeof loadingTask.onProgress === 'object') {
      // pdfjs uses loadingTask.onProgress callback property in some versions; also supports argument.
    }
    if (onProgress) {
      loadingTask.onProgress = (p) => {
        try { onProgress({ loaded: p?.loaded || 0, total: p?.total || 0 }); } catch { /* ignore */ }
      };
    }
    if (signal) {
      if (signal.aborted) {
        try { loadingTask.destroy(); } catch {}
        throw makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, 'PDF loading aborted.');
      }
      const onAbort = () => { try { loadingTask.destroy(); } catch {} };
      signal.addEventListener('abort', onAbort, { once: true });
      try {
        const pdf = await loadingTask.promise;
        signal.removeEventListener('abort', onAbort);
        return { pdf, loadingTask, workerUsed: useWorker };
      } catch (err) {
        signal.removeEventListener('abort', onAbort);
        throw err;
      }
    }
    const pdf = await loadingTask.promise;
    return { pdf, loadingTask, workerUsed: useWorker };
  };

  let lastErr = null;
  const workerFirst = !disableWorker;
  const attempts = workerFirst ? [true, false] : [false];

  for (let i = 0; i < attempts.length; i++) {
    const useWorker = attempts[i];
    try {
      if (useWorker && !pdfjsLib.GlobalWorkerOptions?.workerSrc) {
        // Try configuring again; if still missing, treat as worker loading failure and fall back.
        configurePdfWorker();
        if (!pdfjsLib.GlobalWorkerOptions?.workerSrc) {
          throw makeError(PDF_ERROR_CODES.WORKER_LOADING_FAILURE, 'No PDF.js workerSrc configured.');
        }
      }
      const { pdf, loadingTask, workerUsed } = await attempt(useWorker);
      if (!workerUsed) {
        lastWorkerFallbackUsed = true;
        lastWorkerFallbackReason = lastErr ? String(lastErr?.message || lastErr) : 'worker disabled';
        console.warn('PDF.js worker fallback active (rendering without worker). Reason:', lastWorkerFallbackReason);
      } else {
        lastWorkerFallbackUsed = false;
        lastWorkerFallbackReason = '';
      }
      return {
        pdf,
        loadingTask,
        numPages: pdf?.numPages || 0,
        bytes, // caller may release via releasePdfDocument
        workerUsed,
      };
    } catch (err) {
      const norm = normalizePdfError(err, { during: 'load' });
      lastErr = norm;
      // Password errors should bubble immediately (do not retry without worker).
      if (norm.code === PDF_ERROR_CODES.PASSWORD_REQUIRED || norm.code === PDF_ERROR_CODES.INCORRECT_PASSWORD) {
        // Clear bytes copy for this failed load attempt? No - caller may retry with password and we need bytes.
        // But we don't keep password here.
        throw norm;
      }
      // If worker attempt failed, retry without worker once.
      if (useWorker && attempts.length > 1) {
        console.warn('PDF worker load attempt failed; retrying without worker.', norm);
        continue;
      }
      // No more attempts.
      break;
    }
  }

  // On failure, wipe bytes (caller has no handle).
  try { bytes.fill(0); } catch {}
  throw lastErr || makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, 'Unknown PDF load failure');
}


/**
 * Extract text content from a PDF page.
 * WARNING: The returned text may contain personal information.
 * Do NOT log it. Use only for marker matching, then discard.
 */
export async function extractPdfPageText(pdfHandle, pageNumber = 1, { maxChars = 20000 } = {}) {
  const pdf = pdfHandle?.pdf || pdfHandle;
  if (!pdf || typeof pdf.getPage !== 'function') {
    throw makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, 'Invalid PDF handle passed to extractPdfPageText().');
  }
  let page;
  try {
    page = await pdf.getPage(pageNumber);
  } catch (err) {
    throw normalizePdfError(err, { during: 'load' });
  }
  try {
    const content = await page.getTextContent({ includeMarkedContent: false, disableNormalization: false });
    const items = Array.isArray(content?.items) ? content.items : [];
    let text = '';
    for (const item of items) {
      const str = typeof item?.str === 'string' ? item.str : '';
      if (!str) continue;
      // Add spacing/newline heuristics
      const hasEOL = item?.hasEOL;
      text += str;
      text += hasEOL ? '\n' : ' ';
      if (text.length > maxChars) {
        text = text.slice(0, maxChars);
        break;
      }
    }
    return {
      pageNumber,
      text,
      charCount: text.length,
      hasTextLayer: text.trim().length > 0,
      itemCount: items.length,
    };
  } catch (err) {
    // Text extraction failure should not block rendering/cropping.
    return {
      pageNumber,
      text: '',
      charCount: 0,
      hasTextLayer: false,
      itemCount: 0,
      error: String(err?.message || err),
    };
  } finally {
    try { page.cleanup?.(); } catch {}
  }
}

export async function releasePdfDocument(handle) {
  if (!handle) return;
  try {
    if (handle.loadingTask && typeof handle.loadingTask.destroy === 'function') {
      await handle.loadingTask.destroy();
    } else if (handle.pdf && typeof handle.pdf.destroy === 'function') {
      await handle.pdf.destroy();
    }
  } catch {
    // ignore
  }
  try {
    if (handle.pdf && typeof handle.pdf.cleanup === 'function') {
      await handle.pdf.cleanup();
    }
  } catch {
    // ignore
  }
  try {
    if (handle.bytes && handle.bytes.fill) handle.bytes.fill(0);
  } catch {
    // ignore
  }
  // Drop references.
  handle.pdf = null;
  handle.loadingTask = null;
  handle.bytes = null;
}

// --- Page metadata / rendering ---

function toBoxArray(box) {
  if (!box || !Array.isArray(box)) return null;
  return box.map((n) => Number(n));
}

function normalizeBox(box, fallback) {
  const b = toBoxArray(box) || toBoxArray(fallback);
  if (!b || b.length < 4) return null;
  const [x1, y1, x2, y2] = b;
  return {
    x1, y1, x2, y2,
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
    raw: b,
  };
}

export async function getPdfPageMetadata(pdfHandle, pageNumber = 1) {
  const pdf = pdfHandle?.pdf || pdfHandle;
  if (!pdf || typeof pdf.getPage !== 'function') {
    throw makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, 'Invalid PDF handle passed to getPdfPageMetadata().');
  }
  const numPages = pdf.numPages || 0;
  if (pageNumber < 1 || pageNumber > numPages) {
    throw makeError(PDF_ERROR_CODES.UNSUPPORTED_PAGE_STRUCTURE, `Requested page ${pageNumber} but PDF has ${numPages} page(s).`, null, 'This PDF page could not be found.');
  }

  const page = await pdf.getPage(pageNumber);
  try {
    const rotate = Number(page.rotate || 0);
    const userUnit = Number(page.userUnit || 1);
    const mediaBox = normalizeBox(page.mediaBox, page.view);
    const cropBox = normalizeBox(page.cropBox || page.view, page.mediaBox);
    const view = normalizeBox(page.view, page.cropBox || page.mediaBox);

    // Viewport at scale 1 (PDF user units -> CSS/viewport units)
    const viewport1 = page.getViewport({ scale: 1 });
    // Unrotated/natural viewport info
    const viewport1Rot0 = page.getViewport({ scale: 1, rotation: 0 });

    return {
      pageNumber,
      numPages,
      rotate,
      userUnit,
      mediaBox,
      cropBox,
      view,
      // viewport at scale 1 (includes page rotation as PDF.js applies it)
      viewportWidthPt: viewport1.width,
      viewportHeightPt: viewport1.height,
      viewportScale1: {
        width: viewport1.width,
        height: viewport1.height,
        rotation: viewport1.rotation,
        transform: Array.from(viewport1.transform || []),
      },
      viewportNoPageRotationScale1: {
        width: viewport1Rot0.width,
        height: viewport1Rot0.height,
        rotation: viewport1Rot0.rotation,
      },
      widthPt: view?.width ?? (mediaBox?.width ?? 0),
      heightPt: view?.height ?? (mediaBox?.height ?? 0),
    };
  } finally {
    try { page.cleanup?.(); } catch {}
  }
}

function computeRenderScale(viewport1, options = {}) {
  const {
    scale = 2,
    maxDimension = 5000,
    minDimension = 600,
    maxPixels = 20_000_000,
  } = options;
  let s = Number(scale) || 2;
  if (!Number.isFinite(s) || s <= 0) s = 2;

  const w1 = viewport1.width;
  const h1 = viewport1.height;
  if (!w1 || !h1 || !Number.isFinite(w1) || !Number.isFinite(h1)) {
    throw makeError(PDF_ERROR_CODES.UNSUPPORTED_PAGE_STRUCTURE, `Invalid PDF page viewport size: ${w1}x${h1}`);
  }

  // Cap by max dimension.
  const maxSide = Math.max(w1 * s, h1 * s);
  if (maxSide > maxDimension) {
    s = s * (maxDimension / maxSide);
  }
  // Cap by total pixels.
  const pixels = (w1 * s) * (h1 * s);
  if (pixels > maxPixels) {
    s = s * Math.sqrt(maxPixels / pixels);
  }
  // Ensure not tiny (but don't exceed caps drastically; if caps already tiny, accept).
  const minSide = Math.min(w1 * s, h1 * s);
  if (minSide < minDimension) {
    const up = minDimension / Math.max(1, minSide);
    const capped = Math.min(up, maxDimension / Math.max(w1 * s, h1 * s), Math.sqrt(maxPixels / Math.max(1, (w1 * s) * (h1 * s))));
    s = s * Math.max(1, capped);
  }

  return s;
}

/**
 * Render a PDF page to a canvas.
 *
 * Returns full-page canvas (no cropping). Coordinate metadata is included so
 * later crop code can map between PDF page space and canvas pixels accurately.
 */
export async function renderPdfPage(pdfHandle, pageNumber = 1, options = {}) {
  const pdf = pdfHandle?.pdf || pdfHandle;
  if (!pdf || typeof pdf.getPage !== 'function') {
    throw makeError(PDF_ERROR_CODES.PDF_PARSE_FAILURE, 'Invalid PDF handle passed to renderPdfPage().');
  }

  const {
    scale = 2,
    maxDimension = 5000,
    maxPixels = 20_000_000,
    background = '#ffffff',
    rotation = undefined, // undefined => use page rotation
    renderIntent = 'display',
    optionalContentConfigPromise = null,
  } = options;

  let page;
  try {
    page = await pdf.getPage(pageNumber);
  } catch (err) {
    throw normalizePdfError(err, { during: 'load' });
  }

  try {
    const pageRotate = Number(page.rotate || 0);
    const viewport1 = page.getViewport({ scale: 1, rotation: rotation === undefined ? pageRotate : rotation });
    const effectiveScale = computeRenderScale(viewport1, { scale, maxDimension, maxPixels, minDimension: 400 });
    const viewport = page.getViewport({ scale: effectiveScale, rotation: rotation === undefined ? pageRotate : rotation });

    // Canvas pixel size: use ceil to avoid clipping fractional pixels at the edge.
    const width = Math.max(1, Math.ceil(viewport.width));
    const height = Math.max(1, Math.ceil(viewport.height));

    let canvas;
    try {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
    } catch (err) {
      throw makeError(PDF_ERROR_CODES.MEMORY_ALLOCATION_FAILURE, `Could not allocate canvas ${width}x${height}: ${err?.message || err}`, err);
    }

    let ctx;
    try {
      ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
      if (!ctx) throw new Error('2D canvas context unavailable');
    } catch (err) {
      releaseCanvas(canvas);
      throw makeError(PDF_ERROR_CODES.CANVAS_RENDER_FAILURE, `Could not get 2D context: ${err?.message || err}`, err);
    }

    // Fill background (PDF pages may be transparent).
    try {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } catch (err) {
      releaseCanvas(canvas);
      throw makeError(PDF_ERROR_CODES.CANVAS_RENDER_FAILURE, `Failed to paint canvas background: ${err?.message || err}`, err);
    }

    const renderContext = {
      canvasContext: ctx,
      viewport,
      intent: renderIntent,
      background: 'transparent', // we already painted background
    };
    if (optionalContentConfigPromise) {
      renderContext.optionalContentConfigPromise = optionalContentConfigPromise;
    }

    try {
      const task = page.render(renderContext);
      await task.promise;
    } catch (err) {
      // Keep canvas for debugging? No - release to avoid leaks.
      releaseCanvas(canvas);
      throw normalizePdfError(err, { during: 'render' });
    }

    const mediaBox = normalizeBox(page.mediaBox, page.view);
    const cropBox = normalizeBox(page.cropBox || page.view, page.mediaBox);
    const view = normalizeBox(page.view, page.cropBox || page.mediaBox);

    const metadata = {
      pageNumber,
      numPages: pdf.numPages || 0,
      // PDF point sizes
      pageWidthPt: viewport1.width,   // at scale 1, includes page rotation
      pageHeightPt: viewport1.height,
      originalUserUnit: Number(page.userUnit || 1),
      rotation: Number(viewport.rotation || 0),
      pageRotate: pageRotate,
      mediaBox,
      cropBox,
      view,
      // Viewport/canvas
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      viewportTransform: Array.from(viewport.transform || []),
      canvasWidth: width,
      canvasHeight: height,
      renderScale: effectiveScale,
      // Coordinate mapping helpers
      // PDF viewport coordinate (scale 1 space, origin top-left of viewport) -> canvas pixel
      viewportToCanvasScaleX: width / viewport.width,
      viewportToCanvasScaleY: height / viewport.height,
      // PDF point (scale 1) -> canvas pixel (same as viewportToCanvas for this viewport)
      pdfPointToCanvasPx: effectiveScale * (width / viewport.width),
    };

    return {
      canvas,
      ctx,
      width,
      height,
      viewport,
      metadata,
      page,
    };
  } catch (err) {
    try { page.cleanup?.(); } catch {}
    throw err;
  } finally {
    // Do not cleanup page here on success? The rendered canvas is enough.
    // But we should cleanup page object to release PDF.js page resources.
    try { page?.cleanup?.(); } catch {}
  }
}

// --- Image loading/rendering ---

export async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(makeError(PDF_ERROR_CODES.INVALID_FILE, `Failed to read file: ${file?.name || 'file'}`, reader.error));
    reader.readAsDataURL(file);
  });
}

export async function loadImageElement(src, { timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      reject(makeError(PDF_ERROR_CODES.IMAGE_DECODE_FAILURE, `Image load timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(makeError(PDF_ERROR_CODES.IMAGE_DECODE_FAILURE, 'Browser could not decode this image file.', e));
    };
    img.decoding = 'async';
    img.src = src;
  });
}

function revokeObjectUrlSafe(url) {
  try {
    if (url && typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
  } catch {}
}

/**
 * Render an image File/Blob to a canvas. Separate path from PDF rendering.
 */
export async function renderImageFileToCanvas(file, options = {}) {
  const {
    maxDimension = 5000,
    maxPixels = 20_000_000,
    minDimension = 800,
    background = '#ffffff',
    // validate: when true (default), enforce signature/type.
    validate = true,
  } = options;

  if (validate && file && typeof file === 'object' && typeof file.size === 'number') {
    await validateDocumentFile(file, { allowPdf: false, allowImages: true });
  }

  // Prefer createImageBitmap for memory/perf when available.
  let bitmap = null;
  let imgEl = null;
  let objectUrl = null;
  let width = 0;
  let height = 0;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        width = bitmap.width;
        height = bitmap.height;
      } catch (bitmapErr) {
        // Fallback to HTMLImageElement path.
        console.warn('createImageBitmap failed, falling back to Image element:', bitmapErr);
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      imgEl = await loadImageElement(objectUrl);
      width = imgEl.naturalWidth || imgEl.width;
      height = imgEl.naturalHeight || imgEl.height;
    }

    if (!width || !height) {
      throw makeError(PDF_ERROR_CODES.IMAGE_DECODE_FAILURE, `Image has invalid dimensions (${width}x${height}).`);
    }

    // Scale to reasonable resolution for downstream crop while capping memory.
    let targetW = width;
    let targetH = height;
    const maxSide = Math.max(targetW, targetH);
    const minSide = Math.min(targetW, targetH);
    let scale = 1;

    if (maxSide > maxDimension) {
      scale = Math.min(scale, maxDimension / maxSide);
    }
    const scaledPixels = (targetW * scale) * (targetH * scale);
    if (scaledPixels > maxPixels) {
      scale = Math.min(scale, Math.sqrt(maxPixels / scaledPixels));
    }
    // Upscale tiny images a bit for better crop quality (but cap).
    if (minSide * scale < minDimension) {
      const up = Math.min(minDimension / Math.max(1, minSide * scale), 4);
      const upScale = scale * up;
      if ((targetW * upScale) * (targetH * upScale) <= maxPixels && Math.max(targetW * upScale, targetH * upScale) <= maxDimension) {
        scale = upScale;
      }
    }

    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));

    const { canvas, width: cw, height: ch } = createCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!ctx) {
      releaseCanvas(canvas);
      throw makeError(PDF_ERROR_CODES.CANVAS_RENDER_FAILURE, 'Could not get 2D context for image canvas.');
    }
    ctx.save();
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, cw, ch);
    } else {
      ctx.drawImage(imgEl, 0, 0, cw, ch);
    }
    ctx.restore();

    return {
      canvas,
      ctx,
      width: cw,
      height: ch,
      pageCount: 1,
      pdf: null,
      kind: 'image',
      metadata: {
        sourceWidth: width,
        sourceHeight: height,
        renderedWidth: cw,
        renderedHeight: ch,
        scale: cw / width,
        orientationApplied: !!bitmap, // createImageBitmap used imageOrientation:'from-image'
        mime: file?.type || null,
        name: file?.name || null,
      },
    };
  } catch (err) {
    if (isPdfEngineError(err)) throw err;
    throw makeError(PDF_ERROR_CODES.IMAGE_DECODE_FAILURE, err?.message || String(err), err);
  } finally {
    if (bitmap) {
      try { bitmap.close(); } catch {}
    }
    if (objectUrl) revokeObjectUrlSafe(objectUrl);
    // imgEl can be GC'd.
  }
}

// --- High-level convenience APIs (backward compatible) ---

/**
 * Render the first page of a PDF to a canvas (backward-compatible shape).
 * Accepts a File (preferred) or ArrayBuffer/Uint8Array.
 */
export async function renderPdfFileToCanvas(file, options = {}) {
  const {
    scale = 3,
    password = '',
    pageNumber = 1,
    maxDimension = 5200,
    maxPixels = 22_000_000,
    onProgress = null,
    background = '#ffffff',
  } = options;

  let handle = null;
  try {
    handle = await loadPdfDocument(file, { password, onProgress });
    const rendered = await renderPdfPage(handle, pageNumber, {
      scale,
      maxDimension,
      maxPixels,
      background,
    });
    return {
      canvas: rendered.canvas,
      ctx: rendered.ctx,
      width: rendered.width,
      height: rendered.height,
      pageCount: handle.numPages,
      pdf: handle.pdf,
      handle,
      metadata: rendered.metadata,
      workerUsed: handle.workerUsed,
      release: async () => {
        releaseCanvas(rendered.canvas);
        await releasePdfDocument(handle);
      },
    };
  } catch (err) {
    if (handle) await releasePdfDocument(handle);
    throw err;
  }
}

/**
 * Render a File (PDF or image) to a canvas.
 * Backward-compatible return shape + extra metadata.
 */
export async function renderDocumentFileToCanvas(file, options = {}) {
  const {
    scale = 3,
    password = '',
    onProgress = null,
    validate = true,
  } = options;

  const kindInfo = validate ? await validateDocumentFile(file, { allowPdf: true, allowImages: true }) : await detectFileKind(file);

  if (kindInfo.kind === 'pdf') {
    const res = await renderPdfFileToCanvas(file, { scale, password, onProgress });
    return { ...res, kind: 'pdf', fileKind: kindInfo };
  }

  if (kindInfo.kind === 'jpeg' || kindInfo.kind === 'png' || kindInfo.kind === 'webp') {
    const res = await renderImageFileToCanvas(file, { validate: false });
    // Keep API shape similar
    return { ...res, fileKind: kindInfo, workerUsed: null, pdf: null, handle: null, release: async () => { releaseCanvas(res.canvas); } };
  }

  throw makeError(PDF_ERROR_CODES.UNSUPPORTED_FILE, `Unsupported file kind: ${kindInfo.kind}`);
}

/**
 * Render all PDF pages? No - not default. But expose helper for tests/debug.
 */
export async function renderPdfAllPages(file, options = {}) {
  const { password = '', scale = 2, maxPages = 20, onProgress = null } = options;
  const handle = await loadPdfDocument(file, { password, onProgress });
  const pages = [];
  try {
    const total = Math.min(handle.numPages, maxPages);
    for (let i = 1; i <= total; i++) {
      const rendered = await renderPdfPage(handle, i, { scale });
      pages.push({
        pageNumber: i,
        canvas: rendered.canvas,
        ctx: rendered.ctx,
        width: rendered.width,
        height: rendered.height,
        metadata: rendered.metadata,
      });
    }
    return { pages, numPages: handle.numPages, workerUsed: handle.workerUsed, handle };
  } catch (err) {
    // cleanup rendered pages on failure
    for (const p of pages) releaseCanvas(p.canvas);
    await releasePdfDocument(handle);
    throw err;
  }
}

export async function releaseRenderedDocument(result) {
  if (!result) return;
  try { releaseCanvas(result.canvas); } catch {}
  if (result.pages) {
    for (const p of result.pages) { try { releaseCanvas(p.canvas); } catch {} }
  }
  try { await releasePdfDocument(result.handle); } catch {}
  // also support legacy pdf field
  if (result.pdf && !result.handle) {
    try { await result.pdf.destroy?.(); } catch {}
  }
}

// --- Coordinate mapping utilities ---

/**
 * Map a rectangle from rendered canvas pixels back to PDF page point space (scale-1 viewport space).
 * This is useful for debug/export mapping.
 */
export function canvasRectToPdfPointRect(rect, metadata) {
  if (!rect || !metadata) return null;
  const scale = metadata.renderScale || (metadata.viewportWidth ? (metadata.canvasWidth / metadata.viewportWidth) : 1);
  // viewport is at renderScale; viewport scale-1 point = canvasPx / renderScale
  return {
    x: rect.x / scale,
    y: rect.y / scale,
    w: rect.w / scale,
    h: rect.h / scale,
    unit: 'pdf_points_viewport_space_scale1',
  };
}

/**
 * Map a PDF page point rect (viewport scale-1 space) to rendered canvas pixels.
 */
export function pdfPointRectToCanvasRect(rect, metadata) {
  if (!rect || !metadata) return null;
  const scale = metadata.renderScale || 1;
  return {
    x: rect.x * scale,
    y: rect.y * scale,
    w: rect.w * scale,
    h: rect.h * scale,
  };
}

/**
 * Map a canvas pixel rect to normalized 0-1 coordinates relative to rendered page.
 */
export function canvasRectToNormalizedRect(rect, width, height) {
  return {
    x: rect.x / width,
    y: rect.y / height,
    w: rect.w / width,
    h: rect.h / height,
  };
}

/**
 * Map a normalized 0-1 rect to canvas pixels.
 */
export function normalizedRectToCanvasRect(rect, width, height) {
  return {
    x: Math.round(rect.x * width),
    y: Math.round(rect.y * height),
    w: Math.round(rect.w * width),
    h: Math.round(rect.h * height),
  };
}

/**
 * Describe the coordinate mapping for debug/inspection.
 */
export function describeCoordinateMapping(metadata) {
  if (!metadata) return null;
  return {
    pageNumber: metadata.pageNumber,
    numPages: metadata.numPages,
    pagePointSize: { width: metadata.pageWidthPt, height: metadata.pageHeightPt },
    rotation: metadata.rotation,
    pageRotate: metadata.pageRotate,
    mediaBox: metadata.mediaBox,
    cropBox: metadata.cropBox,
    viewBox: metadata.view,
    viewportAtRender: { width: metadata.viewportWidth, height: metadata.viewportHeight },
    canvasPixels: { width: metadata.canvasWidth, height: metadata.canvasHeight },
    renderScale: metadata.renderScale,
    pdfPointToCanvasPx: metadata.pdfPointToCanvasPx,
    note: 'canvasPixel = pdfPoint(viewport scale 1) * renderScale. Full page rendered before cropping.',
  };
}
