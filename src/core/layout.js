// Dai token alle celle: frasi e numeri con la loro posizione. Nessuna conoscenza dei cedolini qui dentro.
import { parseDec, parseInt_ } from './numbers.js';

export const keyOf = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9%]/g, '');
const letters = s => (s.match(/[A-Za-zÀ-ú]/g) ?? []).length;

/** Zucchetti stampa a volte una "s" al posto dello spazio: TOTALEsCOMPETENZE. */
function fixSpaces(tokens) {
  const hits = tokens.filter(t => /[A-Z]{3,}s(?:[A-Z]|$)/.test(t.text)).length;
  if (hits < 2) return tokens;
  return tokens.flatMap(t => {
    if (!/[A-Za-z.'0-9]s(?=[A-Z0-9(])/.test(t.text)) return [t];
    const parts = t.text.split(/(?<=[A-Za-z.'0-9])s(?=[A-Z0-9(])/), unit = t.w / t.text.length;
    let o = 0;
    return parts.map(p => { const r = { ...t, text: p, x: t.x + o * unit, w: p.length * unit }; o += p.length + 1; return r; });
  });
}

// Un cedolino fitto ha meno di 2.000 parole: oltre questo limite è un altro documento, e leggerlo bloccherebbe la pagina.
export const MAX_TOKENS = 6000;

/** Migliaia separate da uno spazio: "2 500,00". Solo se nella pagina nessun numero usa un'altra scrittura. */
function joinThousands(toks) {
  if (toks.some(t => /\d[.'’]\d{3},\d{2}|(?<![\d.,])\d{4,},\d{2}/.test(t.text))) return toks;
  const s = [...toks].sort((p, q) => Math.abs(p.base - q.base) > 0.36 * Math.min(p.fs, q.fs) ? p.base - q.base : p.x - q.x);
  const tight = (a, b) => a && b && Math.abs(a.base - b.base) <= 0.36 * b.fs && b.x - a.x - a.w < 0.62 * b.fs && b.x - a.x - a.w > 0;
  const hits = [];
  for (let i = 1; i < s.length; i++) {
    if (!/^\d{3}(?:,\d{2}-?)$/.test(s[i].text) || !/^-?[1-9]\d{0,2}$/.test(s[i - 1].text) || !tight(s[i - 1], s[i])) continue;
    // "RATA 3 250,00": il primo numero può appartenere alla descrizione
    const before = tight(s[i - 2], s[i - 1]) ? s[i - 2].text : null;
    if (!before) hits.push({ i, sure: true });
    else if (/^(?:€|EURO?)$|:$|TOTAL|COMPETENZ|TRATTENUT|NETTO|PAGARE|BUSTA|LORD/i.test(before)) hits.push({ i, sure: false });
  }
  // una coppia sola può essere un codice o una quantità accanto all'importo
  // a meno che non sia il valore di un totale: "TOTALE COMPETENZE 1 100,00"
  const total = i => { const a = s[i - 1]; return s.some(t => /^(?:TOTAL[EI]|NETTO|PAGARE)$/i.test(t.text) && (Math.abs(t.base - a.base) <= 0.36 * a.fs ? t.x < a.x && !s.some(n => /,\d{2}-?$/.test(n.text) && Math.abs(n.base - a.base) <= 0.36 * a.fs && n.x > t.x && n.x < a.x) : t.base < a.base && a.base - t.base < 2.4 * a.fs && t.x < s[i].x + s[i].w && t.x + t.w > a.x - 60)); };
  const sure = hits.filter(h => h.sure);
  if (!sure.length || (hits.length < 2 && !total(sure[0].i))) return toks;
  const gone = new Set();
  for (const { i } of hits) { const a = s[i - 1], b = s[i]; s[i] = { ...b, text: a.text + '.' + b.text, x: a.x, w: b.x + b.w - a.x }; gone.add(i - 1); }
  return s.filter((_, i) => !gone.has(i));
}

export function buildPage(page) {
  const toks = joinThousands(fixSpaces(page.tokens).filter(t => t.text.trim()));
  const sorted = [...toks].sort((p, q) => p.base - q.base || p.x - q.x), rows = [];
  for (const t of sorted) {
    const r = rows.at(-1);
    if (r && Math.abs(r.base - t.base) <= 0.36 * Math.min(r.fs, t.fs)) r.toks.push(t);
    else rows.push({ base: t.base, fs: t.fs, toks: [t] });
  }
  const cells = [];
  for (const [ri, r] of rows.entries()) {
    r.toks.sort((p, q) => p.x - q.x);
    let cur = null;
    r.cells = [];
    r.toks.forEach((t, i) => {
      const x1 = t.x + t.w, prev = r.toks[i - 1], next = r.toks[i + 1];
      const gapL = prev ? t.x - prev.x - prev.w : 1e9, gapR = next ? next.x - x1 : 1e9;
      let num = parseDec(t.text);
      if (!num && gapL > 0.8 * t.fs) { const n = parseInt_(t.text); if (n && (gapR > 0.8 * t.fs || /^(ORE|GG|GIORNI|%)$/i.test(next?.text ?? ''))) num = n; }
      const make = () => ({ page: page.n, row: ri, base: t.base, fs: t.fs, x0: t.x, x1, y: t.y, h: t.h, toks: [t] });
      if (num) { r.cells.push({ ...make(), text: t.text, num, key: '', words: [] }); cur = null; return; }
      if (cur && gapL <= 0.95 * t.fs) {
        cur.words.push({ at: cur.key.length, x0: t.x, x1 }); cur.key += keyOf(t.text); cur.text += ' ' + t.text; cur.x1 = Math.max(cur.x1, x1); cur.toks.push(t);
      } else {
        cur = { ...make(), text: t.text, num: null, key: keyOf(t.text), words: [{ at: 0, x0: t.x, x1 }] };
        r.cells.push(cur);
      }
    });
    cells.push(...r.cells);
  }
  // etichette su due righe: "TOTALE" sopra "COMPETENZE"
  const stacked = [], text = new Map(cells.map(c => [c, c.num ? 0 : letters(c.text)]));
  for (let i = 0; i < rows.length; i++) {
    for (const a of rows[i].cells) {
      if (a.num || a.words.length > 2 || text.get(a) < 3 || a.key.length > 18) continue;
      for (let j = i + 1; j < rows.length && rows[j].base - a.base < 1.45 * a.fs; j++) {
        for (const b of rows[j].cells) {
          if (b.num || b.words.length > 3 || text.get(b) < 2 || rows[j].base - a.base < 0.6 * a.fs) continue;
          const ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
          if (ov > 0.5 * Math.min(a.x1 - a.x0, b.x1 - b.x0)) {
            stacked.push({ ...b, text: `${a.text} ${b.text}`, key: a.key + b.key, x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y: a.y, h: b.y + b.h - a.y, stacked: true, parts: [a, b],
              words: [...a.words, ...b.words.map(w => ({ ...w, at: w.at + a.key.length }))] });
          }
        }
      }
    }
  }
  // stampe con la "s" al posto dello spazio anche fra minuscole: si confronta ignorando tutte le S
  const loose = page.tokens.filter(t => /[A-Z]{3,}s(?:[A-Z]|$)/.test(t.text)).length >= 2;
  // tabelle con le colonne ANNO e MESE: i valori sotto ANNO sono progressivi, non del mese
  const year = new Set();
  for (const [i, r] of rows.entries()) {
    const month = r.cells.some(c => /^(?:MESE|MENSILE|MENSILI|DELMESE|MESECORRENTE)$/.test(c.key));
    const Y = r.cells.filter(c => /^(?:ANNO|ANNUALE|ANNUALI|ANNOINCORSO|PROGR|PROGRESSIV[OI]|AP|AC)$/.test(c.key));
    if (!month || !Y.length || r.cells.some(c => c.num || /20\d\d|GENNAIO|FEBBRAIO|MARZO|APRILE|MAGGIO|GIUGNO|LUGLIO|AGOSTO|SETTEMBRE|OTTOBRE|NOVEMBRE|DICEMBRE/.test(c.key || c.text))) continue;
    let base = r.base;
    const mid = c => (c.x0 + c.x1) / 2, heads = r.cells.filter(isLabel);
    // un altro riquadro alla destra della tabella non ne fa parte
    const cols = r.cells.filter(c => Y.includes(c) || /^(?:MESE|MENSILE|MENSILI|DELMESE|MESECORRENTE)$/.test(c.key)), end = Math.max(...cols.map(c => c.x1)), from = Math.max(...cols.map(c => c.x0));
    const lines = [];
    for (let j = i + 1; j < rows.length && rows[j].base - base < 3.6 * r.fs; j++) {
      const vals = rows[j].cells.filter(c => c.num && !rows[j].cells.some(o => isLabel(o) && o.x0 >= from && o.x0 < c.x0)), labels = rows[j].cells.filter(c => isLabel(c) && c.x0 < end).length;
      // la tabella finisce dove una riga porta più etichette, ognuna col suo importo
      if (labels > Y.length) break;
      if (!vals.length) continue;
      base = rows[j].base; lines.push(vals);
    }
    // dove cade il bordo destro di ogni colonna lo dicono le righe complete; senza, si va per vicinanza all'intestazione
    const order = [...cols].sort((a, b) => a.x0 - b.x0), whole = lines.filter(v => v.length === order.length && v.every((c, k) => !k || c.x0 > v[k - 1].x1));
    const edge = whole.length ? order.map((h, k) => ({ h, x: whole.map(v => v[k].x1).sort((a, b) => a - b)[whole.length >> 1] })) : null;
    const close = (h, c) => Math.min(Math.abs(mid(h) - mid(c)), Math.abs(h.x1 - c.x1));
    for (const c of lines.flat()) {
      const h = edge ? edge.reduce((b, e) => Math.abs(e.x - c.x1) < Math.abs(b.x - c.x1) ? e : b).h : heads.reduce((b, h) => close(h, c) < close(b, c) ? h : b);
      if (Y.includes(h)) year.add(c);
    }
  }
  return { loose, year, n: page.n, width: page.width, height: page.height, source: page.source, rows, cells, stacked };
}

export const refOf = c => ({ page: c.page, x: c.x0, y: c.y, w: c.x1 - c.x0, h: c.h });
export const isLabel = c => !c.num && letters(c.text) >= 2;

const anchored = new Map();
const whole = re => { let r = anchored.get(re.source); if (!r) anchored.set(re.source, r = new RegExp(`^(?:${re.source})$`)); return r; };

/** Trova un'etichetta: la regex deve coprire parole intere (chiave senza spazi), la più lunga possibile. */
export function findLabels(pg, re, { stacked = true } = {}) {
  const full = whole(re), noS = pg.loose ? whole(new RegExp(re.source.replace(/(?<!\\)S/g, ''))) : null, out = [];
  for (const c of stacked ? [...pg.cells, ...pg.stacked] : pg.cells) {
    if (c.num || !c.key) continue;
    const at = i => c.words[i]?.at ?? c.key.length;
    for (let i = 0; i < c.words.length; i++) {
      for (let j = Math.min(c.words.length, i + 8); j > i; j--) {
        const key = c.key.slice(at(i), at(j));
        if (!key || !(full.test(key) || noS?.test(key.replace(/S/g, '')))) continue;
        out.push({ page: c.page, cell: c, key, base: c.base, fs: c.fs, x0: c.stacked ? c.x0 : c.words[i].x0, x1: c.stacked ? c.x1 : c.words[j - 1].x1, tail: c.key.slice(at(j)), head: c.key.slice(0, at(i)) });
        i = j - 1;
        break;
      }
    }
  }
  return out;
}

/** Valori numerici plausibili per un'etichetta: a destra sulla stessa riga, oppure sotto nella sua casella. */
/** L'etichetta sopra è più vicina di quella sotto? A parità di distanza decide la prima riga del blocco: se è un valore, le etichette stanno sotto. */
function closer(pg, above, below, up) {
  if (Math.abs(above - below) > 1) return above < below;
  let base = up.base;
  for (;;) {
    const prev = pg.rows.filter(r => r.base < base - 2).at(-1);
    if (!prev || base - prev.base > above + 1.5) return !pg.rows.find(r => r.base === base)?.cells.every(c => !isLabel(c));
    base = prev.base;
  }
}
export function valuesFor(pg, L, { minDec = 2, maxDec = 5, reach = 0.85, down, year = false } = {}) {
  const skip = c => !year && pg.year?.has(c);
  const ok = c => c.num && !skip(c) && c.num.dec >= minDec && c.num.dec <= maxDec;
  const parts = L.cell.parts ?? [L.cell];
  const side = pg.cells.filter(c => !parts.includes(c) && c.x0 >= L.x1 - 1 && Math.abs(c.base - L.base) <= 0.55 * Math.max(L.fs, 5)).sort((a, b) => a.x0 - b.x0);
  const out = [];
  if (!L.tail || /^(EURO?|E|ORE|GG)$/.test(L.tail)) {
    for (const c of side) {
      if (c.x0 - L.x1 > reach * pg.width) break;
      if (isLabel(c) && !/^(EURO?|E|ORE|GG|DI|IMPORTO)$/.test(c.key)) break;
      if (skip(c)) continue;
      if (ok(c)) { out.push({ cell: c, how: 'right', d: c.x0 - L.x1 }); break; }
    }
  }
  if (pg.captions) { // didascalie sotto i valori
    if (!out.length) {
      const up = pg.cells.filter(c => c.base < L.base - 0.45 * L.fs && c.base >= L.base - 2.4 * L.fs && ok(c) && c.x1 > L.x0 + 1 && c.x0 < Math.max(L.x1, (side[0]?.x0 ?? pg.width) - 4)).sort((a, b) => b.base - a.base || a.x0 - b.x0)[0];
      // un valore appartiene all'etichetta più vicina: se ne ha una altrettanto vicina sopra, il riquadro è normale
      const own = pg.captions !== 'strict' || !up || !pg.cells.some(c => isLabel(c) && c.base < up.base - 0.45 * up.fs && closer(pg, up.base - c.base, L.base - up.base, up) && c.x0 < up.x1 + 2 && c.x1 > up.x0 - 60);
      if (up && own) out.push({ cell: up, how: 'above', d: L.base - up.base });
    }
    return out;
  }
  const inner = L.tail ? L.cell.words.find(w => w.x0 > L.x1 - 1) : null; // altra etichetta fusa nella stessa cella
  const next = side[0];
  const xMax = Math.min(inner?.x0 ?? 1e9, next?.x0 ?? 1e9, L.x1 + 0.35 * pg.width) + 2;
  const limit = down ?? Math.max(33, 3.3 * L.fs);
  const below = pg.cells.filter(c => c.base > L.base + 0.45 * L.fs && c.base <= L.base + limit).sort((a, b) => a.base - b.base || a.x0 - b.x0);
  let hitBase = null;
  for (const c of below) {
    if (hitBase !== null && c.base > hitBase + 0.5 * c.fs) break;
    if (isLabel(c) && !/^(EURO?|E|ORE|GG)$/.test(c.key) && c.x0 < L.x1 && c.x1 > L.x0) break;
    if (ok(c) && c.x1 > L.x0 + 1 && c.x1 <= Math.max(xMax, L.x1 + 2)) { out.push({ cell: c, how: 'below', d: c.base - L.base }); hitBase = c.base; }
  }
  return out;
}

/** Testo associato a un'etichetta di testata. */
export function textFor(pg, L, test = () => true) {
  const parts = L.cell.parts ?? [L.cell];
  const side = pg.cells.filter(c => !parts.includes(c) && c.x0 >= L.x1 - 1 && Math.abs(c.base - L.base) <= 0.55 * Math.max(L.fs, 5)).sort((a, b) => a.x0 - b.x0);
  const nextX = side[0]?.x0 ?? pg.width;
  if (/:$/.test(L.cell.text) || !L.tail) {
    const c = side[0];
    if (c && c.x0 - L.x1 < 14 * L.fs && test(c.text) && /:\s*$/.test(L.cell.text)) return c;
  }
  if (L.tail && /:/.test(L.cell.text)) {
    const t = L.cell.text.slice(L.cell.text.indexOf(':') + 1).trim();
    if (t && test(t)) return { ...L.cell, text: t };
  }
  const below = pg.cells.filter(c => c.base > L.base + 0.45 * L.fs && c.base <= L.base + Math.max(26, 3 * L.fs) && c.x0 >= L.x0 - 5 && c.x0 < Math.max(nextX - 2, L.x1)).sort((a, b) => a.base - b.base || a.x0 - b.x0);
  if (below[0] && test(below[0].text)) return below[0];
  const c = side[0];
  return c && c.x0 - L.x1 < 8 * L.fs && test(c.text) ? c : null;
}
