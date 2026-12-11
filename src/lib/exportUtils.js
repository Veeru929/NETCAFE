/**
 * Export utilities for NETCAFE.
 * - Real A4 PDF (PDF page size 210x297mm, image embedded at physical placement)
 * - ZIP of individual images
 *
 * Uses pdf-lib (PDF generation) and jszip (ZIP). No fake PDFs.
 */
import { PDFDocument, rgb } from 'pdf-lib';
import JSZip from 'jszip';

const MM_TO_PT = 72 / 25.4; // 1mm = 2.834645... pt
const A4_W_MM = 210;
const A4_H_MM = 297;
const A4_W_PT = A4_W_MM * MM_TO_PT;
const A4_H_PT = A4_H_MM * MM_TO_PT;

function sanitizeFilename(name, fallback = 'netcafe-export') {
  const base = String(name || '').trim() || fallback;
  return base.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 120) || fallback;
}

function canvasToPngBytes(canvas) {
  const dataUrl = canvas.toDataURL('image/png');
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Create a real single-page A4 PDF with the given canvas embedded full-page.
 * @param {HTMLCanvasElement} canvas - A4 sheet canvas (expected 2480x3508 for 300DPI)
 * @param {object} opts
 * @param {string} opts.title
 * @returns {Promise<{bytes: Uint8Array, pageWidthPt:number, pageHeightPt:number, imageWidthPx:number, imageHeightPx:number}>}
 */
export async function canvasToA4Pdf(canvas, opts = {}) {
  if (!canvas) throw new Error('No canvas to export as PDF');
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([A4_W_PT, A4_H_PT]); // portrait A4 in points

  const pngBytes = canvasToPngBytes(canvas);
  const pngImage = await pdfDoc.embedPng(pngBytes);

  // Place image to fill the full A4 page (0,0 is bottom-left in PDF coords)
  page.drawImage(pngImage, {
    x: 0,
    y: 0,
    width: A4_W_PT,
    height: A4_H_PT,
  });

  // Metadata (non-sensitive, no on-page labels)
  pdfDoc.setTitle(String(opts.title || 'A4 Print Sheet').slice(0, 120));
  pdfDoc.setCreator('Document Print Tool');
  pdfDoc.setProducer('pdf-lib');
  pdfDoc.setCreationDate(new Date());
  pdfDoc.setModificationDate(new Date());

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  return {
    bytes,
    pageWidthPt: A4_W_PT,
    pageHeightPt: A4_H_PT,
    pageWidthMm: A4_W_MM,
    pageHeightMm: A4_H_MM,
    imageWidthPx: canvas.width,
    imageHeightPx: canvas.height,
  };
}

export async function downloadA4Pdf(canvas, filenameBase, opts = {}) {
  const name = sanitizeFilename(filenameBase, 'netcafe-print') + '.pdf';
  const result = await canvasToA4Pdf(canvas, opts);
  const blob = new Blob([result.bytes], { type: 'application/pdf' });
  downloadBlob(blob, name);
  return { filename: name, ...result };
}

/**
 * Create a PDF with one or more A4 pages (each canvas = one A4 page).
 */
export async function canvasesToA4Pdf(canvases, opts = {}) {
  const list = (canvases || []).filter(Boolean);
  if (list.length === 0) throw new Error('No pages to export as PDF');
  const pdfDoc = await PDFDocument.create();
  for (const canvas of list) {
    const page = pdfDoc.addPage([A4_W_PT, A4_H_PT]);
    const pngBytes = canvasToPngBytes(canvas);
    const pngImage = await pdfDoc.embedPng(pngBytes);
    page.drawImage(pngImage, { x: 0, y: 0, width: A4_W_PT, height: A4_H_PT });
  }
  pdfDoc.setTitle(String(opts.title || 'A4 Print Sheet').slice(0, 120));
  pdfDoc.setCreator('Document Print Tool');
  pdfDoc.setProducer('pdf-lib');
  const bytes = await pdfDoc.save({ useObjectStreams: false });
  return {
    bytes,
    pageCount: list.length,
    pageWidthPt: A4_W_PT,
    pageHeightPt: A4_H_PT,
    pageWidthMm: A4_W_MM,
    pageHeightMm: A4_H_MM,
    pages: list.map((c) => ({ widthPx: c.width, heightPx: c.height })),
  };
}

export async function downloadMultiPageA4Pdf(canvases, filenameBase, opts = {}) {
  const name = sanitizeFilename(filenameBase, 'netcafe-print') + '.pdf';
  const result = await canvasesToA4Pdf(canvases, opts);
  const blob = new Blob([result.bytes], { type: 'application/pdf' });
  downloadBlob(blob, name);
  return { filename: name, ...result };
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG'));
    }, 'image/png');
  });
}

/**
 * Download a ZIP containing selected canvases as PNGs.
 * @param {Array<{name:string, canvas:HTMLCanvasElement}>} items
 */
export async function downloadZip(items, filenameBase) {
  const zip = new JSZip();
  const used = new Set();
  for (const item of (items || [])) {
    if (!item?.canvas) continue;
    let name = sanitizeFilename(item.name || 'image', 'image');
    if (!name.toLowerCase().endsWith('.png')) name += '.png';
    // de-dupe names
    let final = name;
    let n = 2;
    while (used.has(final)) {
      final = name.replace(/\.png$/i, `-${n}.png`);
      n++;
    }
    used.add(final);
    const blob = await canvasToPngBlob(item.canvas);
    zip.file(final, blob);
  }
  if (used.size === 0) throw new Error('No images to zip');
  const out = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const filename = sanitizeFilename(filenameBase, 'netcafe-cards') + '.zip';
  downloadBlob(out, filename);
  return { filename, count: used.size };
}

/**
 * Convenience: build a standard set of export items for a single card result.
 */
export function buildSingleCardExportItems({ frontCanvas, backCanvas, sheetCanvas, fileBase }) {
  const base = sanitizeFilename(fileBase, 'card');
  const items = [];
  if (frontCanvas) items.push({ name: `${base}-front.png`, canvas: frontCanvas });
  if (backCanvas) items.push({ name: `${base}-back.png`, canvas: backCanvas });
  if (sheetCanvas) items.push({ name: `${base}-a4-sheet.png`, canvas: sheetCanvas });
  return items;
}

export function getPdfExportInfo(result) {
  if (!result) return null;
  return {
    pageWidthMm: A4_W_MM,
    pageHeightMm: A4_H_MM,
    pageWidthPt: A4_W_PT,
    pageHeightPt: A4_H_PT,
    imageWidthPx: result.imageWidthPx,
    imageHeightPx: result.imageHeightPx,
    pageCount: result.pageCount || 1,
  };
}
