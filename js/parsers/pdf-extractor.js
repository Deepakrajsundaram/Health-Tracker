import { extractLabDocument } from './lab-parser.js';

const PDFJS_VERSION = '4.10.38';
const PDFJS_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.mjs`;
const PDFJS_WORKER_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;
const TESSERACT_VERSION = '5.1.1';
let pdfJsPromise;
let tesseractPromise;

export async function extractFromFile(file, onProgress = () => {}) {
  if (!file) throw new Error('Choose a report file first.');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImage = /^image\/(jpeg|png)$/i.test(file.type) || /\.(jpe?g|png)$/i.test(file.name);
  if (!isPdf && !isImage) throw new Error('Supported formats are PDF, JPG and PNG.');
  const extracted = isPdf ? await extractPdf(file, onProgress) : await extractImage(file, onProgress);
  const parsed = extractLabDocument(extracted.text);
  return { ...parsed, pagesProcessed: extracted.pagesProcessed, extractionMode: extracted.mode, warnings: extracted.warnings || [] };
}

async function loadPdfJs() {
  if (window.__HEALTH_TRACKER_TEST_PDFJS__) return window.__HEALTH_TRACKER_TEST_PDFJS__;
  if (!pdfJsPromise) pdfJsPromise = import(PDFJS_URL).then(lib => {
    lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    return lib;
  }).catch(error => {
    pdfJsPromise = null;
    throw new Error(`PDF text engine could not load. Connect to the internet and retry. (${error.message})`);
  });
  return pdfJsPromise;
}

async function extractPdf(file, onProgress) {
  const pdfjs = await loadPdfJs();
  const bytes = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  const pageTexts = [];
  const warnings = [];
  let ocrWorker = null;
  let ocrUsed = false;
  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      onProgress({ phase: 'reading', current: pageNo, total: pdf.numPages, message: `Reading PDF page ${pageNo} of ${pdf.numPages}…` });
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent({ includeMarkedContent: false });
      let pageText = buildPositionedText(content.items || []);
      if (pageText.replace(/\s/g, '').length < 55) {
        try {
          if (!ocrWorker) ocrWorker = await createOcrWorker(onProgress);
          const viewport = page.getViewport({ scale: 1.6 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext('2d', { willReadFrequently: true });
          await page.render({ canvasContext: context, viewport }).promise;
          const result = await ocrWorker.recognize(canvas);
          const ocrText = result?.data?.text || '';
          if (ocrText.trim().length > pageText.trim().length) pageText = ocrText;
          ocrUsed = true;
          canvas.width = 0; canvas.height = 0;
        } catch (error) {
          warnings.push(`OCR could not read page ${pageNo}: ${error.message}`);
        }
      }
      pageTexts.push(`${pageText}\nPage ${pageNo} of ${pdf.numPages}`);
      page.cleanup();
    }
  } finally {
    if (ocrWorker) await ocrWorker.terminate().catch(() => {});
    await pdf.destroy();
  }
  const text = pageTexts.join('\n\n');
  if (text.trim().length < 30) throw new Error('No readable text was found. This PDF may be password-protected or unsupported.');
  return { text, pagesProcessed: pdf.numPages, mode: ocrUsed ? 'pdf-text+ocr' : 'pdf-text', warnings };
}

async function extractImage(file, onProgress) {
  const worker = await createOcrWorker(onProgress);
  try {
    onProgress({ phase: 'ocr', current: 1, total: 1, message: 'Reading image with OCR…' });
    const result = await worker.recognize(file);
    const text = result?.data?.text || '';
    if (text.trim().length < 10) throw new Error('No readable text was found in this image. Try a clearer photo.');
    return { text, pagesProcessed: 1, mode: 'image-ocr', warnings: [] };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

export function buildPositionedText(items) {
  const rows = [];
  for (const item of items) {
    const value = String(item.str || '').replace(/[\r\n]+/g, ' ').trim();
    if (!value) continue;
    const x = Number(item.transform?.[4] || 0);
    const y = Number(item.transform?.[5] || 0);
    let row = rows.find(candidate => Math.abs(candidate.y - y) <= 1.8);
    if (!row) { row = { y, items: [] }; rows.push(row); }
    row.items.push({ x, width: Number(item.width || 0), value });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(row => {
    row.items.sort((a, b) => a.x - b.x);
    let line = '';
    let right = null;
    for (const part of row.items) {
      const gap = right === null ? 0 : part.x - right;
      if (gap > 24) line += '     ';
      else if (gap > 10) line += '   ';
      else if (gap > 3) line += ' ';
      line += part.value;
      right = Math.max(right ?? 0, part.x + part.width);
    }
    return line.trimEnd();
  }).join('\n');
}

async function createOcrWorker(onProgress) {
  const Tesseract = await loadTesseract();
  return Tesseract.createWorker('eng', 1, {
    logger: message => {
      if (message.status) onProgress({ phase: 'ocr', current: Math.round((message.progress || 0) * 100), total: 100, message: `OCR: ${message.status}…` });
    },
    workerPath: `https://cdn.jsdelivr.net/npm/tesseract.js@${TESSERACT_VERSION}/dist/worker.min.js`,
    langPath: 'https://tessdata.projectnaptha.com/4.0.0',
    corePath: `https://cdn.jsdelivr.net/npm/tesseract.js-core@${TESSERACT_VERSION}`
  });
}

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractPromise) tesseractPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-tesseract-loader]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Tesseract), { once: true });
      existing.addEventListener('error', () => reject(new Error('OCR library could not load.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = `https://cdn.jsdelivr.net/npm/tesseract.js@${TESSERACT_VERSION}/dist/tesseract.min.js`;
    script.async = true;
    script.dataset.tesseractLoader = 'true';
    script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR library loaded without its API.'));
    script.onerror = () => reject(new Error('OCR library could not load. Connect to the internet and retry.'));
    document.head.append(script);
  }).catch(error => { tesseractPromise = null; throw error; });
  return tesseractPromise;
}
