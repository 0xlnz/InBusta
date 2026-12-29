// Corpo del cedolino: intestazioni di colonna, righe, assegnazione degli importi alle colonne.
import { isLabel, refOf, findLabels } from './layout.js';
import { classify, normalize, CATEGORIES } from './lexicon.js';
import { round2 } from './numbers.js';

const HEAD = [
  ['both', /COMPETENZE(?:O|E)?(?:RITENUTE|TRATTENUTE)|(?:RITENUTE|TRATTENUTE)COMPETENZE/],
  ['comp', /COMPETENZE|SPETTANZE|IMPORTICOMPETENZE|COMPENSI|EMOLUMENTI|RETRIBUZIONI|ASSEGNI|AVERE|(?:IMPORT[OI]|VOCI)?A(?:CREDITO|FAVORE)/],
  ['tratt', /TRATTENUTE|RITENUTE|DARE|(?:IMPORT[OI]|VOCI)?ADEBITO/],
  ['amount', /IMPORTO|IMPORTI|TOTALEVOCE/],
  ['fig', /IMPORTIFIGURATI|FIGURATIV[OIE]|FIGURATI|STATISTICHE|STAT|NEUTR[AEO]|DATISTATISTICI/],
  ['base', /IMPORTOBASE|DATOBASE|IMPORTOUNITARIO|VALOREUNITARIO|VALUNIT\w*|BASE|IMPONIBILE|IMPONIB|TARIFFA|UNITARIO|PAGAORARIA|VALOREBASE|VALORE/],
  ['qty', /OREGIORNI|OREGG\w*|ORE|GIORNI|QUANTITA|QTA|QTAUM|QUANT|RIFERIMENTO|RIF|TEMPO|NUMERO|OREGGNUM|PERIODOQUANTITA/],
  ['rate', /ALIQUOTA|ALIQ|%|PERC/],
  ['unit', /UNITADI|UNITADIMISURA|UM|MISURA/],
  ['code', /CODICE|COD|CODVOCE|VOCE|CODICEVOCE/],
  ['desc', /VOCIVARIABILIDELMESE|DESCRIZIONEVOCE|DESCRIZIONE|DESCRIZIONEVOCI|VOCI|VOCEDESCRIZIONE|CODICEDESCRIZIONE|CODICEDESCRIZIONEVOCE|CODDESCRIZIONE|VOCEDIRETRIBUZIONE|VOCERETRIBUTIVA|DESCRIZIONEDELLAVOCE|CAUSALE/],
];
// parole che nel testo corrente capitano spesso: valgono solo se occupano da sole la cella
const GENERIC = /^(?:COMPENSI|EMOLUMENTI|RETRIBUZIONI|ASSEGNI|AVERE|DARE|ACREDITO|AFAVORE|ADEBITO)$/;
// ...oppure in un titolo breve fatto solo di parole da intestazione: IMPORTO AVERE, COMPENSI LORDI
const QUALIFIER = /^(?:IMPORT[OI]|EURO?|LORD[IOE]|FISS[IE]|VARI|COMPETENZE|TRATTENUTE|RITENUTE|E|ED|INDENNITA|COLONNA|OREGG|ORE|GG|GIORNI|QUANTITA|QTA|BASE|TARIFFA|DATO|UNITARI[OA]|COD|CODICE|DESCRIZIONE|VOCE|VOCI)$/;
const short = c => c.words.every((w, i) => { const k = c.key.slice(w.at, c.words[i + 1]?.at ?? c.key.length); return GENERIC.test(k) || QUALIFIER.test(k); });
const roleOf = key => HEAD.find(([, re]) => new RegExp(`^(?:${re.source})$`).test(key))?.[0] ?? null;

/** Riga di intestazione: almeno COMPETENZE e TRATTENUTE, oppure descrizione + colonna unica. */
function headerAt(pg, i) {
  const row = pg.rows[i];
  if (row.cells.some(c => c.num && c.num.dec >= 2) || row.cells.some(c => /^DESCRIZIONECONTRIBUT/.test(c.key))) return null;
  const cols = [];
  const add = (role, key, x0, x1) => cols.push({ role, key, x0, x1 });
  const take = cells => {
    for (const c of cells) {
      if (c.num) continue;
      const whole = roleOf(c.key);
      if (whole) { add(whole, c.key, c.x0, c.x1); continue; }
      // intestazioni vicine fuse nella stessa cella: prova a dividerle parola per parola, dalle più lunghe
      let k = 0;
      while (k < c.words.length) {
        let done = false;
        for (let e = Math.min(c.words.length, k + 4); e > k; e--) {
          const key = c.key.slice(c.words[k].at, c.words[e]?.at ?? c.key.length), role = GENERIC.test(key) && !short(c) ? null : roleOf(key);
          if (role) { add(role, key, c.words[k].x0, c.words[e - 1].x1); k = e; done = true; break; }
        }
        const unit = !done && k && cols.at(-1).role !== 'other' && /^(?:EURO?|LORD[OIE])$/.test(c.key.slice(c.words[k].at, c.words[k + 1]?.at ?? c.key.length));
        if (unit) cols.at(-1).x1 = c.words[k++].x1; // "DARE EURO": una colonna sola
        else if (!done) { add('other', c.key.slice(c.words[k].at, c.words[k + 1]?.at ?? c.key.length), c.words[k].x0, c.words[k].x1); k++; }
      }
    }
  };
  take(row.cells);
  const has = r => cols.some(c => c.role === r);
  if (/TOTAL|TOT/.test(row.cells.map(c => c.key).join('|'))) return null;
  const money = (has('comp') && has('tratt')) || has('both') || ((has('desc') || has('code')) && has('amount') && cols.length >= 3);
  if (!money) return null;
  // seconda riga d'intestazione appena sopra o sotto
  let last = i;
  for (const j of [i - 1, i + 1]) {
    const r = pg.rows[j];
    if (!r || Math.abs(r.base - row.base) > 1.9 * row.fs || r.cells.some(c => c.num) || r.cells.some(c => /TOT|NETTO/.test(c.key))) continue;
    if (r.cells.every(c => roleOf(c.key) || c.key.length <= 14)) {
      const before = cols.length; take(r.cells);
      for (let k = cols.length - 1; k >= before; k--) if (cols.slice(0, before).some(o => Math.min(o.x1, cols[k].x1) > Math.max(o.x0, cols[k].x0)) || (cols[k].role === 'other' && !/^[CINT]$/.test(cols[k].key))) cols.splice(k, 1);
      if (j > i) last = j;
    }
  }
  cols.sort((a, b) => a.x0 - b.x0);
  return { row: i, last, cols, base: row.base, fs: row.fs };
}

const END = /^(?:TOTAL[EI]|TOT(?=[A-Z])|NETTO|PROGRESSIV|PROGR|RATEI|DATISTATISTICI|DESCRIZIONECONTRIBUTO|IMPONIBILECONTR|CAUSALEPRESENZE|SITUAZIONE|SEGUE|DETRAZIONI(?=$)|RIEPILOGO)/;
const SECTION = [[/^(?:COMPETENZE(?:FISSE|ACCESSORIE|LORDE)?|SPETTANZE|VOCICOMPETENZE|ASSEGNI)$/, 'comp'], [/^(?:TRATTENUTE|RITENUTE|RITENUTE\w{4,30}|TRATTENUTE\w{4,30}|ALTRERITENUTE)$/, 'tratt'], [/^VOCINEUTRE|^VOCIFIGURATIVE|^DATISTATISTICI/, 'info']];

/** Estrae le righe grezze: { code, desc, nums:[{v,dec,x0,x1,role}], ref, marks } */
export function readTables(pg, prev = null) {
  const tables = [];
  const start = prev ? continues(pg, prev) : -1;
  for (let i = Math.max(0, start); i < pg.rows.length; i++) {
    const h = i === start ? { row: i - 1, last: i - 1, cols: prev.header.cols, base: pg.rows[i].base - pg.rows[i].fs, fs: pg.rows[i].fs, inherited: true } : headerAt(pg, i);
    if (!h) continue;
    const moneyCols = h.cols.filter(c => ['comp', 'tratt', 'both', 'amount'].includes(c.role));
    const firstNum = Math.min(...h.cols.filter(c => ['qty', 'base', 'rate', 'unit', 'fig', 'comp', 'tratt', 'both', 'amount'].includes(c.role)).map(c => c.x0));
    const descCol = h.cols.find(c => c.role === 'desc') ?? h.cols.find(c => c.role === 'code');
    // la descrizione può stare anche a destra di una colonna di importi
    const textMax = Math.min(...h.cols.filter(c => !['desc', 'code', 'other'].includes(c.role) && c.x0 > (descCol?.x0 ?? 0)).map(c => c.x0), 1e9);
    const lastMoney = Math.max(...moneyCols.map(c => c.x1));
    const after = h.cols.filter(c => c.x0 > lastMoney + 1);
    const flagCols = after.filter(c => /^[CINT]$/.test(c.key));
    const trailing = after.some(c => ['desc', 'qty', 'base', 'rate'].includes(c.role)); // importi a sinistra della descrizione
    const xEnd = trailing ? 1e9 : after.find(c => !/^[CINT]$/.test(c.key))?.x0 ?? 1e9;
    const xMax = trailing ? 1e9 : lastMoney + 60;
    const left = Math.min(...h.cols.map(c => c.x0));
    const lines = [];
    let j = h.last + 1, blank = 0, prevBase = h.base, section = null;
    for (let k = i - 1; k >= 0 && h.base - pg.rows[k].base < 26 && !section; k--) { // titolo di sezione sopra l'intestazione (NoiPA)
      const only = pg.rows[k].cells.filter(isLabel);
      if (only.length === 1 && !pg.rows[k].cells.some(c => c.num)) section = SECTION.find(([re]) => re.test(only[0].key))?.[1] ?? null;
    }
    for (; j < pg.rows.length; j++) {
      const r = pg.rows[j];
      if (r.base - prevBase > 0.16 * pg.height) break; // il corpo può avere vuoti, ma non così grandi
      if (headerAt(pg, j)) break;
      const cells = r.cells.filter(c => c.x0 < Math.min(xEnd - 1, xMax));
      if (!cells.length) continue;
      const text = cells.filter(c => !c.num && c.x0 < Math.max(textMax, firstNum) + 0.12 * pg.width);
      const nums = cells.filter(c => c.num);
      const lead = text.find(c => c.key.length > 1);
      const labels = cells.filter(isLabel);
      if (lead && END.test(lead.key) && !/^TOT\w*(?:ORE|GIORNI)/.test(lead.key) && !(/^(?:IMPONIBILE|DETRAZ|PROGR)/.test(lead.key) && labels.length === 1 && nums.length)) break;
      if (labels.length >= 3 && !nums.some(c => c.num.dec >= 2)) break;
      if (labels.length >= 2 && !nums.length && labels.some(c => /^(?:TOTALE|NETTO|IMPONIBILE|IRPEF|IMPOSTA)/.test(c.key))) break;
      const sec = !nums.length && labels.length === 1 && SECTION.find(([re]) => re.test(labels[0].key));
      if (sec) { section = sec[1]; prevBase = r.base; continue; }
      if (!lead || !nums.length) { if (++blank > 25) break; continue; }
      blank = 0; prevBase = r.base;
      lines.push(rawLine(pg, r, text, nums, { section, flagCols, xEnd, firstNum }));
    }
    if (lines.length) tables.push({ page: pg.n, header: h, moneyCols, flagCols, lines, end: pg.rows[j]?.base ?? pg.height, start: h.base, left });
    i = Math.max(i, j - 1);
  }
  return tables;
}

/** Pagina senza intestazione che continua la tabella della precedente: stesse colonne, stessi allineamenti. */
function continues(pg, prev) {
  if (pg.rows.some((_, i) => headerAt(pg, i))) return -1;
  const ends = [...prev.moneyCols.map(c => c.x1), ...prev.lines.flatMap(l => l.nums.filter(n => n.dec === 2).map(n => n.x1))], lefts = prev.lines.map(l => l.ref.x);
  return pg.rows.findIndex(r => {
    const lead = r.cells[0], n = r.cells.filter(c => c.num?.dec === 2).at(-1);
    return lead && n && r.cells.some(c => isLabel(c)) && !r.cells.some(c => END.test(c.key)) && lefts.some(x => Math.abs(x - lead.x0) < 4) && ends.some(x => Math.abs(x - n.x1) < 3);
  });
}

function rawLine(pg, r, text, nums, extra = {}) {
  // "STRAORDINARIO 25,00 %": i numeri attaccati al testo, prima delle colonne, fanno parte della descrizione
  const inDesc = new Set();
  if (extra.firstNum) for (const c of nums) {
    const before = r.toks.filter(t => t.x < c.x0 && t !== c.toks[0]).at(-1);
    if (before && c.x1 < extra.firstNum - 2 && /[A-Za-z]/.test(before.text) && c.x0 - before.x - before.w <= 0.95 * c.fs && text.some(l => l.toks.includes(before)) && nums.length > 1) inDesc.add(c);
  }
  nums = nums.filter(c => !inDesc.has(c));
  let words = [...text, ...inDesc].sort((a, b) => a.x0 - b.x0).flatMap(c => c.toks.map(t => t.text)).filter(t => t !== '*' || false);
  const stars = r.toks.filter(t => /^\*$/.test(t.text));
  let code = '';
  const m = /^(\**)([A-Z]{0,4}\d[\dA-Z]{0,6}|\d{1,6})$/.exec(words[0] ?? '');
  if (m && words.length > 1) { code = m[2]; words = words.slice(1); }
  const firstInt = r.cells.find(c => c.num && c.num.dec === 0 && c.x0 < (text[0]?.x0 ?? 0));
  if (!code && firstInt) code = firstInt.text;
  if (/^(\+\+|[A-Z]{2})$/.test(words[0] ?? '') && words[0] === '++') words = words.slice(1);
  const desc = words.join(' ').replace(/^\*+\s*/, '').replace(/^\W+(?=\w)/, '').trim();
  const flags = {};
  for (const f of extra.flagCols ?? []) flags[f.key] = stars.some(t => t.x + t.w > f.x0 - 4 && t.x < f.x1 + 4);
  const unit = r.toks.filter(t => !(extra.firstNum && t.text === '%' && t.x + t.w < extra.firstNum - 2)).map(t => t.text.toUpperCase()).find(t => /^(ORE|GG\.?|GIOR|GIORNI|GG|%|RATEI)$/.test(t)) ?? nums.find(c => c.num.unit)?.num.unit ?? null;
  const xs = [...text, ...nums];
  const x0 = Math.min(...xs.map(c => c.x0)), x1 = Math.max(...xs.map(c => c.x1)), y = Math.min(...xs.map(c => c.y));
  return { code, desc, section: extra.section ?? null, flags: extra.flagCols?.length ? flags : null,
    unit: unit === null ? null : /^(ORE|H)$/.test(unit) ? 'ore' : /^(GG\.?|G|GIOR|GIORNI)$/.test(unit) ? 'giorni' : unit === '%' ? '%' : null,
    nums: nums.filter(c => c !== firstInt).map(c => ({ ...c.num, x0: c.x0, x1: c.x1 })), ref: { page: pg.n, x: x0, y, w: x1 - x0, h: Math.max(...xs.map(c => c.h)) } };
}

/** Senza intestazione (prospetti semplici, NoiPA, colf): ogni riga "descrizione … importo". */
export function readLoose(pg) {
  const lines = [];
  let section = null;
  for (const r of pg.rows) {
    const labels = r.cells.filter(isLabel), nums = r.cells.filter(c => c.num);
    if (!labels.length) continue;
    const sec = SECTION.find(([re]) => re.test(labels[0].key));
    if (sec && !nums.length && labels.length <= 2) { section = sec[1]; continue; }
    if (!nums.some(c => c.num.dec === 2)) continue;
    const text = r.cells.filter(c => !c.num && c.x0 < nums.at(-1).x0);
    if (!text.length) continue;
    lines.push(rawLine(pg, r, text, nums, { section }));
  }
  return lines;
}

const STRATEGIES = {
  zone: (n, cols) => { let hit = null; for (const c of cols) if (n.x1 > c.x0 + 1) hit = c; return hit ?? cols[0]; },
  right: (n, cols) => cols.reduce((b, c) => (Math.abs(n.x1 - c.x1) < Math.abs(n.x1 - b.x1) ? c : b)),
  center: (n, cols) => { const m = c => (c.x0 + c.x1) / 2; return cols.reduce((b, c) => (Math.abs(m(n) - m(c)) < Math.abs(m(n) - m(b)) ? c : b)); },
};

/** Trasforma le righe grezze in voci con un modo di assegnare le colonne. */
export function toItems(tables, strategy, flip = null) {
  const items = [];
  for (const t of tables) {
    const cols = t.header.cols.filter(c => c.role !== 'other' || c.x0 > Math.max(...t.moneyCols.map(m => m.x1)));
    const cells = cols.filter(c => !['desc', 'code', 'unit'].includes(c.role));
    for (const l of t.lines) {
      const got = {};
      for (const n of l.nums) {
        const c = STRATEGIES[strategy](n, cells);
        (got[c.role] ??= []).push(n);
      }
      items.push(makeItem(l, got));
    }
  }
  const all = items.flat().filter(Boolean);
  // trattenute stampate col segno meno nella loro colonna: è il modo di scriverle, non un rimborso
  const T = all.filter(i => i.side === 'tratt' && i.own && i.amount), core = T.filter(i => /^(contributi\.|imposte\.irpef$)/.test(i.cat)), test = core.length ? core : T;
  // Senza un totale che lo confermi servono indizi forti: contributi negativi, o più righe tutte negative.
  const likely = test.length && test.every(i => i.amount < 0), sure = likely && (core.some(i => /^contributi/.test(i.cat)) || (T.length > 1 && T.every(i => i.amount < 0)));
  if (flip === true && !likely) return [];
  if (flip ?? sure) for (const i of T) i.amount = -i.amount || 0;
  for (const i of all) delete i.own;
  return all;
}

const money = a => a?.filter(n => n.dec === 2).at(-1) ?? null;
function makeItem(l, got) {
  let side = null, n = null;
  const comp = money(got.comp), tratt = money(got.tratt), both = money(got.both) ?? money(got.amount);
  if (comp?.v && tratt?.v) { // riga con due importi: una voce per colonna
    const { comp: a, tratt: b, ...other } = got;
    return [makeItem(l, { ...other, comp: a }), makeItem(l, { ...other, tratt: b })];
  }
  if (comp && tratt) { n = comp.v ? comp : tratt; side = n === comp ? 'comp' : 'tratt'; }
  else if (comp) { n = comp; side = 'comp'; } else if (tratt) { n = tratt; side = 'tratt'; }
  else if (both) { n = both; side = l.section ?? guessSide(l.desc, both.v); }
  const rest = l.nums.filter(x => x !== n);
  let qty = got.qty?.[0]?.v ?? null, base = got.base?.at(-1)?.v ?? null;
  if (got.rate?.length && qty === null) qty = got.rate[0].v;
  const pct = got.rate?.length || rest.some(x => x.pct) || l.unit === '%';
  if (!n) {
    if (!rest.length) return null;
    const info = money(got.fig) ?? rest.filter(x => x.dec === 2).at(-1) ?? null;
    return item(l, 'info', info?.v ?? 0, qty, base, pct);
  }
  // la quantità giusta è quella che moltiplicata per la tariffa dà l'importo
  if (side && !pct && l.unit !== '%' && rest.length > 1 && !(qty && base && Math.abs(qty * base - n.v) <= Math.max(0.03, Math.abs(n.v) * 5e-4))) {
    for (const a of rest) for (const b of rest) if (a !== b && a.x0 < b.x0 && a.v > 0 && a.v <= 744 && Math.abs(a.v * b.v - n.v) <= Math.max(0.03, Math.abs(n.v) * 5e-4)) { qty = a.v; base = b.v; }
  }
  let amount = n.v;
  if ((got.both || got.amount) && side === 'tratt') amount = Math.abs(amount);
  if (n.paren) side = 'info';
  const it = item(l, side, amount, qty, base, pct);
  if (tratt) it.own = true;
  return it;
}
function guessSide(desc, v) {
  if (v < 0) return 'tratt';
  const cat = classify(desc), s = CATEGORIES[cat]?.side;
  // rimborso d'imposta o di contributi: soldi in entrata. Il rimborso di un prestito invece è una trattenuta.
  if (/^(?:imposte|contributi|previdenza_complementare)\.|^trattenute\.sindacato/.test(cat) && s === 'tratt' && /^(?:RIMB\w*|CREDITO|RESTIT\w* (?:IRPEF|RIT\w*|TRATT\w*|CONTR\w*|IMPOST\w*|ADDIZ\w*|QUOT\w*|CONGUAGL\w*))\b|A CREDITO/.test(normalize(desc)) && !/DEBITO/.test(normalize(desc))) return 'comp';
  return s === 'tratt' ? 'tratt' : s === 'info' ? 'info' : 'comp';
}
function item(l, side, amount, qty, base, pct) {
  const cat = classify(l.desc, side === 'info' ? undefined : side) || (side === 'tratt' ? 'trattenute.varie' : 'competenze.varie');
  const rate = qty === null && /^(contributi|previdenza)/.test(cat) ? /(\d{1,2},\d{1,3})\s*%/.exec(l.desc) : null;
  if (rate) { qty = Number(rate[1].replace(',', '.')); pct = true; }
  return { id: '', code: l.code, desc: l.desc, qty, unit: pct ? '%' : l.unit, base, amount: round2(amount), side, cat, group: '', ref: l.ref, flags: l.flags, printed: side };
}

export function looseItems(lines) {
  return lines.map(l => {
    const d2 = l.nums.filter(n => n.dec === 2), n = d2.at(-1);
    if (!n) return null;
    const side = l.section === 'info' || /\bRESTANO\b|\bRESIDU[OI]\b/i.test(l.desc) ? 'info' : n.v < 0 && !l.section ? 'tratt' : (CATEGORIES[classify(l.desc, l.section ?? undefined)]?.side === 'info' ? 'info' : l.section ?? guessSide(l.desc, n.v));
    const rest = l.nums.filter(x => x !== n);
    return item(l, n.paren ? 'info' : side, side === 'tratt' && !l.section ? Math.abs(n.v) : n.v, rest[0]?.v ?? null, rest[1]?.v ?? null, rest.some(x => x.pct));
  }).filter(i => i && normalize(i.desc).replace(/[^A-Z]/g, '').length >= 3);
}
