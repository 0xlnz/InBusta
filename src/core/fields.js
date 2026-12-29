// Campi di testata e piede: totali, imponibili, TFR, ferie, anagrafica.
import { findLabels, valuesFor, textFor, refOf, keyOf, isLabel } from './layout.js';
import { near, round2 } from './numbers.js';

const val = (c, how = 'letto') => ({ v: c.num.v, how, ref: refOf(c) });
const TOT = {
  netto: /NETTO(?:DEL|DELLA|DA|A|IN)?(?:MESE|BUSTA|PAGARE|INBUSTA|APAGARE|DAPAGARE|ACCREDITATO|ACCREDITO|EROGATO|CORRISPOSTO|DACORRISPONDERE|MENSILE|BUSTAPAGA)(?:EURO?)?|IMPORTONETTO(?:APAGARE)?|TOTALENETTO|RETRIBUZIONENETTA|NETTO(?:EURO)?|NETTOPAGATO/,
  competenze: /TOT(?:ALE)?(?:COMPETENZE(?:LORDE)?|LORDO(?:MENSILE|MESE)?|SPETTANZE|ASSEGNI|LORDECOMPETENZE|COMP)|COMPETENZELORDE|RETRIBUZIONELORDA(?:MENSILE)?|LORDOMENSILE|TOTALERETRIBUZIONELORDA/,
  trattenute: /TOT(?:ALE)?(?:TRATTENUTE|RITENUTE|TRATT|TRATTENUTEERITENUTE)/,
  arrPrec: /ARR(?:TO|OT|OTOND|OTONDAMENT[OI])?(?:MESE)?(?:PREC|PRECED|PRECEDENTE|MESEPREC|MESEPRECEDENTE)/,
  arrAtt: /ARR(?:TO|OT|OTOND|OTONDAMENT[OI])?(?:ATTUALE|ATT|CORRENTE|MESEATTUALE|MESE|DELMESE)?|ARROTONDAMENT[OI](?:NETTO)?/,
};
const NOT_TAIL = { trattenute: /^(?:IRPEF|SOC|FISC|PREV|TS|CORPO|INPS|CONTR)/, competenze: /^(?:FISSE|ACCESS|PREC)/, netto: /^(?:ARRET|IMPON|PREC)/, arrAtt: /^(?:IMPON|PREC)/ };
const NOT_HEAD = { arrAtt: /IMPON/, netto: /(?:IMPON|IMPONIBILE|TFR|IMPOSTA)$/ };

function candidates(pages, field, opts) {
  const out = [];
  for (const pg of pages) {
    for (const L of findLabels(pg, TOT[field])) {
      if (NOT_TAIL[field]?.test(L.tail) || NOT_HEAD[field]?.test(L.head)) continue;
      if (/PROGR|ANNO/.test(L.head + L.tail)) continue;
      const prog = inProgress(pg, L);
      for (const c of valuesFor(pg, L, { maxDec: 2, ...opts })) {
        if (!out.some(o => o.cell === c.cell)) out.push({ ...c, L, pg, prog, full: L.key === L.cell.key });
      }
    }
  }
  return out;
}

/** Sceglie i totali per cui competenze − trattenute ± arrotondamenti = netto, al centesimo. */
export function readTotals(pages, extraDeductions = [], sums = []) {
  const N = candidates(pages, 'netto'), C = candidates(pages, 'competenze'), T = candidates(pages, 'trattenute');
  const P = candidates(pages, 'arrPrec').filter(c => Math.abs(c.cell.num.v) < 51), A = candidates(pages, 'arrAtt').filter(c => Math.abs(c.cell.num.v) < 51);
  // riga "TOTALI" con due importi (ADP, TeamSystem)
  for (const pg of pages) {
    for (const L of findLabels(pg, /TOTALI(?:EURO|DELMESE)?/)) {
      const nums = pg.cells.filter(c => c.num?.dec === 2 && c.x0 > L.x1 && Math.abs(c.base - L.base) < 0.6 * L.fs).sort((a, b) => a.x0 - b.x0);
      for (const c of nums) { const e = { cell: c, how: 'right', d: 0, L, pg, full: true }; C.push(e); T.push(e); }
    }
  }
  let best = null;
  const v = c => c.cell.num.v;
  const arrs = [[null, null, 0, 0]];
  for (const a of A) { arrs.push([a, null, v(a), 1]); arrs.push([a, null, -v(a), 2]); }
  for (const p of P) { arrs.push([null, p, v(p), 2]); arrs.push([null, p, -v(p), 2]); }
  for (const a of A) for (const p of P) if (a.cell !== p.cell) for (const [sa, sp, k] of [[1, 1, 1], [1, -1, 1], [-1, 1, 3], [-1, -1, 3]]) arrs.push([a, p, sa * v(a) + sp * v(p), k]);
  const extras = [[0, null], ...extraDeductions.map(e => [e.v, e])];
  for (const n of N) for (const c of C) for (const t of T) {
    if (n.cell === c.cell || c.cell === t.cell || (n.cell === t.cell)) continue;
    if (v(c) === 0 && v(n) === 0) continue;
    for (const [xv, x] of extras) for (const [a, p, d, cost] of arrs) {
      // un totale trattenute negativo può essere una convenzione di stampa oppure un vero rimborso
      const ded = near(v(c) - Math.abs(v(t)) - xv + d, v(n)) ? Math.abs(v(t)) : v(t) < 0 && near(v(c) - v(t) - xv + d, v(n)) ? v(t) : null;
      if (ded === null) continue;
      const rows = Math.max(0, ...sums.map(s => (near(s.comp, v(c), 0.02) ? 4 : 0) + (near(Math.abs(s.tratt), Math.abs(ded), 0.02) ? 4 : 0)));
      const score = 100 - cost - (n.full ? 0 : 2) - (c.full ? 0 : 1) - (t.full ? 0 : 1) - (x ? 5 : 0) + (v(t) !== 0 ? 1 : 0) + n.pg.n * 0.01 + rows - (n.prog || c.prog || t.prog ? 12 : 0) + (d === 0 && (A.some(q => v(q)) || P.some(q => v(q))) ? -0.5 : 0);
      if (!best || score > best.score) best = { n, c, t, a, p, d: round2(d), x, score, ded };
    }
  }
  const out = { closes: !!best, extra: best?.x ?? null, arr: best?.d ?? 0 };
  const put = (k, c) => { if (c) out[k] = val(c.cell); };
  if (best) {
    if (!best.a && !best.p) { best.a = A.find(c => Math.abs(v(c)) < 1); best.p = P.find(c => Math.abs(v(c)) < 1 && c.cell !== best.a?.cell); }
    put('netto', best.n); put('competenze', best.c); put('trattenute', best.t); put('arrAtt', best.a); put('arrPrec', best.p);
    for (const k of ['netto', 'competenze', 'trattenute']) out[k].ok = true;
    out.trattenute.v = best.ded;
    out.postNetto = finalNet(best, N);
    return out;
  }
  const order = (a, b) => (!!a.prog - !!b.prog) || (b.full - a.full) || (b.pg.n - a.pg.n) || (a.how === b.how ? a.d - b.d : 0);
  const pick = l => [...l].sort(order)[0];
  const nn = pick(N), cc = pick(C.filter(c => c.cell !== nn?.cell)), tt = pick(T.filter(c => c.cell !== nn?.cell && c.cell !== cc?.cell));
  put('netto', nn); put('competenze', cc); put('trattenute', tt);
  put('arrAtt', A.find(c => Math.abs(v(c)) < 1)); put('arrPrec', P.find(c => Math.abs(v(c)) < 1));
  if (out.trattenute) out.trattenute.v = Math.abs(out.trattenute.v);
  return out;
}

/** Dopo il netto che torna con i totali può esserci un altro netto, quello davvero pagato (acconti, cessione, rimborsi). */
function finalNet(best, N) {
  const v = c => c.cell.num.v, me = best.n, key = l => `${l.page}/${l.base}/${l.x0}`;
  const same = new Set(N.filter(c => near(v(c), v(me))).map(c => key(c.L)));
  const later = N.filter(c => !c.prog && /PAGARE|BUSTA|CORRISPO|ACCREDIT|EROGATO|PAGATO/.test(c.L.key) && !same.has(key(c.L))
    && ![best.c.cell, best.t.cell, best.a?.cell, best.p?.cell].includes(c.cell) && v(c) >= 0
    && (c.pg.n > me.pg.n || (c.pg === me.pg && (c.cell.base > me.cell.base + 2 || (Math.abs(c.cell.base - me.cell.base) <= 2 && c.cell.x0 > me.cell.x0)))));
  const f = later.at(-1);
  if (!f) return null;
  // cosa c'è stampato fra i due netti, con la sua etichetta
  const parts = [];
  const between = (pg, c) => (pg !== me.pg || c.base >= me.L.base - 2) && (pg !== f.pg || c.base <= f.cell.base + 2) && pg.n >= me.pg.n && pg.n <= f.pg.n;
  for (const pg of new Set([me.pg, f.pg])) for (const c of pg.cells) {
    if (c.num?.dec !== 2 || !c.num.v || pg.year?.has(c) || !between(pg, c) || [me.cell, f.cell, best.c.cell, best.t.cell].includes(c)) continue;
    const lab = pg.cells.filter(l => isLabel(l) && ((Math.abs(l.base - c.base) < 0.55 * c.fs && l.x1 <= c.x0 + 1) || (l.base < c.base && c.base - l.base < 2.4 * c.fs && l.x0 < c.x1 && l.x1 > c.x0 - 20)))
      .sort((a, b) => (Math.abs(a.base - c.base) - Math.abs(b.base - c.base)) || b.x1 - a.x1)[0];
    if (lab && !/^(?:TOT|NETTO|IMPON|PROGR)/.test(lab.key)) parts.push({ v: c.num.v, label: lab.text.replace(/\s*:\s*$/, ''), ref: refOf(c) });
  }
  return { v: v(f), ref: refOf(f.cell), label: f.L.cell.text, parts: parts.slice(0, 10) };
}

const PROGR = /PROG(?!ETT|RAMM)|ANNUAL|ANNUI|ANNUO|ANNO(?!TAZ)|DAINIZIO|\bAP\b|\bAC\b/;
/** Il valore sta in una zona "progressivi"? Guarda la riga dell'etichetta e quella sopra. */
const TITLE = /PROGRESSIV|^(?:DATI|VALORI|TOTALI|IMPORTI|IMPONIBILI|RIEPILOGO)*PROGR(?!AMM)|DAINIZIOANNO|^ANNOINCORSO$|^VALORIANNU|^DATIANNU/;
/** Un campo con un valore suo (GIORNI PROGRESSIVI 90) non è un titolo; un anno o una data accanto non contano. */
const ownValue = (pg, c) => { const n = pg.cells.filter(o => o.x0 >= c.x1 - 1 && Math.abs(o.base - c.base) < 0.6 * c.fs).sort((a, b) => a.x0 - b.x0)[0]; return !!n && !isLabel(n) && /\d/.test(n.text) && !/\/|^(?:19|20)\d\d$/.test(n.text); };
const isTitle = (pg, c) => isLabel(c) && TITLE.test(c.key) && !/IMP(?!ONIBILI|ORTI)|IRPEF|TFR|INPS|DETR|PROGRESSIVO\d|^N(?:UMERO|R)?PROGRESSIV/.test(c.key) && !ownValue(pg, c);
const OTHER = /(?:MESE|MENSIL[EI]|CORRENTE)$|^(?:TFR|DATI|SITUAZIONE|RIEPILOGO|TRATTAMENTOFINE)/;
function inProgress(pg, L, deep = false) {
  if (PROGR.test(L.head + '|' + L.tail) || /^PR(?=IMP|IRPEF|DETR)/.test(L.cell.key)) return true;
  const same = (a, b) => Math.abs(a.base - b.base) < 0.6 * L.fs;
  // riga che comincia con PROGRESSIVI: vale fino in fondo, o fino al prossimo titolo
  if (pg.cells.some(c => isTitle(pg, c) && same(c, L) && c.x0 < L.x0 && !pg.cells.some(o => isLabel(o) && same(o, L) && o.x0 > c.x0 && o.x0 < L.x0 && /MESE$|MENSIL/.test(o.key)))) return true;
  // titolo sopra: si risale il riquadro riga per riga, finché le etichette restano incolonnate
  const x = L.cell.x0;
  let base = L.base;
  for (let n = 0; n < (deep ? 14 : 1); n++) {
    const above = pg.cells.filter(c => c.base < base - 0.6 * L.fs && base - c.base < 2.4 * L.fs && isLabel(c));
    const stop = above.find(c => Math.abs(c.x0 - x) < 4 && OTHER.test(c.key) && !isTitle(pg, c) && !ownValue(pg, c));
    if (above.some(c => isTitle(pg, c) && !(stop?.base > c.base) && c.x0 <= x + 2 && !above.some(o => o !== c && same(o, c) && o.x0 > c.x0 && o.x0 <= x + 2))) return true;
    const up = above.filter(c => Math.abs(c.x0 - x) < 4).sort((p, q) => q.base - p.base)[0];
    if (!up || stop) break;
    base = up.base;
  }
  return false;
}
function pickAll(pages, re, o = {}) {
  const out = [], seen = [];
  for (const pg of pages) for (const L of findLabels(pg, re)) {
    if (o.notTail?.test(L.tail) || o.notHead?.test(L.head)) continue;
    let vs = valuesFor(pg, L, o);
    // Riquadro a colonne: se tra l'etichetta e il numero c'è già una riga di valori, la cella è vuota e il numero è di un'altra riga.
    if (o.firstRow && vs[0]?.how === 'below' && pg.cells.some(c => c.num && c.base > L.base + 0.45 * L.fs && c.base < vs[0].cell.base - 0.5 * L.fs && c.x1 > L.x0 - 220 && c.x0 < L.x1 + 220)) vs = [];
    const row = { cell: vs[0]?.cell, L, pg, prog: inProgress(pg, L, true), tot: /^TOT(?:ALE)?$/.test(L.head) && /^IMP/.test(L.key) };
    // stesse etichette ripetute più in basso nella pagina: la prima è il mese, la seconda l'anno
    if (!row.prog && seen.some(o => o.pg === pg && o.L.key === L.key && L.base - o.L.base > 2 * L.fs)) row.prog = true;
    seen.push(row);
    if (row.cell) out.push(row);
  }
  // "TOT. IMPONIBILE" accanto a "IMPONIBILE" è il progressivo; da solo è quello del mese
  if (out.some(r => !r.tot && !r.prog)) for (const r of out) if (r.tot) r.prog = true;
  return out;
}

export function readBases(pages, items, comp) {
  const info = re => items.filter(i => i.side === 'info' && re.test(i.cat)).map(i => ({ v: i.amount || i.base, how: 'letto', ref: i.ref })).filter(x => x.v);
  const get = (re, o) => pickAll(pages, re, o).filter(c => !c.prog && !(c.tot && comp > 0 && c.cell.num.v > 1.3 * comp)).map(c => val(c.cell));
  const out = {};
  const set = (k, x) => { if (x) out[k] = x; };
  set('inps', get(/(?:IMP|IMPON|IMPONIBILE|IMPLE)(?:INPS|PREVIDENZIALE|CONTRIBUTIVO|CONTRSOC|FPLD|PREV|IVS|CONTRIBUTIVOINPS|CONTRIBUTIINPS)(?:MESE)?/)[0] ?? info(/^tecnico\.imponibile_previdenziale$/)[0]);
  const fisc = [...info(/^imposte\.imponibile$/), ...get(/(?:IMP|IMPON|IMPONIBILE|IMPLE)(?:IRPEF|FISCALE|FISC)(?:MESE)?|REDDITOFISC(?:ALE)?(?:MESE)?|IRPEFREDDITO/, { notTail: /^(?:TS|TFR|SOST|SEP|AP)/ })];
  const lorda = [...info(/^imposte\.irpef_lorda$/), ...get(/(?:IRPEF|IMPOSTA|RIT|RITENUTA)LORDA(?:MESE)?/)];
  const netta = [...get(/(?:IRPEF|IMPOSTA|RIT|RITENUTA)NETTA(?:MESE)?|TOTTRATIRPEF|TOTTRATTIRPEF|IRPEFERARIO|TOTALETRATTENUTEIRPEF/), ...items.filter(i => i.cat === 'imposte.irpef' && i.side === 'tratt' && !i.synthetic).map(i => ({ v: i.amount, how: 'letto', ref: i.ref }))];
  const detrTot = get(/(?:TOT|TOTALE)(?:DETR|DETRAZIONI|DETRAZ|DETRAZSPET)|DETRAZIONITOTALI/);
  const detrOne = [...get(/DETR(?:AZIONI|AZIONE|AZ)?(?:PER)?(?:LAV|LAVORO)(?:DIP|DIPENDENTE)?|ALTREDETRAZIONI|DETRAZIONI(?:FISCALI)?|ULTERIOREDETR\w*|DETR(?:CONIUGE|FIGLI|ALTRIFAM)/), ...info(/^imposte\.detrazioni$/)];
  // combinazione coerente: netta = lorda − detrazioni
  const subsets = [...detrTot.map(d => [d])];
  const few = detrOne.slice(0, 6);
  for (let m = 1; m < 1 << few.length; m++) subsets.push(few.filter((_, i) => m >> i & 1));
  const paid = re => items.filter(i => re.test(i.cat) && i.side === 'tratt').reduce((s, i) => s + i.amount, 0);
  const rowNet = Math.max(paid(/^imposte\.irpef$/), paid(/^imposte\.(irpef|conguaglio)$/));
  const sane = n => !(rowNet > 0 && n.v > 2 * rowNet + 100); // un'IRPEF molto più alta di quella trattenuta è un progressivo
  const all = [...netta].sort((a, b) => Math.abs(a.v - rowNet) - Math.abs(b.v - rowNet));
  netta.splice(0, netta.length, ...all.filter(sane));
  if (!netta.length && all.length) lorda.length = 0;
  outer: for (const n of netta) for (const l of lorda) for (const s of subsets) {
    const d = s.reduce((a, b) => a + b.v, 0);
    if (near(Math.max(0, l.v - d), n.v, 0.02) && n.v < l.v) {
      out.irpefLorda = { ...l, ok: true }; out.irpefNetta = { ...n, ok: true };
      out.detrazioni = s.length === 1 ? { ...s[0], ok: true } : { v: round2(d), how: 'calcolato', ref: s[0].ref, formula: s.map(x => x.v.toFixed(2).replace('.', ',')).join(' + '), ok: true };
      break outer;
    }
  }
  if (!out.irpefLorda) {
    set('irpefLorda', lorda[0]); set('irpefNetta', netta.find(n => !lorda[0] || n.v <= lorda[0].v));
    if (detrTot[0] ?? (few.length === 1 && few[0])) out.detrazioni = detrTot[0] ?? few[0];
  }
  // la riga del contributo IVS porta con sé il suo imponibile
  if (!out.inps) {
    const ivs = items.find(i => /^contributi\.(ivs|pubblico|domestico)$/.test(i.cat) && i.side === 'tratt' && i.base > 100 && i.amount > 0 && i.amount / i.base > 0.02 && i.amount / i.base < 0.13);
    if (ivs) out.inps = { v: ivs.base, how: 'letto', ref: ivs.ref };
  }
  const L = out.irpefLorda?.v;
  set('fiscale', (L ? fisc.find(f => L / f.v > 0.2 && L / f.v < 0.44) : null) ?? fisc[0]);
  // imponibili ben oltre le competenze del mese: sono progressivi senza scritta, meglio non mostrarli
  if (comp > 0 && !out.irpefLorda?.ok && out.irpefLorda?.v > 0.6 * comp) { delete out.irpefLorda; delete out.detrazioni; }
  if (comp > 0) for (const k of ['inps', 'fiscale']) if (out[k]?.v > 1.5 * comp + 1000) delete out[k];
  return out;
}

export function readTfr(pages, items, bases, comp) {
  const out = {};
  const get = (re, o) => pickAll(pages, re, { minDec: 2, maxDec: 2, ...o }).map(c => ({ ...val(c.cell), prog: c.prog }));
  const clean = ({ prog, ...x }) => x;
  const info = re => items.filter(i => i.side === 'info' && re.test(i.cat) && i.amount).map(i => ({ v: i.amount, how: 'letto', ref: i.ref }));
  const utile = [...get(/(?:RETRIBUZIONE|RETRIB|RETR|IMP|IMPONIBILE)(?:UTILE)?(?:AIFINI|PER|IL|DEL)?(?:TFR|UTILETFR|UTILEAIFINITFR)|TFRIMPONIBILE|IMPUTILETFR|RETRIBUZIONEUTILE/), ...info(/^tfr\.retribuzione_utile$/)];
  const quota = [...get(/QUOTA(?:DEL|DI)?(?:MESE)?TFR(?:MESE|DELMESE)?|TFR(?:DEL|MATURATO|MATURATONEL|ACC|NEL)?MESE|ACCTFRMESE|QUOTATFRMATURATA|ACCANTONAMENTOTFR(?:MESE)?|RATEOTFR|ACCANTONAMENTO(?:DEL)?MESE/, { notTail: /^(?:FONDO|AFONDO)/ }), ...info(/^tfr\.quota$/)];
  // nei mesi di maternità, cassa integrazione o assenza il TFR matura sulla paga piena e supera le competenze
  const thin = comp < 800 || items.some(i => /maternita|malattia|infortunio|assenza|ammortizzatori/.test(i.cat));
  const month = l => l.filter(x => !x.prog), cap = (l, max) => month(l).filter(x => !(comp > 0 && x.v > max));
  let U = cap(utile, 1.5 * comp + 1000), Q = cap(quota, 0.12 * comp + 60);
  let found = false;
  if (thin && (!U.length || !Q.length)) for (const u of month(utile)) for (const q of month(quota)) if (!found && u.v < 6000 && q.v / u.v > 0.066 && q.v / u.v < 0.0755) { U = [u]; Q = [q]; found = true; }
  utile.splice(0, utile.length, ...U); quota.splice(0, quota.length, ...Q);
  if (utile[0]) out.utile = clean(utile[0]);
  const rate = q => utile.find(u => { const r = q.v / u.v; return r > 0.066 && r < 0.0755; });
  const q = quota.find(rate);
  if (q) { out.quota = { ...clean(q), ok: true }; out.utile = { ...clean(rate(q)), ok: true }; } else if (quota[0] && !(utile[0] && quota[0].v > utile[0].v * 0.2)) out.quota = clean(quota[0]);
  else if (utile[0]?.v > 0) {
    const inps = bases.inps?.v;
    out.quota = { v: round2(utile[0].v / 13.5 - (inps ? inps * 0.005 : 0)), how: 'calcolato', ref: utile[0].ref, formula: inps ? 'retribuzione utile ÷ 13,5 − 0,50% dell’imponibile INPS' : 'retribuzione utile ÷ 13,5' };
  }
  const set = (k, a) => { const x = a.find(y => y.v > 0); if (x) out[k] = clean(x); };
  set('fondo', get(/(?:TFR)?(?:F|FDO|FONDO)(?:TFR)?(?:AL)?3112(?:AP|\d{2,4})?|TFR(?:AL)?3112(?:AP|\d{2,4})?|TFRANNIPREC(?:EDENTI)?|FONDOTFR(?:AL3112\w*)?|FDOTFR/, { year: true }));
  set('quotaAnno', get(/QUOTAANNO|TFRANNO|TFRANNUO|QUOTATFRANNO|TFRANNOINCORSO|PROGRTFR/, { year: true }));
  set('rivalutazione', get(/RIVALUTAZ(?:IONE)?(?:TFR)?/, { firstRow: true }).filter(x => x.v !== out.utile?.v));
  set('aFondo', [...get(/TFRA(?:FONDI|FONDO)(?:PENSIONE)?|TFRVERSATOAFONDO|QUOTATFRAFONDO/, { firstRow: true }).filter(x => !x.prog), ...info(/^tfr\.a_fondo$/)]);
  return out;
}

const LEAVE_COL = [
  ['prev', /RES(?:IDU[OI])?(?:AP|(?:ANN[OI]|MESE)?PREC(?:EDENT[EI])?)|INIZIALE|RESIDUIANNIPREC|AP|ANNOPREC(?:EDENTE)?|ANNIPREC|ARRETRATIAP|(?:FERIE|PERM|PERMESSI|ROL|FEST|EXFEST)AP|RESIDUOPREC|SALDOPREC/],
  ['accrued', /MATURAT[OIEA]|MAT|MATUR|SPETTANT[EI]|SPETTANZA|MATURATIAC|ACCUMULATO/],
  ['used', /GODUT[OIEA]|GOD|GODPAG|FRUIT[OI]|USUFRUITO|GODUTIAC/],
  ['balance', /SALDO|SALDOSP|SALDOMAT|SALDOMATURATO|RESIDU[OI](?:TOTALI|TOTALE|ATTUALE|AC)?|RES|RIMANENTI|RIMANENZA|DISPONIBILI/],
];
const KINDS = [['exfest', /EXFEST|EXFS|EXF|FESTIVITASOPPRESSE|FESTSOPPR/, 'Ex festività'], ['rol', /ROL|RIDUZORARIO|RIDUZIONEDIORARIO|RIDUZIONEORARIO|RIDORARIO|^PAR(?:ORE|GG|$)/, 'ROL'], ['ferie', /FERIE|FER(?![A-Z])/, 'Ferie'], ['bancaore', /BANCAORE|BORE|FLESS/, 'Banca ore'], ['permessi', /PERM/, 'Permessi']];
const kindOf = k => KINDS.find(([, re]) => re.test(k));

export function readLeave(pages) {
  const out = [];
  const add = (kind, label, unit, vals) => {
    if (!Object.values(vals).some(v => v?.v)) return;
    if (out.some(o => o.kind === kind)) return;
    const n = k => vals[k]?.v ?? 0, closes = near(n('prev') + n('accrued') - n('used'), n('balance'), 0.02);
    if (vals.balance && closes) vals.balance.ok = true;
    if (!vals.balance && (vals.prev || vals.accrued)) vals.balance = { v: round2(n('prev') + n('accrued') - n('used')), how: 'calcolato', formula: 'residuo + maturato − goduto', ref: (vals.accrued ?? vals.prev).ref };
    out.push({ kind, label, unit, ...vals });
  };
  for (const pg of pages) {
    for (const [ri, row] of pg.rows.entries()) {
      const heads = [];
      for (const [role, re] of LEAVE_COL) for (const L of findLabels({ cells: row.cells, stacked: [] }, re)) if (!heads.some(h => h.x0 < L.x1 && h.x1 > L.x0)) heads.push({ role, ...L });
      heads.sort((a, b) => a.x0 - b.x0);
      // due colonne di residuo: quella prima del maturato è il riporto
      heads.forEach((h, i) => { const rest = heads.slice(i + 1).map(x => x.role); if (h.role === 'balance' && !['used', 'accrued'].includes(heads[i - 1]?.role) && rest[0] === 'accrued' && rest[1] === 'used' && rest[2] === 'balance') h.role = 'prev'; });
      // ADP stampa anche spettanza annua e relativo saldo: contano maturato e saldo del maturato
      const hasK = re => heads.some(h => re.test(h.key));
      if (hasK(/MATUR|^MAT/) && hasK(/SPETT/)) for (const h of heads) { if (/SPETT/.test(h.key)) h.role = 'x'; if (/SALDOSP/.test(h.key)) h.role = 'x2'; }
      const inline = row.cells.some(c => c.num) && kindOf(row.cells[0]?.key ?? '');
      if (heads.length < 2 || !heads.some(h => h.role === 'used' || h.role === 'accrued')) continue;
      if (inline && heads.length >= 2) { // FERIE : Res.AP 14,000 Matur. 2,500 …
        const vals = {};
        for (const [i, h] of heads.entries()) { const c = row.cells.find(c => c.num && c.x0 >= h.x1 - 1 && c.x0 < (heads[i + 1]?.x0 ?? 1e9)); if (c) vals[h.role] = val(c); }
        add(inline[0], inline[2], null, vals);
        continue;
      }
      // gruppi affiancati: una nuova serie comincia quando un ruolo si ripete
      const groups = [];
      for (const h of heads) { const g = groups.at(-1); if (!g || g.some(x => x.role === h.role)) groups.push([h]); else g.push(h); }
      const below = [];
      for (let j = ri + 1; j < pg.rows.length && pg.rows[j].base - row.base < 75; j++) below.push(pg.rows[j]);
      for (const [gi, g] of groups.entries()) {
        const x0 = g[0].x0, xNext = groups[gi + 1]?.[0].x0 ?? g.at(-1).x1 + 60;
        const assign = r => {
          const vals = {};
          let unit = null;
          for (const c of r.cells) {
            if (!c.num) { if (/^(ORE|H)$/.test(c.key)) unit = 'ore'; else if (/^(GG|GIORNI)$/.test(c.key)) unit = 'giorni'; continue; }
            if (c.x1 <= x0 + 1 || c.x1 > xNext + 2) continue;
            let hit = null;
            for (const h of g) if (c.x1 > h.x0 + 1) hit = h;
            if (hit && LEAVE_COL.some(([r]) => r === hit.role) && c.x0 - hit.x1 < 75) vals[hit.role] ??= val(c);
          }
          return { vals, unit };
        };
        // righe con il nome a sinistra (Ferie, Permessi, ROL)
        let named = 0;
        for (const r of below) {
          const lab = r.cells.find(c => isLabel(c) && kindOf(c.key) && c.x0 < x0 + 5);
          if (!lab) { if (named && r.cells.some(c => isLabel(c) && c.key.length > 6 && c.x0 < x0)) break; continue; }
          const k = kindOf(lab.key), { vals, unit } = assign(r);
          if (Object.keys(vals).length) { named++; add(k[0], k[2], unit ?? (/ORE/.test(lab.key) ? 'ore' : /GG|GIORNI/.test(lab.key) ? 'giorni' : null), vals); }
        }
        if (named) continue;
        // titolo sopra (FERIE (ORE)) o dentro la prima intestazione (FERIE A.P.)
        let title = (kindOf(g[0].cell.key) && g[0].cell) || row.cells.findLast?.(c => isLabel(c) && kindOf(c.key) && c.x1 <= x0 + 1 && (gi === 0 || c.x0 > groups[gi - 1].at(-1).x0));
        for (let j = ri - 1; !title && j >= 0 && row.base - pg.rows[j].base < 26; j--) {
          title = pg.rows[j].cells.filter(c => isLabel(c) && kindOf(c.key) && c.x1 > x0 - 10 && c.x0 < xNext - 2).sort((a, b) => Math.abs(a.x0 - x0) - Math.abs(b.x0 - x0))[0];
        }
        if (!title) continue;
        const k = kindOf(title.key), r = below.find(r => r.cells.some(c => c.num && c.x1 > x0 + 1 && c.x1 <= xNext + 2));
        if (!r || r.base - row.base > 30) continue;
        const { vals, unit } = assign(r);
        add(k[0], k[2], /ORE/.test(title.key) ? 'ore' : /GIORNI|GG/.test(title.key) ? 'giorni' : unit, vals);
      }
    }
  }
  return out;
}

const PAY = [['Paga base', /PAGABASE|MINIMO(?:CONTRATTUALE|TABELLARE)?|STIPENDIOBASE|PAGABASEMENSILE|MINIMOCONGLOBATO|STIPENDIOTABELLARE/], ['Contingenza', /CONTINGENZA|CONTING|INDCONTINGENZA/], ['EDR', /EDR|ELEMDISTRETR/], ["Scatti d'anzianità", /SCATTI(?:ANZ|ANZIANITA|DIANZIANITA)?|AUMPERANZ|AUMPERIODICI/], ['Superminimo', /SUPERMIN(?:IMO|INDIV)?|SUPERMINIMOINDIVIDUALE|SUPASS|SUPNASS/], ['Terzo elemento', /TERZOELEM(?:ENTO)?|3ELEM(?:ENTO)?/], ['Indennità di funzione', /INDFUNZ(?:IONE)?/], ['Totale retribuzione', /TOTALERETRIBUZIONE|RETRIBUZIONEMENSILE|RETRDIFATTO|RETRFATTO|TOTALEELEMENTIRETRIBUTIVI/], ['Paga oraria', /RETRORARIA|PAGAORARIA|RETRIBUZIONEORARIA|ORARIA/], ['Paga giornaliera', /RETRGIORN(?:ALIERA)?|RETRIBUZIONEGIORNALIERA|GIORNALIERA/]];
export function readPay(pages, tables) {
  const out = [];
  for (const pg of pages) {
    const top = tables.find(t => t.page === pg.n)?.start ?? pg.height * 0.45;
    for (const [label, re] of PAY) {
      if (out.some(o => o.label === label)) continue;
      for (const L of findLabels(pg, re)) {
        if (L.base > top) continue;
        const v = valuesFor(pg, L, { minDec: 2, maxDec: 5 })[0];
        if (v?.cell.num.v) { out.push({ label, v: v.cell.num.v, ref: refOf(v.cell) }); break; }
      }
    }
  }
  return out;
}

// ---- periodo --------------------------------------------------------------------------------
const MONTHS = ['GENNAIO', 'FEBBRAIO', 'MARZO', 'APRILE', 'MAGGIO', 'GIUGNO', 'LUGLIO', 'AGOSTO', 'SETTEMBRE', 'OTTOBRE', 'NOVEMBRE', 'DICEMBRE'];
export const MONTH_NAMES = MONTHS.map(m => m[0] + m.slice(1).toLowerCase());
const MRE = 'GENNAIO|FEBBRAIO|MARZO|APRILE|MAGGIO|GIUGNO|LUGLIO|AGOSTO|SETTEMBRE|OTTOBRE|NOVEMBRE|DICEMBRE|GEN|FEB|MAR|APR|MAG|GIU|LUG|AGO|SET|SETT|OTT|NOV|DIC';
export function readPeriod(pages) {
  const found = [];
  for (const pg of pages) {
    const labels = findLabels(pg, /(?:MESE|PERIODO)(?:DI|E|DELLA)?(?:RETRIBUZIONE|RETRIBUITO|PAGA|COMPETENZA|ANNO|RIFERIMENTO|EANNO)?|RATA(?:DIRIFERIMENTO)?|CEDOLINO(?:DI|DEL|DELMESE)?|BUSTAPAGA|MESEDICOMPETENZA|COMPETENZA|PERIODODIPAGA/);
    // "dal 01/03/2026 al 31/03/2026"
    for (const row of pg.rows) {
      const line = row.cells.map(c => c.text).join(' ').toUpperCase();
      const D = '(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4}|\\d{2})';
      for (const m of line.matchAll(new RegExp(`(?<!\\d)${D}\\s*(?:-|–|AL?|/)\\s*${D}(?!\\d)`, 'g'))) {
        const [d1, m1, y1, d2, m2, y2] = m.slice(1).map(Number), y = y2 < 100 ? 2000 + y2 : y2;
        if (m2 < 1 || m2 > 12 || y1 !== y2 || (m1 !== m2 && m2 - m1 !== 1) || (m1 === m2 && (d1 > 5 || d2 < 25)) || y < 1990 || y > 2099) continue;
        const c = row.cells.find(c => c.text.includes(m[3])) ?? row.cells[0], bad = /MALATT|FERIE|INFORT|CONGEDO|CONTRATT|TERMINE|ASSUN|PRESENZ|VARIABIL|COMPORTO|ASSENZ|MATERN|\bCIG|FIGURATIV|PROVA/.test(line + pg.cells.filter(o => isLabel(o) && o.base < row.base && row.base - o.base < 1.8 * row.fs && o.x1 > c.x0 - 20 && o.x0 < c.x1).map(o => o.text.toUpperCase()).join(' '));
        const lab = labels.some(L => Math.abs(L.base - row.base) < 0.6 * row.fs || (L.base < row.base && row.base - L.base < 24));
        found.push({ month: m2, year: y, kind: 'mensile', ref: refOf(c), page: pg.n, // sotto un mese dichiarato in testata, sopra un mese citato in una voce
          score: (lab && row.base < pg.height * 0.3 ? 8.5 : lab ? 5 : 4.6) - (bad ? 8 : 0) - (pg.n - pages[0].n) * 0.5 });
      }
    }
    for (const row of pg.rows) for (const c of row.cells) {
      const txt = c.text.toUpperCase();
      const near = pg.cells.filter(o => isLabel(o) && ((Math.abs(o.base - c.base) < 0.6 * c.fs && o.x1 <= c.x0 + 1 && c.x0 - o.x1 < 70) || (o.base < c.base && c.base - o.base < Math.max(24, 2.6 * c.fs) && o.x0 < c.x1 && o.x1 > c.x0 - 20)));
      const ctx = near.map(o => o.key).join('|');
      const bad = (/PRESENZ|VARIABIL|STRAORD/.test(ctx + c.key) && !/PAGA|RETRIBUZ|CEDOLIN|BUSTA|LIBROUNICO/.test(c.key)) || /PAGAMENT|PAGATO|BONIFIC|ACCREDIT|EMISSION|ASSUN|NASC|SCATT|SCAD|CESSAZ|VALUTA|STAMPA|ARRETR|CONGUAG|ANZIAN|FINERAPP|CONV/.test(ctx + '|' + c.key.replace(/^PERIODO|^MESE/, ''));
      const lab = labels.some(L => L.cell === c || near.includes(L.cell)), voce = c.base > pg.height * 0.2 && row.cells.some(o => o.num?.dec === 2 && o.x0 > c.x1);
      const push = (month, year, m, extra = 0) => {
        if (year !== null && (year < 1990 || year > 2099)) return;
        const ord = n => new RegExp(`(?<!\\d)${n}[\\s.]?(?:[\\^°ª]|(?:A|MA|ESIMA|M|MENS\\w*)(?![A-Z]))`).test(txt) || new RegExp(`(?<!\\d)${n}(?:(?:MA|ESIMA)(?![A-Z])|(?:A|MA|ESIMA)?MENS)|(?:^|\\|)(?:CEDOLINO|BUSTA(?:PAGA)?)?${n}A(?![A-Z0-9])`).test(ctx.replace(/\d{4}/g, ''));
        const words = txt + ctx;
        const kind = ord(13) || /XIII|TREDICES/.test(words) ? 'tredicesima' : ord(14) || /XIV|QUATTORDIC/.test(words) ? 'quattordicesima' : /\bAGG\b|AGGIUNT/.test(txt) ? 'aggiuntivo' : 'mensile';
        found.push({ month, year, kind, ref: refOf(c), page: pg.n, score: (lab ? 6 : 0) + (bad ? -8 : voce ? -4 : 0) + (c.base < pg.height * 0.3 ? 2 : 0) + (m.trim() === txt.trim() ? 2 : 0) + (c.fs > 9 ? 1 : 0) - (pg.n - pages[0].n) * 0.5 + extra });
      };
      for (const m of txt.matchAll(new RegExp(`(?<![A-Z])(${MRE})[A-Z]{0,0}\\.?\\s*[-/' ]?\\s*(\\d{4}|\\d{2})(?!\\d|[,.]\\d)`, 'g'))) {
        const idx = MONTHS.findIndex(x => x.startsWith(m[1].slice(0, 3)));
        // "13 aprile 2026" è una data, non un periodo (ma "dal 1 al 31 marzo 2026" lo è)
        const pre = txt.slice(0, m.index), day = !/\b0?1\s*[-–/]\s*(?:28|29|30|31)\s*$/.test(pre) && /(?<![\d.,/])\d{1,2}[°º]?\s*$/.test(pre) && !/\bAL\s*\d{1,2}\s*$|(?:\bN[RO]?\.?|N[°º]\.?|NUM\w*\.?|#)\s*\d{1,2}\s*$|^(?:CEDOLINO|BUSTA(?: PAGA)?|PERIODO|MESE)(?: (?:DI )?(?:PAGA|RETRIBUZIONE|COMPETENZA|RIFERIMENTO))?\s*:?\s*(?:\d{1,2}\s*[-–/]\s*)?\d{1,2}\s*$/.test(pre);
        push(idx + 1, m[2].length === 2 ? 2000 + +m[2] : +m[2], m[0], (m[1].length > 4 || m[1] === 'MAGGIO' ? 2 : 0) - (day ? 9 : 0));
      }
      for (const m of txt.matchAll(/(?<![\d/.,-])(0?[1-9]|1[0-4])\s?[/.-]\s?((?:19|20)\d{2})(?![\d,])/g)) {
        const mm = +m[1];
        if (mm > 12) { push(12, +m[2], m[0], -1); if (found.at(-1)) found.at(-1).kind = mm === 13 ? 'tredicesima' : 'quattordicesima'; } else push(mm, +m[2], m[0], lab ? 0 : -3);
      }
      for (const m of txt.matchAll(/(?<![\d/.-])(20\d{2})\s?[/.-]\s?(0[1-9]|1[0-2])(?![\d/.,-])/g)) push(+m[2], +m[1], m[0], lab ? 0 : -3);
      const ma = /MESE\s*:?\s*(\d{1,2})\s+ANNO\s*:?\s*(\d{4})/.exec(txt);
      if (ma && +ma[1] <= 12) push(+ma[1], +ma[2], ma[0], 6);
      // mese e anno in celle separate
      const only = new RegExp(`^(${MONTHS.join('|')})$`).exec(txt.trim());
      if (only) {
        const y = pg.cells.find(o => o !== c && /^(20\d{2})$/.test(o.text) && Math.abs(o.base - c.base) < 0.6 * c.fs && o.x0 > c.x0 && o.x0 - c.x1 < 60);
        push(MONTHS.indexOf(only[1]) + 1, y ? +y.text : null, only[0], y ? 2 : -2);
      }
    }
  }
  found.sort((a, b) => b.score - a.score);
  const p = found[0];
  if (!p || p.score < 0) return { month: null, year: null, label: 'Periodo non trovato', kind: 'mensile' };
  const names = { tredicesima: 'Tredicesima', quattordicesima: 'Quattordicesima' };
  return { month: p.month, year: p.year, kind: p.kind, label: names[p.kind] ? `${names[p.kind]}${p.year ? ' ' + p.year : ''}` : `${MONTH_NAMES[p.month - 1]}${p.year ? ' ' + p.year : ''}`, ref: p.ref, score: p.score };
}

// ---- anagrafica -------------------------------------------------------------------------------
const CF = /(?<![A-Z0-9])[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z](?![A-Z0-9])/;
const cons = s => s.replace(/[^A-Z]/g, '').replace(/[AEIOU]/g, ''), vow = s => s.replace(/[^AEIOU]/g, '');
const cfPart = (s, name) => { const c = cons(s); return ((name && c.length > 3 ? c[0] + c[2] + c[3] : c) + vow(s) + 'XXX').slice(0, 3); };
function nameMatches(words, cf) {
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(''), b = words.slice(i).join('');
    if (cfPart(a) + cfPart(b, true) === cf.slice(0, 6) || cfPart(b) + cfPart(a, true) === cf.slice(0, 6)) return true;
  }
  return false;
}
const up = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const DATE = /\b(\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2}))\b/;

// Un livello ha una cifra, è una sigla di 1-3 lettere (C, CS, DIR) o una parola nota: non l'etichetta della cella accanto.
const looksLevel = t => { t = t.trim(); return !/^(?:NO|S[IÌ])$/i.test(t) && (/\d/.test(t) || /^[A-Z]{1,3}$/.test(t) || /^(?:DIRIG|QUADR|UNICO|[A-Z][ -]?SUPER)/i.test(t)); };
const CELL_LABEL = /^(?:TIPO|DATA|SETTIMANE|GIORNI|ORE|DECORRENZA|SCADENZA|PAGA|CODICE|MATRICOLA)\b/i;
export function readPeople(pages) {
  const person = {}, company = {};
  const cfs = [];
  for (const pg of pages) for (const r of pg.rows) for (const c of r.cells) {
    const m = CF.exec(up(c.text)) ?? CF.exec(up(c.text).replace(/\s/g, ''));
    if (m && (m[0].slice(6).match(/\d/g) ?? []).length >= 4) cfs.push({ v: m[0], c, pg });
  }
  const clean = s => s.replace(/^(?:SIG\.?(?:RA)?|DOTT\.?|MATR\.?)\s+/i, '').replace(/^\d+\s*/, '').trim();
  const nameLike = t => { const w = clean(t).split(/\s+/); return w.length >= 2 && w.length <= 6 && w.every(x => /^[\p{L}'’.-]+$/u.test(x)); };
  // il nome giusto è quello che genera le prime sei lettere del codice fiscale;
  // se c'è anche il datore persona fisica, vince chi sta sotto o accanto a "lavoratore"
  const worker = pages.flatMap(pg => findLabels(pg, /COGNOMEENOME|COGNOMENOME|DIPENDENTE|LAVORATORE|LAVORATRICE|NOMINATIVO|COLLABORATORE|COGNOME/));
  const dist = c => Math.min(1e6, ...worker.filter(L => L.page === c.pg.n).map(L => (c.c.base >= L.base - 2 && c.c.base - L.base < 60 ? Math.abs(c.c.x0 - L.x0) + (c.c.base - L.base) : 1e5)));
  if (cfs.length > 1) cfs.sort((a, b) => dist(a) - dist(b));
  for (const cf of cfs) {
    for (const c of cf.pg.cells) {
      if (c.num || c === cf.c) continue;
      const w = up(clean(c.text)).replace(/[’']/g, '').split(/[^A-Z]+/).filter(Boolean);
      if (w.length < 2 || w.length > 14) continue;
      for (let i = 0; i < w.length && !person.nome; i++) for (let n = Math.min(5, w.length - i); n >= 2; n--) {
        if (nameMatches(w.slice(i, i + n), cf.v)) {
          const orig = clean(c.text).split(/\s+/);
          person.nome = { v: orig.length === w.length ? orig.slice(i, i + n).join(' ') : w.slice(i, i + n).join(' '), ref: refOf(c) }; person.cf = { v: cf.v, ref: refOf(cf.c) };
          break;
        }
      }
      if (person.nome) break;
    }
    if (person.nome) break;
  }
  const text = (re, test, o = {}) => {
    for (const pg of pages) for (const L of findLabels(pg, re)) {
      if (o.notHead?.test(L.head) || (o.top && L.base > pg.height * o.top)) continue;
      const c = textFor(pg, L, test);
      if (c) return { v: c.text.trim(), ref: refOf(c), cell: c };
    }
    return undefined;
  };
  const strip = x => { if (!x) return x; const { cell, ...r } = x; return r; };
  if (!person.nome) {
    const n = text(/COGNOMEENOME|COGNOMENOME|DIPENDENTE|LAVORATORE|LAVORATRICE|NOMINATIVO|NOMEECOGNOME|COLLABORATORE/, t => nameLike(t) && !/SRL|SPA|COGNOME|CODICE|DATA|FISCALE/i.test(t));
    if (n) person.nome = { v: clean(n.v), ref: n.ref };
  }
  if (!person.cf && cfs.length) { const c = cfs.at(-1); person.cf = { v: c.v, ref: refOf(c.c) }; }
  const set = (k, x) => { if (x) person[k] = strip(x); };
  const label = t => /^(?:LIVELLO|QUALIFICA|MATRICOLA|DATA|CODICE|CONTRATTO|REPARTO|CENTRO|SCATT)/i.test(t);
  const lvl = text(/LIVELLO|LIV|INQUADRAMENTO|DESCRLIVELLO/, t => t.length <= 22 && !label(t) && !parseableAmount(t) && !DATE.test(t) && looksLevel(t)); set('livello', lvl);
  const q = text(/DESCRIZIONEQUALIFICA|QUALIFICA|MANSIONE/, t => /[A-Za-z]{4}/.test(t) && !label(t) && !CELL_LABEL.test(t)); set('qualifica', q);
  if (!person.livello && person.qualifica) { const m = /^(.*?)\s+(\d+[°^]?\s*(?:LIV\w*|SUPER)|LIV\w*\.?\s*\w{1,3})$/i.exec(person.qualifica.v); if (m) { person.livello = { v: m[2], ref: person.qualifica.ref }; person.qualifica = { v: m[1], ref: person.qualifica.ref }; } }
  if (person.livello) person.livello.v = person.livello.v.replace(/\s*(?:LIVELLO|LIV\.?)\s*/i, '').trim() || person.livello.v;
  set('ccnl', text(/CCNL(?:APPLICATO)?|CONTRATTO(?:DILAVORO|APPLICATO|COLLETTIVO)?/, t => /[A-Za-z]{4}/.test(t) && !label(t) && !CELL_LABEL.test(t)));
  set('matricola', text(/MATRICOLA|MATR|CODICEDIPENDENTE|CODDIP|CODDIPENDENTE/, t => /^\d{1,10}$|^[A-Z]{0,3}\d{2,10}$/.test(t)));
  for (const pg of pages) {
    if (person.assunzione) break;
    for (const L of findLabels(pg, /(?:DATA)?(?:DI)?ASSUNZ(?:IONE)?/)) { const c = textFor(pg, L, t => DATE.test(t)); if (c) { person.assunzione = { v: DATE.exec(c.text)[1], ref: refOf(c) }; break; } }
  }
  const firm = /\b(?:S\.?\s?R\.?\s?L\.?S?|S\.?\s?P\.?\s?A|S\.?\s?N\.?\s?C|S\.?\s?A\.?\s?S|SOC(?:IETA'?)?\.?\s?COOP\w*|COOPERATIVA|STUDIO|MINISTERO|COMUNE DI|ISTITUTO|UNIVERSITA|AZIENDA (?:USL|OSPED))(?=\W|$)/i;
  const byForm = pages.flatMap(pg => pg.cells.filter(c => isLabel(c) && c.base < pg.height * 0.35 && firm.test(c.text) && !/zucchetti|sistemi s|teamsystem|copyright|autorizz|inail|INPS/i.test(c.text)))[0];
  const address = /^(?:VIA|V\.LE|VIALE|PIAZZA|P\.ZZA|CORSO|C\.SO|LOCALITA|LOC\.|STRADA|LARGO|VICOLO)\s/i;
  const byAddress = pages.flatMap(pg => pg.cells.filter(c => isLabel(c) && address.test(c.text) && c.base < pg.height * 0.25).map(a => pg.cells.filter(c => isLabel(c) && c.base < a.base - 2 && a.base - c.base < 28 && Math.abs(c.x0 - a.x0) < 8 && !label(c.text) && !/C\.?F\.?\s|P\.?\s?IVA|\d{5}/i.test(c.text)).at(-1)).filter(Boolean))[0];
  const byLabel = text(/RAGIONESOCIALE|DENOMINAZIONE(?:AZIENDA)?|DATOREDILAVORO|AZIENDA|DITTA|ENTEDIAPPARTENENZA|AMMINISTRAZIONE/, t => /[A-Za-z]{3}/.test(t) && !label(t) && !CF.test(up(t)) && !/COD|POSIZ|INPS|INAIL|FISCALE|INDIRIZZO/i.test(t), { notHead: /COD|IMPON|CARICO|CONTR/, top: 0.4 });
  const co = byForm ? { v: byForm.text.replace(/^\d{1,8}\s+/, ''), ref: refOf(byForm) } : byAddress && byAddress.text !== person.nome?.v ? { v: byAddress.text, ref: refOf(byAddress) } : strip(byLabel);
  if (co) company.nome = co;
  return { person, company, cfs: cfs.map(c => c.v) };
}
const parseableAmount = t => /^[\d.]+,\d/.test(t);
export { keyOf };
