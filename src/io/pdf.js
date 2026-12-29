// Apre un file nel browser. PDF con pdf.js locale; scansioni e foto con Tesseract locale. Nessuna richiesta esterna.
import { pageTokens } from './tokens.js';

const V = new URL('../../vendor/', import.meta.url);
let lib;
async function pdfjs() {
  if (!lib) {
    lib = await import(new URL('pdfjs/pdf.min.mjs', V).href);
    lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', V).href;
  }
  return lib;
}

export const MAX_BYTES = 40 * 1024 * 1024, MAX_PAGES = 60;
const MAX_SIDE = 12000; // oltre, alcuni browser restituiscono un disegno vuoto
export class FileError extends Error { constructor(code, message) { super(message); this.code = code; } }

/**
 * @param {File} file
 * @param {{password?:string, signal?:AbortSignal, onProgress?:(p:{phase:string, page?:number, pages?:number, ratio?:number})=>void}} [o]
 */
export async function openFile(file, { password, onProgress = () => {}, signal } = {}) {
  if (file.size > MAX_BYTES) throw new FileError('grande', 'Il file supera i 40 MB.');
  if (!file.size) throw new FileError('vuoto', 'Il file è vuoto.');
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const isPdf = new TextDecoder('latin1').decode(head).includes('%PDF-');
  if (isPdf) return openPdf(file, password, onProgress, signal);
  if (/^image\/(png|jpe?g|webp|bmp|gif)$/.test(file.type) || /\.(png|jpe?g|webp|bmp)$/i.test(file.name)) return openImage(file, onProgress, signal);
  throw new FileError('formato', /heic|heif/i.test(file.type + file.name) ? 'Le foto HEIC non si possono leggere qui: esportala come JPEG e riprova.' : 'Formato non supportato. Servono un PDF, un PNG o un JPEG.');
}

async function openPdf(file, password, onProgress, signal) {
  const lib = await pdfjs();
  onProgress({ phase: 'apertura' });
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()), password,
    standardFontDataUrl: new URL('pdfjs/standard_fonts/', V).href, wasmUrl: new URL('pdfjs/wasm/', V).href, verbosity: 0,
  });
  let doc;
  try { doc = await task.promise; } catch (e) {
    await task.destroy?.();
    if (e?.name === 'PasswordException') return { pages: [], needsPassword: true, wrongPassword: e.code === 2, usedOcr: false, renderPage: null, close() {} };
    throw new FileError('rotto', 'Il PDF è danneggiato o incompleto.');
  }
  if (doc.numPages > MAX_PAGES) { await task.destroy(); throw new FileError('pagine', `Il PDF ha ${doc.numPages} pagine: il limite è ${MAX_PAGES}.`); }
  const pages = [];
  const renderPage = async (n, canvas, scale = 1.5) => {
    const page = await doc.getPage(n), turn = pages[n - 1]?.turn ?? 0;
    const viewport = page.getViewport({ scale, rotation: turn });
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport, background: '#fff' }).promise;
    return { width: viewport.width / scale, height: viewport.height / scale };
  };
  let usedOcr = false, ocr = null;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      signal?.throwIfAborted();
      onProgress({ phase: 'lettura', page: n, pages: doc.numPages });
      const page = await doc.getPage(n), p = await pageTokens(page, n);
      pages.push(p);
      // scansione, oppure modulo con le etichette dentro un'immagine: servono gli occhi dell'OCR
      if (needsOcr(p) && !(p.tokens.length === 0 && await blank(page, lib.OPS))) {
        usedOcr = true;
        ocr ??= await import('./ocr.js');
        const scale = Math.min(300 / 72, Math.sqrt(14e6 / (p.width * p.height)), MAX_SIDE / p.width, MAX_SIDE / p.height), canvas = document.createElement('canvas');
        await renderPage(n, canvas, scale);
        const words = await ocr.recognize(canvas, scale, r => onProgress({ phase: 'ocr', page: n, pages: doc.numPages, ratio: r }), signal);
        p.tokens = merge(p.tokens, words); p.source = 'ocr';
        canvas.width = 0;
      }
    }
  } catch (e) { await ocr?.stop(); await task.destroy(); throw e; }
  await ocr?.stop();
  return { pages, renderPage, usedOcr, needsPassword: false, close: () => task.destroy() };
}

// Pagina davvero vuota: né testo né immagini né tracciati. Le lettere possono anche essere disegnate come forme.
async function blank(page, OPS) {
  const { fnArray } = await page.getOperatorList();
  const marks = ['paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintImageXObjectRepeat', 'paintImageMaskXObjectRepeat', 'paintImageMaskXObjectGroup', 'paintInlineImageXObjectGroup', 'paintSolidColorImageMask', 'constructPath', 'showText', 'showSpacedText', 'shadingFill', 'rawFillPath'].map(k => OPS[k]);
  return !fnArray.some(f => marks.includes(f));
}
const LABELS = /NETTO|TOTALE|COMPETENZE|TRATTENUTE|IMPONIBILE|RITENUTE|RETRIBUZIONE|IRPEF|DESCRIZIONE/i;
export function needsOcr(p) {
  if (p.tokens.length < 12) return true;
  const amounts = p.tokens.filter(t => /^\d[\d.]*,\d{2}-?$/.test(t.text)).length;
  return amounts >= 6 && p.tokens.filter(t => LABELS.test(t.text)).length < 3;
}
function merge(native, ocr) {
  const hit = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 && w * h > 0.3 * Math.min(a.w * a.h, b.w * b.h);
  };
  return [...native, ...ocr.filter(o => !native.some(n => hit(n, o)))];
}

async function openImage(file, onProgress, signal) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new FileError('immagine', 'Questa immagine non si apre.'); }
  if (Math.max(bmp.width / bmp.height, bmp.height / bmp.width) > 12) { bmp.close(); throw new FileError('forma', 'Questa immagine è troppo stretta per contenere un cedolino.'); }
  const width = 595, height = width * bmp.height / bmp.width, k = Math.min(2480 / bmp.width, MAX_SIDE / bmp.height, Math.sqrt(14e6 / (bmp.width * bmp.height)));
  const src = document.createElement('canvas');
  src.width = Math.round(bmp.width * k); src.height = Math.round(bmp.height * k);
  src.getContext('2d').drawImage(bmp, 0, 0, src.width, src.height);
  bmp.close();
  const scale = src.width / width, ocr = await import('./ocr.js');
  let tokens;
  try { tokens = await ocr.recognize(src, scale, r => onProgress({ phase: 'ocr', page: 1, pages: 1, ratio: r }), signal); } finally { await ocr.stop(); }
  return {
    pages: [{ n: 1, width, height, source: 'ocr', tokens }], usedOcr: true, needsPassword: false, close() { src.width = 0; },
    async renderPage(n, canvas, s = 1.5) { canvas.width = Math.round(width * s); canvas.height = Math.round(height * s); canvas.getContext('2d').drawImage(src, 0, 0, canvas.width, canvas.height); return { width, height }; },
  };
}
