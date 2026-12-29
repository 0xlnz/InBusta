// Riconoscimento ottico con Tesseract.js, tutto da file locali. Usato solo se il testo manca.
const V = new URL('../../vendor/tesseract/', import.meta.url).href;
const STALL = 90_000;
let worker = null, report = () => {};

async function start(cancelled) {
  if (worker) return worker;
  const { default: T } = await import(V + 'tesseract.esm.min.js');
  const w = await T.createWorker('ita', T.OEM.LSTM_ONLY, {
    workerPath: V + 'worker.min.js', corePath: V + 'core', langPath: V + 'lang', workerBlobURL: false, gzip: true, cacheMethod: 'none',
    logger: m => { if (m.status === 'recognizing text') report(m.progress); },
  });
  // annullato mentre il motore si caricava: non lasciarlo acceso
  if (cancelled()) { await w.terminate(); throw new Error('annullato'); }
  worker = w;
  await w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1', user_defined_dpi: '300' });
  if (cancelled()) throw new Error('annullato');
  return w;
}

/** @returns {Promise<Token[]>} parole in punti pagina */
export async function recognize(canvas, scale, onProgress = () => {}, signal) {
  // Se il motore si pianta la sua promessa non finisce mai: un limite senza progressi e l'annullamento la chiudono da fuori.
  let timer, fail, abort;
  const stuck = new Promise((_, no) => { fail = no; });
  stuck.catch(() => {});
  const beat = () => { clearTimeout(timer); timer = setTimeout(() => fail(new Error('OCR fermo')), STALL); };
  report = r => { beat(); onProgress(r); };
  abort = () => fail(signal.reason);
  signal?.addEventListener('abort', abort, { once: true });
  beat();
  let data, done = false;
  try {
    signal?.throwIfAborted();
    ({ data } = await Promise.race([start(() => done).then(w => { beat(); return w.recognize(canvas, { rotateAuto: true }, { blocks: true }); }), stuck]));
  } finally { done = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); report = () => {}; }
  const words = (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(x => ({ x, base: l.baseline })))));
  const out = [];
  for (const { x, base } of words) {
    const text = fixText(x.text);
    if (!text || x.confidence < 25) continue;
    const b = x.bbox, h = (b.y1 - b.y0) / scale;
    // la linea di base della riga è più stabile del bordo della parola (virgole, discendenti)
    let yb = b.y1 / scale;
    if (base && base.x1 !== base.x0) { const t = (b.x0 - base.x0) / (base.x1 - base.x0); const y = (base.y0 + t * (base.y1 - base.y0)) / scale; if (Math.abs(y - yb) < 0.6 * h) yb = y; }
    const fs = Math.max(4, Math.min(16, h / 0.75));
    out.push({ text, x: b.x0 / scale, y: b.y0 / scale, w: (b.x1 - b.x0) / scale, h, base: yb, fs, ang: 0, conf: Math.round(x.confidence) });
  }
  return out;
}
export async function stop() { const w = worker; worker = null; try { await w?.terminate(); } catch { /* già chiuso */ } }

/** Errori tipici dell'OCR sui numeri: solo dove la forma è inequivocabile. */
export function fixText(s) {
  let t = s.replace(/^[|[\]{}_~“”‘’'"`]+|[|[\]{}_~“”‘’"`]+$/g, '').trim();
  if (/^[\dOolISB.,]+-?$/.test(t) && /\d/.test(t) && /[.,]/.test(t)) t = t.replace(/[Oo]/g, '0').replace(/[lI]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  t = t.replace(/^(\d{1,3}(?:[.,]\d{3})+)[.](\d{2}-?)$/, (_, a, b) => a.replace(/,/g, '.') + ',' + b); // 1.234.56
  t = t.replace(/^(\d{1,3}),(\d{3}),(\d{2}-?)$/, '$1.$2,$3');
  return t.replace(/^(\d+)\.(\d{2})(-?)$/, '$1,$2$3'); // 167.90
}
