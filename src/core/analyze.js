// Dalle pagine ai cedolini: divide, legge, quadra, controlla. Nessuna stima passata per dato.
import { MAX_TOKENS, buildPage, findLabels, valuesFor, refOf, keyOf, isLabel } from './layout.js';
import { readTables, toItems, readLoose, looseItems } from './table.js';
import { readTotals, readBases, readTfr, readLeave, readPay, readPeriod, readPeople } from './fields.js';
import { CATEGORIES, classify } from './lexicon.js';
import { round2, near } from './numbers.js';

const sum = (a, f = x => x) => round2(a.reduce((s, x) => s + f(x), 0));
const eur = v => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(v);

const SOFTWARE = [['Zucchetti', /ZUCCHETTI|HRZ_MODEL|VOCI VARIABILI DEL MESE/i], ['Sistemi', /COPYRIGHT SISTEMI|SISTEMI S\.?P\.?A/i], ['TeamSystem', /TEAM\s?SYSTEM|MOD\. CEDOLINO TS|LYNFA|GECOM/i], ['ADP', /IT-ADP\.COM|\bADP\b/], ['NoiPA', /NOI\s?PA\b/i], ['INAZ', /\bINAZ\b/i], ['Ranocchi', /RANOCCHI/i], ['Wolters Kluwer', /WOLTERS\s?KLUWER|B\.POINT|GENYA/i], ['Dylog', /DYLOG/i], ['Datev Koinos', /DATEV/i], ['Jet HR', /JET\s?HR/i], ['Centro Paghe', /CENTRO PAGHE/i], ['Cassa edile', /PROSPETTO PAGA CASSA EDILE/i]];

const REJECT = [
  ['cu', /CERTIFICAZIONE\s*UNICA|^UNICA\s?20\d\d|CERTIFICAZIONE LAVORO DIPENDENTE,? ASSIMILATI/im, 'Questa è una Certificazione Unica, non una busta paga.'],
  ['730', /MODELLO\s*730|730-3|PROSPETTO DI LIQUIDAZIONE/i, 'Questo è un modello 730, non una busta paga.'],
  ['f24', /(?:MODELLO|DELEGA)\b.{0,40}F\s?24|SEZIONE ERARIO/i, 'Questo è un modello F24, non una busta paga.'],
  ['pensione', /CEDOLINO\s*(?:DELLA\s*)?PENSIONE|PENSION[EI]\b.{0,60}\bCAT(?:EGORIA|\.)|PENSIONE LORDA|PRESTAZIONI? PENSIONISTIC/i, 'Questo è un cedolino della pensione. In busta legge solo quelli da lavoro dipendente.'],
  ['presenze', /PROSPETTO PRESENZE|CARTELLINO|FOGLIO PRESENZE|TIMBRATUR/i, 'Questo è un foglio presenze: ci sono ore e giorni, ma non la paga.'],
  ['contratto', /CONTRATTO (?:INDIVIDUALE )?DI LAVORO\b.*PERIODO DI PROVA/i, 'Questo sembra un contratto di lavoro, non una busta paga.'],
];

const sideSum = (l, side) => sum(l.filter(i => i.side === side), i => i.amount);
export function analyze(rawPages) {
  const readable = rawPages.filter(p => p.tokens.length <= MAX_TOKENS), dense = rawPages.length - readable.length;
  if (dense && !readable.length) return { docs: [], rejected: { kind: 'fitto', message: 'Questo documento è troppo fitto di testo per essere una busta paga.' } };
  const pages = readable.map(buildPage);
  if (!pages.some(p => p.cells.length > 5)) return { docs: [], rejected: { kind: 'vuoto', message: 'In questo file non c’è testo leggibile.' } };
  const heads = pages.map(pg => {
    const period = readPeriod([pg]), t = readTotals([pg]), tabs = readTables(pg), own = t.netto?.v > 0 && tabs.length > 0, text = pg.rows.map(r => r.cells.map(c => c.text).join(' ')).join('\n').toUpperCase(), who = readPeople([pg]).person;
    return { pg, period: period.month && period.score >= 4 ? period : null, closes: t.closes, netto: t.netto?.v, comp: t.competenze?.v, own, who,
      // le righe della pagina danno da sole il suo netto: è un cedolino intero
      full: own && !/\bRIPORTO\b/.test(text) && ['zone', 'right', 'center'].some(s => { const l = toItems(tabs, s), a = sideSum(l, 'comp'), b = sideSum(l, 'tratt'); return a > 0 && b !== 0 && near(a - b, t.netto.v); }),
      carry: /\bRIPORT[OI]\b|A RIPORTARE|(?<!COME )\bSEGUE\b|\bPAG(?:INA|\.)?\s*\d+\s*(?:DI|\/)\s*[2-9]\b/.test(text), months: [...new Set(text.match(/(?:GENNAIO|FEBBRAIO|MARZO|APRILE|MAGGIO|GIUGNO|LUGLIO|AGOSTO|SETTEMBRE|OTTOBRE|NOVEMBRE|DICEMBRE)\s+20\d\d|\b(?:0[1-9]|1[0-2])[/.-]20\d\d/g))] };
  });
  const within = (a, b) => a.every(m => b.includes(m));
  const groups = [];
  for (const h of heads) {
    const g = groups.at(-1);
    const differs = g?.period && h.period && (g.period.month !== h.period.month || g.period.year !== h.period.year || g.period.kind !== h.period.kind);
    // stessa pagina stampata due volte: vale una volta sola
    const amounts = pg => pg.cells.filter(c => c.num?.dec === 2).map(c => c.text).join(' ');
    if (g?.closes && h.closes && !differs && (within(g.months, h.months) || within(h.months, g.months)) && amounts(g.pages.at(-1)) === amounts(h.pg)) continue;
    const others = g?.who.cf && h.who.cf ? g.who.cf.v !== h.who.cf.v : !!(g?.who.nome && h.who.nome && g.who.nome.v !== h.who.nome.v);
    // stessa tabella e stesso netto, ma i totali sono stampati su una sola delle due copie: si tiene quella
    if (g?.full && h.full && g.pages.length === 1 && !differs && !others && g.netto === h.netto && g.closes !== h.closes) { if (h.closes) Object.assign(g, { ...h, pages: [h.pg], period: h.period ?? g.period }); continue; }
    // due pagine con tabella e netto propri sono due cedolini, anche se il mese è lo stesso
    const again = ((g?.closes && h.closes) || (g?.full && h.full) || (g?.own && h.own && (others || !(g.carry || h.carry)))) && (g.netto !== h.netto || (g.comp ?? h.comp) !== (h.comp ?? g.comp));
    if (!g || differs || again) groups.push({ pages: [h.pg], period: h.period, closes: h.closes, own: h.own, full: h.full, netto: h.netto, comp: h.comp, who: h.who, carry: h.carry, months: h.months });
    else { g.pages.push(h.pg); g.period ??= h.period; if (h.closes || (h.own && !g.closes)) Object.assign(g, { closes: h.closes, own: h.own, netto: h.netto, comp: h.comp }); }
  }
  const docs = [];
  let rejected = null;
  for (const g of groups) {
    const text = g.pages.map(p => p.rows.map(r => r.cells.map(c => c.text).join(' ')).join('\n')).join('\n');
    const bad = REJECT.find(([, re]) => re.test(text));
    const d = readOne(g.pages, text, docs.length);
    const strong = d.totals.netto && d.totals.competenze && d.closes && d.items.length >= 2;
    if (bad && !(strong && !['cu', '730', 'f24', 'pensione'].includes(bad[0]))) { rejected ??= { kind: bad[0], message: bad[2] }; continue; }
    if (!d.totals.competenze && (!d.totals.netto || !d.items.some(i => i.side !== 'info' && /^(retribuzione|contributi|imposte|mensilita|premi)/.test(i.cat)))) { rejected ??= { kind: 'sconosciuto', message: 'Non trovo i totali di un cedolino: non sembra una busta paga, o la sua impaginazione non è leggibile.' }; continue; }
    delete d.closes;
    docs.push(d);
  }
  if (docs.length) rejected = null;
  if (dense) for (const [i, d] of docs.entries()) docs[i] = recompute({ ...d, warnings: [...d.warnings, dense === 1 ? 'Una pagina del file è troppo fitta di testo e non è stata letta.' : `${dense} pagine del file sono troppo fitte di testo e non sono state lette.`] });
  return { docs, rejected };
}

function readOne(pages, text, index) {
  let tables = pages.flatMap(pg => readTables(pg)), extraDed = [];
  const S = sideSum;
  const addUp = () => (tables.length ? ['zone', 'right', 'center'].map(s => toItems(tables, s)).map(l => ({ comp: S(l, 'comp'), tratt: S(l, 'tratt') })) : []);
  let sums = addUp(), totals = readTotals(pages, [], sums);
  // pagine senza intestazione che continuano la tabella: servono solo se le righe già lette non bastano
  if (tables.length && pages.length > 1 && !(totals.closes && sums.some(s => near(s.comp, totals.competenze.v) && near(Math.abs(s.tratt), Math.abs(totals.trattenute.v))))) {
    const more = [];
    for (const pg of pages) {
      const own = tables.filter(t => t.page === pg.n), last = more.at(-1);
      more.push(...(own.length || !last || last.page === pg.n ? own : readTables(pg, last)));
    }
    if (more.length > tables.length) { tables = more; sums = addUp(); totals = readTotals(pages, [], sums); }
  }
  if (!totals.closes) { // didascalie stampate sotto i valori invece che sopra
    for (const pg of pages) pg.captions = true;
    const t = readTotals(pages, [], sums);
    if (t.closes) totals = t;
    for (const pg of pages) pg.captions = t.closes ? 'strict' : false;
  }
  const boxes = readBoxes(pages, tables);
  if (!totals.closes) { // stampe in cui il "totale trattenute" non comprende contributi e IRPEF
    extraDed = comboSums(boxes);
    const t = readTotals(pages, extraDed, sums);
    if (t.closes) totals = t;
  }
  if (!totals.competenze) noiPaTotals(pages, totals);
  let items = chooseItems(pages, tables, totals, boxes);
  completeTotals(totals, items);
  const notes = totals.postNetto ? postNet(totals, items) : [];
  const warnings = notes;
  if (pages.some(p => p.source === 'ocr')) warnings.push('Letto da un’immagine con il riconoscimento ottico: ricontrolla le cifre importanti.');
  if (totals.extra) totals.trattenute = { v: round2(totals.trattenute.v + totals.extra.v), how: 'calcolato', ref: totals.trattenute.ref, ok: true, formula: `trattenute stampate + ${totals.extra.parts.map(p => p.label.toLowerCase()).join(' + ')}` };
  // al posto del solo totale contributi, le sue righe (se tornano)
  const box = items.find(i => i.synthetic && i.cat === 'contributi.ivs'), rows = box ? contributionRows(pages) : [];
  if (rows.length && near(sum(rows, r => r.v), box.amount)) {
    items.splice(items.indexOf(box), 1, ...rows.map(r => {
      const cat = classify(r.label, 'tratt');
      return { ...box, desc: r.label, amount: r.v, base: r.base, qty: r.rate, unit: r.rate === null ? null : '%', ref: r.ref, cat: /^(contributi|previdenza)/.test(cat) ? cat : 'contributi.altri' };
    }));
  }
  items.forEach((it, i) => { it.id = `v${index}-${i}`; });
  const period = readPeriod(pages);
  delete period.score;
  const { person, company } = readPeople(pages);
  const main = sum(items.filter(i => i.side === 'comp'), i => i.amount);
  const extraMonth = ['tredicesima', 'quattordicesima'].find(k => sum(items.filter(i => i.side === 'comp' && i.cat === `mensilita.${k}`), i => i.amount) > 0.6 * main && main > 0 && !items.some(i => i.side === 'comp' && i.cat === 'retribuzione.base'));
  if (extraMonth && ['mensile', 'aggiuntivo'].includes(period.kind)) { period.kind = extraMonth; period.label = `${extraMonth[0].toUpperCase()}${extraMonth.slice(1)}${period.year ? ' ' + period.year : ''}`; }
  const bases = readBases(pages, items, totals.competenze?.v);
  const doc = {
    id: `c${index}-${period.year ?? 'x'}-${period.month ?? 'x'}-${period.kind}`, software: SOFTWARE.find(([, re]) => re.test(text))?.[0] ?? null,
    period, person, company,
    totals: { competenze: totals.competenze, trattenute: totals.trattenute, netto: totals.netto, arrPrec: totals.arrPrec, arrAtt: totals.arrAtt, arrotondamento: totals.arr || 0 },
    bases, tfr: readTfr(pages, items, bases, totals.competenze?.v), leave: readLeave(pages), payElements: readPay(pages, tables),
    items, warnings, closes: totals.closes,
  };
  for (const k of Object.keys(doc.totals)) if (doc.totals[k] === undefined) delete doc.totals[k];
  return recompute(doc);
}

/** Righe stampate dopo un primo netto (acconti, cessione, rimborsi): entrano nel conto solo se spiegano la differenza al centesimo. */
function postNet(t, items) {
  const f = t.postNetto, diff = round2(f.v - t.netto.v), P = f.parts;
  // netto diviso fra due conti: la somma dei versamenti è il netto, non c'è niente da togliere
  const pay = P.filter(p => !/GIA(?:CORRISP|EROGAT|PAGAT|VERSAT|ACCREDIT|LIQUIDAT|EFFETTUAT|CONSEGNAT)|ACCONT|ANTICIP|TRATT|RECUP|RIMB|PRESTIT|CESSION|PIGN|RITENUT/.test(keyOf(p.label)) && /BANCA|IBAN|BONIFIC|CONTO|CONTANT|ACCREDIT|ASSEGNOCIRC|ASSEGNOBANC|^CC/.test(keyOf(p.label)));
  if (diff < 0 && pay.length && near(sum(pay, p => Math.abs(p.v)) + f.v, t.netto.v)) return [];
  if (Math.abs(diff) < 1) { t.arr = round2((t.arr || 0) + diff); t.netto = { v: f.v, how: 'letto', ref: f.ref, ok: true }; return []; }
  // segni possibili di ogni riga: certi se l'etichetta dice trattenuta o rimborso, altrimenti nessuno
  const signs = p => {
    const n = keyOf(p.label), c = classify(p.label);
    if (pay.includes(p)) return [];
    if (/^ARR/.test(n)) return [1, -1];
    if (/^ANTICIP/.test(n)) return [-1, 1];
    if (/^RIMB/.test(n) && !/PRESTIT|FINANZ|ANTICIP|ACCONT/.test(n)) return [1];
    if (/TRATT(?!AMENTO|INTEGR)|RECUP|RITENUT|ACCONT|CESSION|PIGNOR|PRESTIT|SINDACA|DEBITO|QUINTO|FINANZIAM|CRAL|GIA(?:CORRISP|EROGAT|PAGAT|VERSAT|ACCREDIT|LIQUIDAT|EFFETTUAT|CONSEGNAT)/.test(n)) return [-1];
    if (/RIMB|CREDITO|INTEGRAT|INTEGRAZ|BONUS|PREMIO|730/.test(n) || CATEGORIES[c]?.side === 'comp') return [1];
    return /^(?:trattenute|imposte|contributi|previdenza)/.test(c) && c !== 'trattenute.varie' ? [-1] : [];
  };
  let best = null;
  (function walk(i, left, pick) {
    if (pick.length && near(left, 0)) { if (!best || pick.length < best.length) best = pick; return; }
    if (i === P.length || pick.length > 6) return;
    walk(i + 1, left, pick);
    for (const s of signs(P[i])) walk(i + 1, round2(left - s * Math.abs(P[i].v)), [...pick, { ...P[i], s }]);
  })(0, diff, []);
  const sign = p => p.s;
  for (const p of (best ?? []).filter(p => /^ARR/.test(keyOf(p.label)))) t.arr = round2((t.arr || 0) + p.s * Math.abs(p.v));
  if (best) best = best.filter(p => !/^ARR/.test(keyOf(p.label)));
  if (!best) return [`Oltre al netto di ${eur(t.netto.v)} il cedolino riporta «${f.label}» ${eur(f.v)}: non riesco a spiegare la differenza, controlla quale importo hai ricevuto.`];
  const add = (key, side, word) => {
    const l = best.filter(p => (sign(p) > 0) === (side === 'comp'));
    if (!l.length) return;
    t[key] = { v: round2(t[key].v + sum(l, p => Math.abs(p.v))), how: 'calcolato', ref: t[key].ref, ok: true, formula: `${word} + ${l.map(p => p.label.toLowerCase()).join(' + ')}` };
    for (const p of l) items.push({ ...fromBox({ v: Math.abs(p.v), cat: classify(p.label, side) || (side === 'comp' ? 'competenze.varie' : 'trattenute.varie'), label: p.label, ref: p.ref }), side });
  };
  add('trattenute', 'tratt', 'trattenute stampate'); add('competenze', 'comp', 'competenze stampate');
  t.netto = { v: f.v, how: 'letto', ref: f.ref, ok: true };
  return [];
}

/** NoiPA: competenze fisse + accessorie, ritenute, conguagli. */
function noiPaTotals(pages, totals) {
  const one = re => { for (const pg of pages) for (const L of findLabels(pg, re)) { const v = valuesFor(pg, L, { maxDec: 2, reach: 0.9 })[0]; if (v) return { v: v.cell.num.v, ref: refOf(v.cell) }; } return null; };
  const f = one(/COMPETENZEFISSE/), a = one(/COMPETENZEACCESSORIE/), r = one(/(?:TOTALE)?RITENUTE/), g = one(/CONGUAGLIFISCALI(?:EPREVIDENZIALI)?|CONGUAGLI/);
  if (!f || !r || !totals.netto) return;
  const base = f.v + (a?.v ?? 0), cong = g?.v ?? 0;
  for (const s of [0, 1, -1]) {
    if (!near(base - Math.abs(r.v) + s * cong, totals.netto.v)) continue;
    const up = s * cong > 0 ? s * cong : 0, down = s * cong < 0 ? -s * cong : 0;
    totals.competenze = { v: round2(base + up), how: 'calcolato', ref: f.ref, ok: true, formula: `competenze fisse${a ? ' + accessorie' : ''}${up ? ' + conguagli' : ''}` };
    totals.trattenute = { v: round2(Math.abs(r.v) + down), how: down ? 'calcolato' : 'letto', ref: r.ref, ok: true, ...(down ? { formula: 'ritenute + conguagli' } : {}) };
    totals.netto.ok = true; totals.closes = true;
    return;
  }
}

/** Riquadri fuori tabella che descrivono una trattenuta: contributi, IRPEF, addizionali, sindacato… */
function readBoxes(pages, tables) {
  const out = [];
  const inTable = (pg, c) => tables.some(t => t.page === pg.n && c.base >= t.start && c.base < t.end && c.x0 < Math.max(...t.moneyCols.map(m => m.x1)) + 20);
  const re = /TOT(?:ALE)?(?:CONTRIBUTI|CONTRSOC|CONTRIBUTISOCIALI|CONTRINPS|TRATTPREV|TRATTENUTEPREVIDENZIALI|TRATTENUTESOCIALI|RITENUTEPREVIDENZIALI|RITENUTESOCIALI)|(?:TRATT|TRATTENUTE|RITENUTE)(?:PREVIDENZIALI|INPS|SOCIALI|FISCALI|FISCALINETTE)(?:ACARICO\w*)?|TOT(?:ALE)?(?:TRAT|TRATT|TRATTENUTE|RITENUTE)(?:IRPEF|FISCALI|PREVFISC)|(?:IRPEF|IMPOSTA|RIT|RITENUTA)(?:NETTA|TRATTENUTA)|IRPEFERARIO|RITENUTEIRPEF|IRPEFIMPSOST|CONGIRPEFIMPSOST|IRPEFCONGUAGLIO|CONGUAGLIOIRPEF|CONGUAGLIOFINEANNO|CONGUAGLIO|ADD(?:LE|IZ|IZIONALE)?(?:REG|REGIONALE|COM|COMUNALE|COMACC|COMUNALEACCONTO)(?:ACC(?:ONTO)?)?|ACC(?:ONTO)?ADD(?:LE|IZ|IZIONALE)?COM(?:UNALE)?|ACCONTO|ACCONTI|RATAPRESTITO|TRATTSINDAC(?:ALE|ALI)?|CASSACOLF|CASSACOLFLAVORATORE|CONTRIBUTIINPS|INPSCARICO\w*|IMPOSTASOSTITUTIVA|IMPSOST|CESSIONEQUINTO|PIGNORAMENTO|ALTRETRATTENUTE|TRATTVARIE|IRPEFTS|CONTRIBUTIINAIL/;
  for (const pg of pages) for (const L of findLabels(pg, re)) {
if (inTable(pg, L.cell) || (L.cell.stacked && L.cell.key.length > 34)) continue;
    if (/PROGR|ANNO/.test(L.head + L.tail)) continue;
    for (const { cell } of valuesFor(pg, L, { maxDec: 2, down: 40 }).slice(0, 1)) {
      if (!cell.num.v || out.some(o => o.cell === cell)) continue;
      const label = L.cell.text.replace(/\s*:\s*$/, '');
      const cat = boxCat(L.key);
      out.push({ cell, v: cell.num.v, cat, label: BOX_LABEL[cat] ?? label, ref: refOf(cell), y: L.base, total: /^TOT/.test(L.key) });
    }
  }
  return out.slice(0, 16);
}
/** Tabella "DESCRIZIONE CONTRIBUTO": il dettaglio che compone il totale contributi. */
function contributionRows(pages) {
  const out = [];
  for (const pg of pages) {
    const heads = findLabels(pg, /DESCRIZIONECONTRIBUTO|DESCRIZIONECONTRIBUTI/).sort((a, b) => a.x0 - b.x0);
    heads.forEach((h, k) => {
      const totalX = findLabels(pg, /TOT(?:ALE)?CONTRIBUTI/).find(t => t.base > h.base - 20 && t.base < h.base + 90 && t.x0 > h.x0)?.x0 ?? 1e9;
      const xEnd = Math.min(heads[k + 1]?.x0 ?? 1e9, totalX);
      const zone = pg.rows.filter(r => r.base > h.base + 2 && r.base < h.base + 110);
      for (const r of zone) {
        const cells = r.cells.filter(c => c.x0 >= h.x0 - 8 && c.x1 < xEnd + 2);
        const text = cells.filter(isLabel), nums = cells.filter(c => c.num);
        if (text.length >= 2 && !nums.length) break;
        const amt = nums.filter(c => c.num.dec === 2).at(-1);
        if (!text.length && nums.length < 2) continue;
        if (!amt) continue;
        const label = text[0]?.text ?? '';
        out.push({ v: amt.num.v, label, base: nums.filter(c => c.num.dec === 2).at(-2)?.num.v ?? null, rate: nums.find(c => c.num.dec === 3)?.num.v ?? null, ref: refOf(amt), row: r.base });
      }
    });
  }
  // descrizioni finite sulla riga accanto
  for (const o of out) if (!o.label) {
    const pg = pages.find(p => p.n === o.ref.page);
    o.label = pg.cells.filter(c => isLabel(c) && c.key.length > 2 && Math.abs(c.base - o.row) < 8 && c.x0 < o.ref.x).sort((a, b) => Math.abs(a.base - o.row) - Math.abs(b.base - o.row))[0]?.text ?? 'Contributo';
  }
  return out;
}

const BOX_LABEL = { 'contributi.ivs': 'Contributi INPS', 'imposte.irpef': 'IRPEF', 'imposte.conguaglio': 'Conguaglio IRPEF', 'contributi.domestico': 'Contributi a carico del lavoratore' };
function boxCat(k) {
  if (/COLF/.test(k)) return 'contributi.domestico';
  if (/CONTR|PREV|SOCIALI|INPS/.test(k) && !/FISC/.test(k)) return 'contributi.ivs';
  if (/CONG/.test(k)) return 'imposte.conguaglio';
  if (/ACC.*COM|COM.*ACC/.test(k)) return 'imposte.addizionale_comunale_acconto';
  if (/ADD.*COM/.test(k)) return 'imposte.addizionale_comunale';
  if (/ADD.*REG/.test(k)) return 'imposte.addizionale_regionale';
  if (/IRPEFIMPSOST/.test(k)) return 'imposte.irpef';
  if (/SOST/.test(k)) return 'imposte.sostitutiva';
  if (/IRPEFTS/.test(k)) return 'imposte.tassazione_separata';
  if (/IRPEF|IMPOSTA|RIT|FISC/.test(k)) return 'imposte.irpef';
  if (/ACCONT/.test(k)) return 'trattenute.acconto';
  if (/PRESTITO/.test(k)) return 'trattenute.prestito';
  if (/SINDAC/.test(k)) return 'trattenute.sindacato';
  if (/QUINTO/.test(k)) return 'trattenute.cessione_quinto';
  if (/PIGNOR/.test(k)) return 'trattenute.pignoramento';
  return 'trattenute.varie';
}

/** Sottoinsieme di riquadri che somma esattamente a `target`. Preferisce una voce per categoria. */
function subset(boxes, target) {
  let best = null;
  const n = Math.min(boxes.length, 14);
  for (let m = 1; m < 1 << n; m++) {
    let s = 0, score = 0;
    const seen = new Set(), pick = [];
    for (let i = 0; i < n; i++) if (m >> i & 1) { const b = boxes[i]; s += b.v; score -= 1; if (seen.has(b.cat)) score -= 6; else score += b.cat.startsWith('contributi') || b.cat === 'imposte.irpef' ? 5 : 1.2; seen.add(b.cat); pick.push(b); }
    if (near(s, target, 0.011) && (!best || score > best.score)) best = { pick, score };
  }
  return best?.pick ?? null;
}
function comboSums(boxes) {
  const main = boxes.filter(b => /^(contributi|imposte)/.test(b.cat)).slice(0, 9), out = [];
  for (let m = 1; m < 1 << main.length; m++) {
    const parts = main.filter((_, i) => m >> i & 1);
    if (new Set(parts.map(p => p.cat)).size !== parts.length || !parts.some(p => p.cat.startsWith('contributi'))) continue;
    out.push({ v: sum(parts, p => p.v), parts });
  }
  return out;
}

const INFO_CATS = /^(tecnico\.(totale|imponibile|dati|ratei|arrotondamento_imp)|tfr\.(quota|retribuzione|rivalutazione|imposta|a_fondo|contributo)|imposte\.(imponibile|irpef_lorda|detrazioni|contributi_ded|addizionale_dovuta)|contributi\.ditta|previdenza_complementare\.ditta)/;

function chooseItems(pages, tables, totals, boxes) {
  const C = totals.competenze?.v, T = totals.trattenute ? round2(totals.trattenute.v) : undefined;
  const tries = [];
  if (tables.length) for (const s of ['zone', 'right', 'center']) tries.push(toItems(tables, s));
  // segno meno nella colonna trattenute: si prova anche l'altra lettura, decide il totale stampato
  if (tables.length && T !== undefined) for (const flip of [false, true]) for (const s of ['zone', 'right', 'center']) { const l = toItems(tables, s, flip); if (l.length) tries.push(l); }
  // senza totale trattenute decide il netto, ma solo se il segno cambiato lo spiega e quello letto no
  if (tables.length && T === undefined && C !== undefined && totals.netto) {
    const fits = l => Math.abs(sideSum(l, 'tratt') - (C - totals.netto.v)) < 1;
    const turned = ['zone', 'right', 'center'].map(s => toItems(tables, s, true)).filter(l => l.length && fits(l));
    if (turned.length && !tries.some(fits)) tries.splice(0, tries.length, ...turned);
  }
  if (!tables.length || tries.every(t => t.length < 2)) tries.push(looseItems(pages.flatMap(pg => readLoose(pg))));
  let best = null;
  for (const [k, items] of tries.entries()) {
    const r = reconcile(items, C, T, totals, boxes);
    r.score = (r.okC ? 10 : 0) + (r.okT ? 10 : 0) + Math.min(4, items.length * 0.2) - r.changed * 0.7 - k * 0.1;
    if (!best || r.score > best.score) best = r;
  }
  return best?.items ?? [];
}

/** Decide quali righe stampate contano nei totali. Cambia il minimo indispensabile per far tornare i conti. */
function reconcile(items, C, T, totals, boxes) {
  let changed = 0;
  for (const it of items) {
    if (it.side === 'info') continue;
    if (INFO_CATS.test(it.cat)) { it.side = 'info'; it.soft = it.printed; continue; }
    // colonne C / I / N: una riga senza la N non entra nel netto
    if (it.flags && 'N' in it.flags && items.some(o => o.flags?.N) && !it.flags.N) { it.side = 'info'; it.soft = it.printed; }
  }
  const fit = (side, target) => {
    if (target === undefined) return false;
    const now = sum(items.filter(i => i.side === side), i => i.amount);
    if (near(now, target)) return true;
    const pool = items.filter(i => i.amount && (i.side === side || i.soft === side))
      .map(i => ({ i, w: doubt(i) })).sort((a, b) => a.w - b.w).slice(0, 15);
    const diff = round2(target - now);
    let best = null;
    for (let m = 1; m < 1 << pool.length; m++) {
      let bits = 0, s = 0, w = 0;
      for (let b = 0; b < pool.length; b++) if (m >> b & 1) { bits++; if (bits > 3) break; const { i } = pool[b]; s += i.side === side ? -i.amount : i.amount; w += pool[b].w; }
      if (bits <= 3 && near(s, diff, 0.011) && (!best || w < best.w)) best = { m, w };
    }
    // scambiare voci ordinarie per far tornare i conti sarebbe barare: solo righe davvero ambigue
    if (!best || best.w > 6) return false;
    pool.forEach(({ i }, b) => { if (best.m >> b & 1) { if (i.side === side) { i.side = 'info'; i.soft = side; } else i.side = side; changed++; } });
    return true;
  };
  let okC = fit('comp', C);
  let okT = T !== undefined && near(sum(items.filter(i => i.side === 'tratt'), i => i.amount), T);
  if (!okT && T !== undefined) {
    const rows = sum(items.filter(i => i.side === 'tratt'), i => i.amount), missing = round2(T - rows);
    const target = totals.extra ? round2(missing + totals.extra.v) : missing;
    const rowCats = new Set(items.filter(i => i.side === 'tratt').map(i => i.cat));
    const usable = boxes.filter(b => !(rowCats.has(b.cat) && /^contributi\.ivs|^imposte\.irpef/.test(b.cat)));
    const pick = totals.extra && near(rows, T) ? totals.extra.parts : target > 0 ? subset(usable, target) : null;
    if (pick) { for (const b of pick) items.push(fromBox(b)); okT = true; } else okT = fit('tratt', T);
  } else if (okT && totals.extra) for (const b of totals.extra.parts) items.push(fromBox(b));
  // arrotondamenti stampati in un riquadro ma compresi nei totali
  for (const [side, target] of [['comp', C], ['tratt', T]]) {
    if (target === undefined) continue;
    const gap = round2(target - sum(items.filter(i => i.side === side), i => i.amount));
    const a = Math.abs(gap) > 0.004 && [totals.arrAtt, totals.arrPrec].find(x => x && near(Math.abs(x.v), Math.abs(gap), 0.004));
    if (a) { items.push({ ...fromBox({ v: gap, cat: 'tecnico.arrotondamento', label: 'Arrotondamento', ref: a.ref }), side }); side === 'comp' ? okC = true : okT = true; }
  }
  for (const it of items) { delete it.printed; delete it.soft; delete it.flags; }
  return { items, okC, okT, changed };
}
// quanto costa ribaltare la riga: poco per quelle spesso figurative, molto per la paga
function doubt(i) {
  if (i.soft) return /^(tecnico\.totale|tecnico\.imponibile|imposte\.imponibile)/.test(i.cat) ? 4 : 1.5;
  if (/^(benefit|bonus_fiscali|tfr|tecnico|imposte\.(detrazioni|conguaglio|mod730)|contributi\.(ditta|esonero|sanita|bilaterale)|previdenza|edilizia)/.test(i.cat)) return 1.2;
  if (/varie$/.test(i.cat)) return 2;
  if (/^(ferie|permessi|malattia|imposte|contributi)/.test(i.cat)) return 3;
  return 8;
}
const fromBox = b => ({ id: '', code: '', desc: b.label, qty: null, unit: null, base: null, amount: b.v, side: 'tratt', cat: b.cat, group: '', ref: b.ref, synthetic: true });

/** Se manca un solo totale lo si ricava dagli altri, dichiarandolo. */
function completeTotals(t, items) {
  const { competenze: c, trattenute: d, netto: n } = t, arr = t.arr || 0;
  const S = side => sum(items.filter(i => i.side === side), i => i.amount);
  const a = t.closes ? null : [t.arrAtt, t.arrPrec].filter(x => x?.v).flatMap(x => [[x, x.v], [x, -x.v]]);
  const viaArr = c && n && !d && S('tratt') ? a?.find(([, x]) => near(c.v - S('tratt') + x, n.v)) : null;
  if (viaArr) {
    t.trattenute = { v: S('tratt'), how: 'calcolato', formula: 'somma delle trattenute', ok: true };
    t.arr = round2(viaArr[1]); t.closes = true;
  } else if (c && n && !d) {
    const v = round2(c.v - n.v + arr);
    if (v >= 0) t.trattenute = { v, how: 'calcolato', formula: 'competenze − netto', ok: near(S('tratt'), v, 1) };
    if (near(S('tratt'), v, 0.011)) t.closes = true;
  } else if (d && n && !c) {
    t.competenze = { v: round2(n.v + d.v - arr), how: 'calcolato', formula: 'netto + trattenute' };
    if (near(S('comp'), t.competenze.v, 0.011)) t.closes = t.competenze.ok = true;
  } else if (n && !c && !d && S('comp') && near(S('comp') - S('tratt'), n.v, 1)) {
    t.competenze = { v: S('comp'), how: 'calcolato', formula: 'somma delle competenze', ok: true };
    t.trattenute = { v: S('tratt'), how: 'calcolato', formula: 'somma delle trattenute', ok: true };
    t.closes = true;
  } else if (c && d && !n) t.netto = { v: round2(c.v - d.v + arr), how: 'calcolato', formula: 'competenze − trattenute' };
}

// ---- tutto ciò che si ricalcola quando l'utente corregge un valore ------------------------------
const COMP_GROUPS = new Set(['base', 'straordinari', 'trasferte', 'mensilita', 'assenze', 'premi', 'indennita', 'benefit', 'crediti', 'altro']);
const TRATT_GROUPS = new Set(['contributi', 'imposte', 'previdenza', 'trattenute']);
export function groupOf(cat, side) {
  const g = CATEGORIES[cat]?.group ?? 'altro';
  if (side === 'info') return 'info';
  if (/^(trattenute\.assenza|ammortizzatori)/.test(cat) && side === 'comp') return 'assenze';
  if (side === 'comp') return COMP_GROUPS.has(g) ? g : g === 'imposte' || g === 'contributi' ? 'crediti' : 'altro';
  return TRATT_GROUPS.has(g) ? g : 'trattenute';
}

/** Pura: ricava gruppi, controlli e affidabilità da un cedolino (anche corretto a mano). */
export function recompute(doc) {
  const items = doc.items.map(i => ({ ...i, group: groupOf(i.cat, i.side) }));
  const by = side => { const o = {}; for (const i of items) if (i.side === side) o[i.group] = round2((o[i.group] ?? 0) + i.amount); return o; };
  const comp = by('comp'), tratt = by('tratt');
  const pick = (side, re) => sum(items.filter(i => i.side === side && re.test(i.cat)), i => i.amount);
  const { competenze: C, trattenute: T, netto: N } = doc.totals, arr = doc.totals.arrotondamento || 0;
  const straord = items.filter(i => i.side === 'comp' && i.group === 'straordinari');
  // ore in più: straordinari e festivi lavorati, non le sole maggiorazioni su ore già pagate
  const tariffa = items.find(i => i.cat === 'retribuzione.base' && i.unit === 'ore' && i.base)?.base ?? 0;
  const ore = straord.filter(i => i.unit !== 'giorni' && i.unit !== '%' && i.qty && (/^straordinari\.(straordinario|supplementare)$/.test(i.cat) || /STR(?:AORD|\b)/i.test(i.desc) || (i.cat === 'straordinari.festivo' && !/MAGG/i.test(i.desc) && i.base && i.base > 0.8 * tariffa)));
  const sc = sum(Object.values(comp)), st = sum(Object.values(tratt));
  const buckets = {
    comp, tratt,
    irpef: round2(pick('tratt', /^imposte\.(irpef|conguaglio|mod730|tassazione_separata)$|^bonus_fiscali\.recupero/)), addizionali: pick('tratt', /^imposte\.addizional/), sostitutiva: pick('tratt', /^imposte\.sostitutiva/),
    inps: tratt.contributi ?? 0,
    straordinariOre: ore.length ? sum(ore, i => i.qty) : null,
    // c'è anche una riga di straordinario di cui non si leggono le ore: il totale è un minimo
    straordinariOreParziali: ore.length > 0 && straord.some(i => /^straordinari\.(straordinario|supplementare)$/.test(i.cat) && i.amount > 0 && !ore.includes(i)),
    straordinariEuro: comp.straordinari ?? 0,
    // importo delle sole righe contate in ore: le maggiorazioni su ore ordinarie non entrano nella tariffa
    straordinariOreEuro: ore.length ? sum(ore, i => i.amount) : null,
    trasferteEsenti: pick('comp', /^trasferte\.(indennita|rimborso_km|rimborso_spese|trasfertisti)/), trasferteImponibili: pick('comp', /^trasferte\.(imponibile|trasferimento)/),
    unexplainedComp: C ? round2(C.v - sc) : 0, unexplainedTratt: T ? round2(T.v - st) : 0,
  };
  const checks = [], add = (id, level, title, detail) => checks.push({ id, level, title, detail });
  const netOk = !!(C && T && N) && near(C.v - T.v + arr, N.v, 0.011);
  const read = [C, T, N].filter(x => x && x.how !== 'calcolato').length;
  if (C && T && N) {
    const line = `${eur(C.v)} − ${eur(T.v)}${arr ? ` ${arr > 0 ? '+' : '−'} ${eur(Math.abs(arr))} di arrotondamento` : ''} = ${eur(round2(C.v - T.v + arr))}`;
    if (netOk && read === 3) add('netto', 'ok', 'Il netto torna al centesimo', line);
    else if (netOk) add('netto', 'info', 'Il netto torna, ma un totale è calcolato', C.formula?.includes('stampate +') || T.formula?.includes('stampate +') ? `${line}. Ai totali ho aggiunto le righe stampate a parte: ${[C, T].filter(x => x.formula?.includes('stampate +')).map(x => x.formula).join('; ')}.` : `${line}. Uno dei tre totali non è stampato e l’ho ricavato dagli altri.`);
    else add('netto', 'warn', 'Il netto non torna con i totali', `${line}, ma il netto letto è ${eur(N.v)}. Controlla i tre totali sul cedolino.`);
  } else add('netto', 'warn', 'Manca un totale', 'Non ho trovato tutti i totali: aggiungi a mano quello che manca.');
  const part = (id, name, V, s, gap) => {
    if (!V || !items.length) return;
    if (Math.abs(gap) <= 0.011) add(id, 'ok', `Le ${name} tornano voce per voce`, `La somma delle righe è ${eur(s)}, come il totale.`);
    else add(id, 'warn', gap > 0 ? `Una parte delle ${name} non è spiegata` : `Le voci superano il totale delle ${name}`, `Le righe lette sommano ${eur(s)}, il totale è ${eur(V.v)}: ${gap > 0 ? `mancano ${eur(gap)}` : `ci sono ${eur(-gap)} in più`}. Nei grafici la differenza compare come «non spiegato».`);
  };
  part('voci-comp', 'competenze', C, sc, buckets.unexplainedComp);
  part('voci-tratt', 'trattenute', T, st, buckets.unexplainedTratt);
  const rows = items.filter(i => i.side === 'comp' && i.qty && i.base && i.unit !== '%' && i.amount > 0);
  const okRows = rows.filter(i => near(i.qty * i.base, i.amount, Math.max(0.06, i.amount * 0.002)));
  if (rows.length >= 2 && okRows.length) add('righe', 'ok', 'Quantità × tariffa verificata', `In ${okRows.length} righe su ${rows.length} ore o giorni per tariffa danno l’importo stampato.${okRows.length < rows.length ? ' Le altre possono avere una maggiorazione o un’altra base.' : ''}`);
  const { irpefLorda: L, detrazioni: D, irpefNetta: I } = doc.bases;
  if (L && D && I && near(Math.max(0, L.v - D.v), I.v, 0.02)) add('irpef', 'ok', 'IRPEF lorda meno detrazioni dà l’IRPEF netta', `${eur(L.v)} − ${eur(D.v)} = ${eur(I.v)}`);
  if (doc.tfr.quota?.how === 'letto' && doc.tfr.utile) {
    const r = doc.tfr.quota.v / doc.tfr.utile.v;
    if (r > 0.066 && r < 0.0755) add('tfr', 'ok', 'La quota TFR è coerente', `${eur(doc.tfr.utile.v)} ÷ 13,5${r < 0.0735 ? ', meno il contributo dello 0,50%,' : ''} porta a circa ${eur(doc.tfr.quota.v)}.`);
  }
  for (const l of doc.leave) if (l.balance?.how === 'letto' && !l.balance.ok) add(`ferie-${l.kind}`, 'info', `${l.label}: il saldo stampato non è la somma semplice`, 'Residuo + maturato − goduto non dà il saldo indicato. Può dipendere da ore pagate, donate o scadute.');
  let confidence = (netOk ? (read === 3 ? 0.55 : 0.35) : 0.05) + (C && items.length && Math.abs(buckets.unexplainedComp) < 0.02 ? 0.2 : 0) + (T && items.length && Math.abs(buckets.unexplainedTratt) < 0.02 ? 0.2 : 0) + (doc.period.month ? 0.05 : 0);
  if (doc.warnings.length) confidence -= 0.1;
  return { ...doc, items, buckets, checks, confidence: Math.max(0, Math.round(confidence * 100) / 100) };
}
export { keyOf, isLabel, classify };
