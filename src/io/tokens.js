// Pagina pdf.js -> token normalizzati (una parola per token, punti PDF, origine in alto a sinistra).
const splitGlued = s => {
  // "168,0011,50000" (celle a contatto) o "168,00ORE"
  const two = /^(-?\d{1,3}(?:\.\d{3})*,\d{2})(\d{1,3}(?:\.\d{3})*,\d{2,6}-?)$/.exec(s);
  if (two) return [two[1], two[2]];
  const word = /^(\d{1,3}(?:\.\d{3})*,\d{2})([A-Za-zÀ-ú]{4,}.*)$/.exec(s);
  return word ? [word[1], word[2]] : [s];
};
const garbled = strs => {
  const s = strs.join('');
  let bad = 0;
  for (const ch of s) { const k = ch.codePointAt(0); if (k < 32 || k === 0xFFFD || (k >= 0xE000 && k <= 0xF8FF)) bad++; }
  return s.length > 0 && bad / s.length > 0.05;
};
// Font senza ToUnicode: spesso il codice è l'indice del glifo, cioè ASCII - 29
const shift29 = s => [...s].map(ch => { const k = ch.codePointAt(0); return k >= 3 && k <= 97 ? String.fromCodePoint(k + 29) : ch; }).join('');
const weight = ch => (/[ .,;:'|!iljI/()\-ft]/.test(ch) ? 0.3 : /[mwMW%@]/.test(ch) ? 0.87 : /[A-Z]/.test(ch) ? 0.69 : 0.556);

export async function pageTokens(page, n = page.pageNumber) {
  const vp = page.getViewport({ scale: 1, rotation: 0 });
  const [vx0, , , vy1] = vp.viewBox;
  const tc = await page.getTextContent();
  const raw = tc.items.filter(i => i.str?.trim()).map(i => ({ str: i.str, transform: i.transform, width: i.width, height: i.height, font: i.fontName }));
  try {
    for (const a of await page.getAnnotations()) { // moduli compilabili: il valore non è nel testo
      if (typeof a.fieldValue === 'string' && a.fieldValue.trim() && a.rect) {
        const [x0, y0, x1, y1] = a.rect, size = Math.min(9, y1 - y0);
        raw.push({ str: a.fieldValue, transform: [size, 0, 0, size, x0 + 1, y0 + (y1 - y0 - size) / 2 + size * 0.2], width: Math.min(x1 - x0, a.fieldValue.length * size * 0.5), height: size, font: 'form' });
      }
    }
  } catch { /* le annotazioni sono facoltative */ }
  const byFont = {};
  for (const i of raw) (byFont[i.font] ??= []).push(i.str);
  const bad = new Set(Object.keys(byFont).filter(f => garbled(byFont[f])));
  const angleOf = t => (Math.round(Math.atan2(t[1], t[0]) * 2 / Math.PI) * 90 + 360) % 360;
  const angles = {};
  for (const i of raw) { const a = angleOf(i.transform); angles[a] = (angles[a] ?? 0) + i.str.length; }
  const main = Number(Object.entries(angles).sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0);
  const W = vp.width, H = vp.height;
  // porta l'angolo dominante a 0, scarta il testo ruotato ai margini
  const place = (px, py) => {
    const x = px - vx0, y = vy1 - py;
    if (main === 90) return [H - y, x];
    if (main === 270) return [y, W - x];
    if (main === 180) return [W - x, H - y];
    return [x, y];
  };
  const out = [];
  for (const it of raw) {
    if (angleOf(it.transform) !== main) continue;
    const [a, b, c, d, e, f] = it.transform;
    const fs = Math.hypot(c, d) || it.height || 8, len = Math.hypot(a, b) || 1;
    const str = bad.has(it.font) ? shift29(it.str) : it.str;
    const mono = /mono|courier/i.test(tc.styles?.[it.font]?.fontFamily ?? '');
    const chars = [...str], cum = [0];
    for (const ch of chars) cum.push(cum.at(-1) + (mono ? 1 : weight(ch)));
    const k = it.width / (cum.at(-1) || 1);
    const push = (text, i0, n0) => {
      const u = cum[i0] * k, w = (cum[Math.min(i0 + n0, chars.length)] - cum[i0]) * k;
      const [x, base] = place(e + a / len * u, f + b / len * u);
      out.push({ text, x, y: base - fs * 0.8, w, h: fs, base, fs, ang: 0 });
    };
    const pieces = str.trim().split(/ +/);
    if (pieces.length >= 4 && pieces.filter(p => [...p].length === 1).length / pieces.length > 0.7) {
      // corsa spaziata "1 . 2 3 4 , 5 6": gli spazi doppi separano le parole
      for (const m of str.matchAll(/\S(?:\s?\S)*/g)) push(m[0].replace(/ /g, ''), m.index, m[0].length);
      continue;
    }
    for (const m of str.matchAll(/\S+/g)) {
      let o = m.index;
      for (const p of splitGlued(m[0])) { push(p, o, [...p].length); o += [...p].length; }
    }
  }
  const turned = main === 90 || main === 270;
  return { n, width: turned ? H : W, height: turned ? W : H, turn: main, source: 'pdf', tokens: dedupe(mergeGlyphs(out)) };
}

// finto grassetto: stesso testo stampato due volte a distanza minima
export function dedupe(toks) {
  const seen = new Map(), out = [];
  for (const t of toks) {
    const l = seen.get(t.text) ?? [];
    if (l.some(o => Math.abs(o.x - t.x) < 0.25 * t.fs && Math.abs(o.base - t.base) < 0.25 * t.fs)) continue;
    l.push(t); seen.set(t.text, l); out.push(t);
  }
  return out;
}

// Alcuni gestionali stampano un glifo alla volta: ricompone le parole dalle distanze.
export function mergeGlyphs(toks) {
  if (toks.length < 40 || toks.filter(t => [...t.text].length === 1).length / toks.length < 0.4) {
    return joinSplitNumbers(toks);
  }
  const s = [...toks].sort((p, q) => p.base - q.base || p.x - q.x), rows = [];
  for (const t of s) {
    const r = rows.at(-1);
    if (r && Math.abs(r[0].base - t.base) <= 0.2 * t.fs) r.push(t); else rows.push([t]);
  }
  const out = [];
  for (const r of rows) {
    r.sort((p, q) => p.x - q.x);
    let cur = null;
    for (const t of r) {
      const gap = cur ? t.x - (cur.x + cur.w) : 1e9;
      if (cur && gap < 0.17 * t.fs && gap > -0.5 * t.fs && Math.abs(cur.fs - t.fs) < 0.5) { cur.text += t.text; cur.w = t.x + t.w - cur.x; }
      else out.push(cur = { ...t });
    }
  }
  return joinSplitNumbers(out);
}

// "405" + ",37" · "12,50" + "-" · "(" + "10,00)"
function joinSplitNumbers(toks) {
  const s = [...toks].sort((p, q) => Math.abs(p.base - q.base) > 0.2 * p.fs ? p.base - q.base : p.x - q.x), out = [];
  for (const t of s) {
    const c = out.at(-1), gap = c ? t.x - c.x - c.w : 1e9;
    const same = c && Math.abs(c.base - t.base) <= 0.2 * t.fs && gap < 0.45 * t.fs && gap > -0.3 * t.fs;
    if (same && ((/^[\d.]*\d$/.test(c.text) && /^,\d{2,}/.test(t.text)) || (/,\d{2,}$/.test(c.text) && t.text === '-') || (/^\(-?$/.test(c.text) && /^[\d.,]+-?\)?$/.test(t.text)) || (/^\([\d.,]+$/.test(c.text) && t.text === ')'))) {
      c.text += t.text; c.w = t.x + t.w - c.x;
    } else out.push({ ...t });
  }
  return out;
}
