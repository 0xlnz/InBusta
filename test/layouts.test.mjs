// Impaginazioni insolite: ogni caso riproduce un errore di lettura trovato in revisione. Persone inventate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.js';
import { classify } from '../src/core/lexicon.js';
import { split } from '../src/ui/derive.js';

class Page {
  constructor(n = 1) { this.n = n; this.y = 40; this.tokens = []; }
  row(...cells) {
    for (const [x, s, right] of cells) {
      const x0 = right ? x - s.length * 4 : x;
      for (const m of s.matchAll(/\S+/g)) this.tokens.push({ text: m[0], x: x0 + m.index * 4, y: this.y, w: m[0].length * 4, h: 8, base: this.y + 6.4, fs: 8, ang: 0 });
    }
    this.y += 12; return this;
  }
  gap(d = 30) { this.y += d; return this; }
  get page() { return { n: this.n, width: 595, height: 842, tokens: this.tokens, source: 'pdf' }; }
}
const R = true;
const top = (n = 1, per = 'MARZO 2026', name = 'ROSSI MARIO') => new Page(n).row([30, 'ALFA SRL'], [380, 'PERIODO DI RETRIBUZIONE'], [500, per]).row([30, 'COGNOME E NOME'], [200, name]).gap(12);
const head = p => p.row([30, 'COD'], [80, 'DESCRIZIONE'], [300, 'ORE/GG'], [380, 'BASE'], [480, 'COMPETENZE', R], [560, 'TRATTENUTE', R]);
const body = p => head(p).row([30, '001'], [80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([30, '800'], [80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([30, '900'], [80, 'IRPEF'], [560, '300,00', R]);
const foot = (p, c, t, n, label = 'NETTO A PAGARE') => p.gap().row([30, 'TOTALE COMPETENZE'], [200, c, R], [250, 'TOTALE TRATTENUTE'], [420, t, R], [450, label], [560, n, R]);
const docs = (...p) => analyze(p.map(x => x.page)).docs;
const nums = d => [d.totals.competenze?.v, d.totals.trattenute?.v, d.totals.netto?.v];

test('il netto pagato dopo acconti e cessione vince su quello intermedio', () => {
  const p = foot(body(top()), '2.100,00', '493,00', '1.607,00', 'NETTO');
  p.row([30, 'ACCONTI EROGATI'], [200, '500,00', R], [250, 'CESSIONE QUINTO'], [420, '200,00', R], [450, 'NETTO A PAGARE'], [560, '907,00', R]);
  const [d] = docs(p);
  assert.deepEqual(nums(d), [2100, 1193, 907]);
  assert.ok(d.items.some(i => i.cat === 'trattenute.acconto' && i.amount === 500));
  assert.ok(d.confidence < 1);
});
test('due netti che non si spiegano: avviso, non certezza', () => {
  const p = foot(body(top()), '2.100,00', '493,00', '1.607,00', 'NETTO');
  p.row([30, 'ACCONTI EROGATI'], [200, '500,00', R], [450, 'NETTO A PAGARE'], [560, '900,00', R]);
  const [d] = docs(p);
  assert.match(d.warnings.join(' '), /900,00/);
  assert.ok(d.confidence < 1);
});
test('lo stesso netto ripetuto non è una seconda cifra', () => {
  const p = foot(body(top()), '2.100,00', '493,00', '1.607,00');
  p.row([30, 'ACCREDITO SU CONTO'], [450, 'NETTO IN BUSTA'], [560, '1.607,00', R]);
  const [d] = docs(p);
  assert.deepEqual([nums(d), d.warnings, d.confidence], [[2100, 493, 1607], [], 1]);
});
test('migliaia separate da uno spazio', () => {
  const p = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2 500,00', R]).row([80, 'PREMIO'], [480, '400,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '266,51', R]).row([80, 'IRPEF'], [560, '433,49', R]);
  const [d] = docs(foot(p, '2 900,00', '700,00', '2 200,00'));
  assert.deepEqual(nums(d), [2900, 700, 2200]);
  assert.equal(d.items[0].amount, 2500);
});
test('un numero di rata accanto all’importo non diventa migliaia', () => {
  const p = body(top()).row([80, 'PRESTITO RATA 3 250,00']);
  const [d] = docs(foot(p, '2.100,00', '493,00', '1.607,00'));
  assert.ok(!d.items.some(i => i.amount === 3250));
  const q = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '900,00', R]).row([80, 'PRESTITO RATA 3 250,00']);
  assert.ok(!docs(foot(q, '900,00', '250,00', '650,00'))[0].items.some(i => i.amount === 3250));
});
test('i totali progressivi stampati sopra quelli del mese non vincono', () => {
  const p = body(top()).gap();
  for (const [t, a, b, c] of [['PROGRESSIVI', '18.900,00', '4.437,00', '14.463,00'], ['MESE', '2.100,00', '493,00', '1.607,00']]) p.row([30, t], [120, 'TOTALE COMPETENZE'], [230, 'TOTALE TRATTENUTE'], [340, 'NETTO']).row([190, a, R], [300, b, R], [380, c, R]).gap(6);
  assert.deepEqual(nums(docs(p)[0]), [2100, 493, 1607]);
});
test('colonna ANNO prima della colonna MESE', () => {
  const p = body(top()).gap().row([200, 'ANNO', R], [300, 'MESE', R]);
  for (const [t, a, m] of [['IMPONIBILE FISCALE', '17.163,00', '1.907,00'], ['TOTALE COMPETENZE', '18.900,00', '2.100,00'], ['TOTALE TRATTENUTE', '4.437,00', '493,00'], ['NETTO IN BUSTA', '14.463,00', '1.607,00'], ['RETRIBUZIONE UTILE TFR', '18.900,00', '2.100,00'], ['QUOTA TFR', '1.305,50', '145,06']]) p.row([30, t], [200, a, R], [300, m, R]);
  const [d] = docs(p);
  assert.deepEqual([nums(d), d.bases.fiscale.v, d.tfr.quota.v], [[2100, 493, 1607], 1907, 145.06]);
});
test('riquadro dei progressivi: niente imponibili né quota TFR del mese', () => {
  const p = foot(body(top()), '2.100,00', '493,00', '1.607,00').gap(10).row([30, 'DATI PROGRESSIVI']);
  p.row([30, 'IMP. FISCALE'], [150, 'IMP. PREVIDENZIALE'], [300, 'QUOTA TFR'], [400, 'IRPEF NETTA']).row([90, '17.163,00', R], [220, '18.900,00', R], [350, '1.305,50', R], [460, '2.700,00', R]);
  const [d] = docs(p);
  assert.deepEqual([d.bases.fiscale, d.bases.inps, d.tfr.quota], [undefined, undefined, undefined]);
});
for (const [per, extra] of [['dal 01/03/2026 al 31/03/2026', 'Data pagamento 13 aprile 2026'], ['01.03.2026-31.03.2026', 'Pagato il 14 marzo 2026'], ['MARZO 2026', 'Bonifico del 14 aprile 2026'], ['2026/03', 'Milano, 10 aprile 2026']]) {
  test(`periodo «${per}» con «${extra}»`, () => {
    const { period } = docs(foot(body(top(1, per)), '2.100,00', '493,00', '1.607,00').row([30, extra]))[0];
    assert.deepEqual([period.month, period.year, period.kind], [3, 2026, 'mensile']);
  });
}
test('13ª e 14ª restano riconosciute', () => {
  for (const [per, k] of [['13MA 2025', 'mensile'], ['13^ DICEMBRE 2025', 'tredicesima'], ['14MA GIUGNO 2026', 'quattordicesima'], ['TREDICESIMA DICEMBRE 2025', 'tredicesima']]) if (k !== 'mensile') assert.equal(docs(foot(body(top(1, per)), '2.100,00', '493,00', '1.607,00'))[0].period.kind, k, per);
});
test('numeri e percentuali nella descrizione non diventano ore', () => {
  const p = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [330, '168,00', R], [420, '12,50000', R], [480, '2.100,00', R]).row([80, 'STRAORDINARIO 25 %'], [330, '10,00', R], [420, '15,62500', R], [480, '156,25', R]).row([80, 'STRAORD. MAGG. 50,00 %'], [330, '8,00', R], [420, '18,75000', R], [480, '150,00', R]).row([80, 'IRPEF'], [560, '300,00', R]);
  const { buckets: b } = docs(foot(p, '2.406,25', '300,00', '2.106,25'))[0];
  assert.deepEqual([b.straordinariOre, b.straordinariOreEuro, b.straordinariOreParziali], [18, 306.25, false]);
});
test('trattenute col segno meno nella loro colonna', () => {
  const p = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00-', R]).row([80, 'IRPEF'], [560, '300,00-', R]).row([80, 'CONGUAGLIO IRPEF'], [560, '50,00', R]);
  const [d] = docs(foot(p, '2.100,00', '443,00-', '1.657,00'));
  assert.deepEqual([nums(d), d.buckets.inps, d.buckets.irpef, d.confidence], [[2100, 443, 1657], 193, 250, 1]);
});
test('un rimborso 730 può rendere negativo il totale trattenute', () => {
  const p = body(top(1, 'LUGLIO 2026')).row([80, 'RIMBORSO IRPEF DA 730'], [560, '-900,00', R]);
  const [d] = docs(foot(p, '2.100,00', '-407,00', '2.507,00'));
  assert.deepEqual([nums(d), d.confidence], [[2100, -407, 2507], 1]);
  assert.doesNotThrow(() => split(d));
});
test('ferie: RES. PREC. è il riporto, non il saldo', () => {
  const p = foot(body(top()), '2.100,00', '493,00', '1.607,00').gap(10).row([100, 'RES. PREC.'], [180, 'MATURATO'], [260, 'GODUTO'], [340, 'SALDO']).row([30, 'FERIE'], [140, '12,00', R], [215, '6,50', R], [290, '3,00', R], [365, '15,50', R]);
  const [l] = docs(p)[0].leave;
  assert.deepEqual([l.prev.v, l.accrued.v, l.used.v, l.balance.v, l.balance.ok], [12, 6.5, 3, 15.5, true]);
});
test('due cedolini dello stesso mese con il solo netto restano due', () => {
  const one = (n, name, a, i, r, t) => head(top(n, 'MARZO 2026', name)).row([80, 'RETRIBUZIONE ORDINARIA'], [480, a, R]).row([80, 'CONTRIBUTO IVS'], [560, i, R]).row([80, 'IRPEF'], [560, r, R]).gap().row([450, 'NETTO A PAGARE'], [560, t, R]);
  const l = docs(one(1, 'ROSSI MARIO', '2.100,00', '193,00', '300,00', '1.607,00'), one(2, 'BIANCHI LUCA', '3.000,00', '275,70', '600,00', '2.124,30'));
  assert.deepEqual(l.map(d => d.totals.netto.v), [1607, 2124.3]);
});
test('la seconda pagina senza intestazione continua la tabella', () => {
  const p = head(top()).row([30, '001'], [80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]);
  const q = new Page(2).row([30, 'ROSSI MARIO'], [400, 'MARZO 2026']).gap(12).row([30, '800'], [80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([30, '900'], [80, 'IRPEF'], [560, '300,00', R]);
  const [d, ...rest] = docs(p, foot(q, '2.100,00', '493,00', '1.607,00'));
  assert.deepEqual([rest.length, d.items.length, d.confidence], [0, 3, 1]);
});
test('etichette stampate sotto i valori', () => {
  const p = body(top()).gap().row([100, '2.100,00', R], [250, '493,00', R], [550, '1.607,00', R]).row([30, 'TOTALE COMPETENZE'], [180, 'TOTALE TRATTENUTE'], [480, 'NETTO A PAGARE']).gap(6).row([100, '145,06', R], [250, '2.100,00', R], [550, '12.340,00', R]).row([30, 'QUOTA TFR'], [180, 'RETRIBUZIONE UTILE TFR'], [480, 'FONDO TFR']);
  const [d] = docs(p);
  assert.deepEqual([nums(d), d.tfr.quota.v, d.tfr.fondo.v], [[2100, 493, 1607], 145.06, 12340]);
});
test('voci detassate e TFR pagato nella colonna giusta', () => {
  for (const [s, side, cat] of [['PREMIO DI RISULTATO DETASSATO', 'comp', 'premi.risultato'], ['STRAORDINARIO DETASSATO', 'comp', 'straordinari.straordinario'], ['IMPOSTA SOSTITUTIVA 5%', 'tratt', 'imposte.sostitutiva'], ['T.F.R. LORDO', 'comp', 'tfr.liquidato'], ['PIGN.TO PRESSO TERZI', 'tratt', 'trattenute.pignoramento'], ['CONTRIBUTO AZIENDA FONDO PENSIONE', undefined, 'previdenza_complementare.ditta']]) assert.equal(classify(s, side), cat, s);
});
test('una pagina fittissima viene rifiutata subito', () => {
  const tokens = Array.from({ length: 30000 }, (_, i) => ({ text: 'parola', x: (i % 100) * 6, y: Math.floor(i / 100) * 3, w: 5, h: 2, base: Math.floor(i / 100) * 3 + 2, fs: 2, ang: 0 })), t = Date.now();
  assert.equal(analyze([{ n: 1, width: 595, height: 842, source: 'pdf', tokens }]).rejected.kind, 'fitto');
  assert.ok(Date.now() - t < 500);
});

// ——— Seconda revisione: buste comuni che le regole qui sopra avevano cominciato a leggere male ———
const std = (label = 'NETTO A PAGARE', n = 1) => foot(body(top(n)), '2.100,00', '493,00', '1.607,00', label);
const intro = (...rows) => { const p = new Page(1).row([30, 'ALFA SRL'], ...rows[0]); for (const r of rows.slice(1)) p.row(...r); return p.row([30, 'COGNOME E NOME'], [200, 'ROSSI MARIO']).gap(12); };
const std2 = p => foot(body(p), '2.100,00', '493,00', '1.607,00');
const box = (label, value, x = 30) => [[x, label], [x + 170, value, R]];

test('netto diviso fra due conti: resta il netto intero', () => {
  const a = std().row([250, 'BONIFICO BANCA ALFA'], [420, '1.000,00', R], [450, 'NETTO ACCREDITATO'], [560, '607,00', R]);
  const b = std().gap(12).row([30, 'IBAN IT00A 1'], [250, 'BANCA ALFA'], [420, '1.000,00', R]).row([30, 'BANCA BETA'], [250, 'NETTO ACCREDITATO'], [420, '607,00', R]);
  for (const p of [a, b]) { const [d] = docs(p); assert.deepEqual([nums(d), d.items.length, d.confidence], [[2100, 493, 1607], 3, 1]); }
});
test('arrotondamento fra netto e netto a pagare: spiegato, senza avviso', () => {
  for (const [arr, net] of [['0,27', '1.607,00'], ['0,73-', '1.606,00']]) {
    const p = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '300,27', R]);
    const [d] = docs(foot(p, '2.100,00', '493,27', '1.606,73', 'NETTO').row([250, 'ARROTONDAMENTO'], [420, arr, R], [450, 'NETTO A PAGARE'], [560, net, R]));
    assert.deepEqual([d.totals.netto.v, d.totals.arrotondamento, d.warnings], [arr === '0,27' ? 1607 : 1606, arr === '0,27' ? 0.27 : -0.73, []]);
  }
});
test('somme aggiunte dopo il primo netto', () => {
  const [d] = docs(std('NETTO').row([250, 'CREDITO 730'], [420, '500,00', R], [450, 'NETTO A PAGARE'], [560, '2.107,00', R]));
  assert.deepEqual([nums(d), d.warnings], [[2600, 493, 2107], []]);
});
test('i rimborsi nella colonna trattenute restano rimborsi', () => {
  const boxes = p => p.gap().row([30, 'TOTALE CONTRIBUTI'], [150, 'IRPEF NETTA']).row([90, '193,00', R], [190, '300,00', R]);
  const a = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([80, 'RIMBORSO IRPEF DA 730'], [560, '-900,00', R]);
  const [d] = docs(foot(boxes(a), '2.100,00', '-407,00', '2.507,00'));
  assert.deepEqual([nums(d), d.items.find(i => /730/.test(i.desc)).amount], [[2100, -407, 2507], -900]);
  const b = head(top()).row([80, 'GRATIFICA'], [480, '500,00', R]).row([80, 'IRPEF'], [560, '-250,00', R]);
  const [e] = docs(foot(b, '500,00', '-250,00', '750,00'));
  assert.deepEqual([nums(e), e.items[1].amount], [[500, -250, 750], -250]);
});
test('un netto parziale con riporto non spezza il cedolino', () => {
  const p = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([80, 'A RIPORTARE'], [480, '2.100,00', R]).gap().row([450, 'NETTO A PAGARE'], [560, '2.100,00', R]);
  const q = head(top(2)).row([80, 'RIPORTO'], [480, '2.100,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '300,00', R]);
  const l = docs(p, foot(q, '2.100,00', '493,00', '1.607,00'));
  assert.deepEqual([l.length, nums(l[0])], [1, [2100, 493, 1607]]);
  const z = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).gap().row([450, 'NETTO A PAGARE'], [560, '0,00', R]);
  const w = head(top(2)).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '300,00', R]);
  assert.equal(docs(z, foot(w, '2.100,00', '493,00', '1.607,00')).length, 1);
});
test('un elenco di prestiti in seconda pagina non aggiunge trattenute', () => {
  const q = new Page(2).row([30, 'ROSSI MARIO'], [400, 'MARZO 2026']).gap(12).row([80, 'PRESTITO RESIDUO'], [560, '3.000,00', R]).row([80, 'CESSIONE QUINTO'], [560, '250,00', R]);
  const [d] = docs(std(), q);
  assert.deepEqual([d.items.filter(i => i.side === 'tratt').length, d.confidence], [2, 1]);
});
test('una frase dentro la tabella non è una nuova intestazione', () => {
  for (const s of ['ASSEGNI NUCLEO FAMILIARE E TRATTENUTE SINDACALI', 'LE RETRIBUZIONI E LE RITENUTE SONO CALCOLATE SECONDO IL CCNL']) {
    const p = body(top()).row([80, s]).row([80, 'ADDIZIONALE REGIONALE'], [560, '30,00', R]).row([80, 'TRATT. SINDACALE'], [560, '10,00', R]);
    const [d] = docs(foot(p, '2.100,00', '533,00', '1.567,00'));
    assert.deepEqual([d.items.length, d.confidence], [5, 1], s);
  }
});
test('codici e rate accanto agli importi non diventano migliaia', () => {
  const p = head(top()).row([80, 'RETRIBUZIONE'], [480, '800,00', R]).row([80, 'CONTRIBUTO IVS'], [520, '9'], [560, '173,52', R]).row([80, 'IRPEF'], [560, '26,48', R]);
  assert.equal(docs(foot(p, '800,00', '200,00', '600,00'))[0].items[1].amount, 173.52);
  const q = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2 500,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '229,75', R]).row([80, 'IRPEF'], [560, '400,00', R]).row([80, 'CESSIONE QUINTO STIPENDIO'], [560, 'RATA 12 250,00', R]);
  const [d] = docs(foot(q, '2 500,00', '879,75', '1 620,25'));
  assert.deepEqual([nums(d), d.items.at(-1).amount], [[2500, 879.75, 1620.25], 250]);
});
test('ferie e permessi in riquadri affiancati: il residuo resta residuo', () => {
  const G = ['MATURATO', 'GODUTO', 'RESIDUO'], xs = [80, 150, 220, 300, 370, 440];
  const p = std().gap(10).row([120, 'FERIE'], [320, 'PERMESSI ROL']).row(...xs.map((x, i) => [x, G[i % 3]])).row(...['6,50', '5,00', '12,00', '4,00', '2,00', '20,00'].map((v, i) => [xs[i] + 28, v, R]));
  assert.deepEqual(docs(p)[0].leave.map(l => [l.kind, l.prev?.v, l.balance.v, l.balance.how]), [['ferie', undefined, 12, 'letto'], ['rol', undefined, 20, 'letto']]);
});
test('un 13 o un 14 vicino al mese non fa una mensilità aggiuntiva', () => {
  for (const p of [intro([], [[30, 'VIA ROMA 14'], [120, 'MARZO 2026']]), intro([[380, 'N. MENSILITA 14']], [[380, 'MARZO 2026']]), intro([[300, 'FILIALE 13'], [380, 'MARZO 2026']])]) assert.equal(docs(std2(p))[0].period.kind, 'mensile');
});
test('il periodo delle presenze non vince sul mese di paga', () => {
  const a = intro([[380, 'MESE RETRIBUITO'], [470, '03/2026']], [[30, 'PERIODO PRESENZE DAL 01/02/2026 AL 28/02/2026']]);
  const b = intro([[380, 'CEDOLINO PAGA MARZO 2026']], [[30, 'PERIODO PRESENZE'], [120, 'DAL 01/02/2026 AL 28/02/2026']]);
  const c = intro([[380, 'MESE RETRIBUITO'], [470, '03/2026']], [[30, 'PERIODO COMPORTO DAL 15/03/2026 AL 14/04/2026']]);
  for (const p of [a, b, c]) assert.equal(docs(std2(p))[0].period.month, 3);
});
test('i totali subito sotto il riquadro MESE / ANNO sono del mese', () => {
  const p = body(top()).gap().row([30, 'DATI FISCALI'], [200, 'MESE'], [300, 'ANNO']).row([30, 'IMPONIBILE FISCALE'], [216, '1.907,00', R], [316, '17.163,00', R]).row([30, 'IRPEF NETTA'], [216, '300,00', R], [316, '2.700,00', R]);
  const [d] = docs(foot(p, '2.100,00', '493,00', '1.607,00'));
  assert.deepEqual([nums(d), d.totals.netto.how, d.bases.fiscale.v], [[2100, 493, 1607], 'letto', 1907]);
});
test('«CEDOLINO N. 3 MARZO 2026» è un mese, non una data', () => {
  const one = (n, s) => { const p = new Page(n).row([30, 'ALFA SRL'], [380, s]).row([30, 'COGNOME E NOME'], [200, 'ROSSI MARIO']).gap(12); return std2(p); };
  assert.deepEqual(docs(one(1, 'CEDOLINO N. 3 MARZO 2026'), one(2, 'CEDOLINO N. 4 APRILE 2026')).map(d => d.period.month), [3, 4]);
});
test('nei mesi di assenza il TFR sulla paga piena si legge', () => {
  const p = head(top()).row([80, 'CONGEDO PARENTALE 30%'], [480, '1.200,00', R]).row([80, 'IRPEF'], [560, '120,00', R]);
  const [d] = docs(foot(p, '1.200,00', '120,00', '1.080,00').gap(10).row(...box('RETRIBUZIONE UTILE TFR', '4.000,00')).row(...box('QUOTA TFR', '276,30')));
  assert.deepEqual([d.tfr.utile?.v, d.tfr.quota?.v], [4000, 276.3]);
});
test('totale imponibile da solo e riquadro progressivo a sinistra', () => {
  const [d] = docs(std().gap(10).row(...box('TOTALE IMPONIBILE INPS', '2.100,00')).row(...box('TOTALE IMPONIBILE FISCALE', '1.907,00')));
  assert.deepEqual([d.bases.inps?.v, d.bases.fiscale?.v], [2100, 1907]);
  const [e] = docs(std().gap(10).row([30, 'IMPIEGATO PROGRAMMATORE']).row(...box('IMPONIBILE INPS', '2.100,00')).row(...box('IMPONIBILE FISCALE', '1.907,00')));
  assert.deepEqual([e.bases.inps?.v, e.bases.fiscale?.v], [2100, 1907]);
});
test('restituire un prestito è una trattenuta anche con una sola colonna importi', () => {
  for (const [s, cat] of [['RIMBORSO PRESTITO', 'trattenute.prestito'], ['RESTITUZIONE BONUS IRPEF', 'bonus_fiscali.recupero'], ['RESTITUZIONE ANTICIPO', 'trattenute.acconto']]) {
    const p = top().row([30, 'COD'], [80, 'DESCRIZIONE'], [300, 'QUANTITA'], [380, 'BASE'], [480, 'IMPORTO', R]);
    for (const [t, a] of [['RETRIBUZIONE ORDINARIA', '2.100,00'], ['CONTRIBUTO IVS', '193,00'], ['IRPEF', '300,00'], [s, '100,00']]) p.row([80, t], [480, a, R]);
    const [d] = docs(foot(p, '2.100,00', '593,00', '1.507,00')), i = d.items.at(-1);
    assert.deepEqual([i.side, i.cat, d.confidence], ['tratt', cat, 1], s);
  }
});
test('IRPEF divisa fra riga del mese e conguaglio', () => {
  const p = head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '50,00', R]).row([80, 'CONGUAGLIO IRPEF'], [560, '250,00', R]);
  const [d] = docs(foot(p, '2.100,00', '493,00', '1.607,00').gap(10).row(...box('IRPEF LORDA', '500,00')).row(...box('DETRAZIONI', '200,00')).row(...box('IRPEF NETTA', '300,00')));
  assert.deepEqual([d.bases.irpefLorda.v, d.bases.detrazioni.v, d.bases.irpefNetta.v], [500, 200, 300]);
});

// ——— Terza revisione ———
test('un acconto fra il netto e il netto a pagare si toglie sempre', () => {
  for (const l of ['ACCONTO', 'ACCONTO CONTANTI', 'ACCONTO BONIFICO', 'ACCONTO GIA EROGATO', 'TRATT. ACCONTO']) assert.deepEqual(nums(docs(std('NETTO').row([250, l], [420, '500,00', R], [450, 'NETTO A PAGARE'], [560, '1.107,00', R]))[0]), [2100, 993, 1107], l);
  const p = std('NETTO').row([250, 'ACCONTO'], [420, '300,00', R]).row([250, 'CESSIONE QUINTO'], [420, '200,00', R], [450, 'NETTO A PAGARE'], [560, '1.107,00', R]);
  assert.deepEqual(nums(docs(p)[0]), [2100, 993, 1107]);
});
test('intestazioni di due parole', () => {
  for (const [a, b] of [['IMPORTO AVERE', 'IMPORTO DARE'], ['COMPENSI LORDI', 'RITENUTE'], ['ASSEGNI E INDENNITA', 'RITENUTE']]) {
    const p = top().row([30, 'COD'], [80, 'DESCRIZIONE'], [300, 'ORE/GG'], [360, 'BASE'], [480, a, R], [560, b, R]).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]);
    for (const [d, x] of [['TRATTENUTA INPS', '193,00'], ['IRPEF', '300,00'], ['MENSA', '40,00'], ['CRAL', '10,00']]) p.row([80, d], [560, x, R]);
    const [d] = docs(foot(p, '2.100,00', '543,00', '1.557,00'));
    assert.deepEqual([d.items.filter(i => i.side === 'tratt').length, d.confidence], [4, 1], a);
  }
});
test('un solo importo sopra mille, scritto con lo spazio', () => {
  const p = head(top());
  for (const [d, x, c] of [['RETRIBUZIONE ORDINARIA', '800,00', 1], ['LAVORO SUPPLEMENTARE', '300,00', 1], ['CONTRIBUTO IVS', '101,00'], ['IRPEF', '99,00']]) p.row([80, d], [c ? 480 : 560, x, R]);
  assert.deepEqual(nums(docs(foot(p, '1 100,00', '200,00', '900,00'))[0]), [1100, 200, 900]);
});
test('TFR progressivo in un mese di malattia: non è quello del mese', () => {
  const sick = () => foot(head(top()).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '1.600,00', R]).row([80, 'INDENNITA MALATTIA INPS'], [480, '500,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '300,00', R]), '2.100,00', '493,00', '1.607,00').gap(10);
  const [a] = docs(sick().row([30, 'PROGRESSIVI'], [300, 'DATI DEL MESE']).row(...box('RETRIBUZIONE UTILE TFR', '17.163,00'), ...box('RETRIBUZIONE UTILE TFR', '2.100,00', 300)).row(...box('QUOTA TFR', '1.260,83'), ...box('QUOTA TFR', '145,06', 300)));
  assert.deepEqual([a.tfr.utile.v, a.tfr.quota.v], [2100, 145.06]);
  const [b] = docs(sick().row([30, 'DATI FISCALI PROGRESSIVI']).row(...box('IMPONIBILE INPS', '17.163,00')).row(...box('RETRIBUZIONE UTILE TFR', '17.163,00')).row(...box('QUOTA TFR', '1.271,33')));
  assert.deepEqual([b.tfr.utile, b.tfr.quota, b.bases.inps], [undefined, undefined, undefined]);
});
test('riga o titolo PROGRESSIVI: valgono per tutto il riquadro', () => {
  const rows = [['IMP. INPS', '4.200,00'], ['IMP. FISCALE', '3.814,00'], ['IRPEF LORDA', '877,22'], ['IRPEF NETTA', '600,00']];
  const line = [[30, 'PROGRESSIVI']]; rows.forEach(([l, v], i) => line.push([130 + i * 105, l], [215 + i * 110, v, R]));
  const wide = std().gap(10).row([30, 'SITUAZIONE PROGRESSIVA']).row(...rows.map(([l], i) => [30 + i * 120, l])).row(...rows.map(([, v], i) => [80 + i * 120, v, R]));
  const tall = std().gap(10).row([30, 'PROGRESSIVI']); for (const r of rows) tall.row(...box(...r));
  for (const p of [std().gap(10).row(...line), wide, tall]) assert.deepEqual(Object.entries(docs(p)[0].bases).map(([k, x]) => [k, x.v]), [['irpefNetta', 300]]);
});
test('ANNO / MESE con un altro riquadro a destra', () => {
  const p = std().gap().row([30, 'DATI FISCALI'], [200, 'ANNO'], [300, 'MESE']);
  p.row([30, 'IMPONIBILE FISCALE'], [216, '3.814,00', R], [316, '1.907,00', R], [380, 'FERIE RESIDUE'], [520, '12,00', R]).row([30, 'QUOTA TFR'], [216, '290,12', R], [316, '145,06', R], [380, 'ROL RESIDUI'], [520, '20,00', R]);
  const [d] = docs(p);
  assert.deepEqual([d.bases.fiscale.v, d.tfr.quota.v], [1907, 145.06]);
});
test('mese di paga scritto solo come intervallo di date', () => {
  const range = [[330, 'PERIODO DAL 01/03/2026 AL 31/03/2026']];
  const p = head(intro(range)).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.000,00', R]).row([80, 'STRAORDINARIO MESE DI FEBBRAIO 2026'], [480, '100,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '300,00', R]);
  assert.equal(docs(foot(p, '2.100,00', '493,00', '1.607,00'))[0].period.month, 3);
  for (const s of ['RETRIBUZIONE PAGATA IL 10 APRILE 2026', 'CEDOLINO DEL 10 APRILE 2026']) assert.equal(docs(std2(intro(range, [[330, s]])))[0].period.month, 3, s);
  for (const s of ['CEDOLINO EMESSO IL 10 APRILE 2026', 'BUSTA PAGA CONSEGNATA IL 10 APRILE 2026']) assert.equal(docs(std2(intro([[330, 'MARZO 2026']], [[330, s]])))[0].period.month, 3, s);
  assert.equal(docs(std2(intro([[330, 'CEDOLINO 13A'], [430, 'DICEMBRE 2025']])))[0].period.kind, 'tredicesima');
});
test('due cedolini con «PAG. 1/2» e senza totali restano due', () => {
  const one = (n, a, i, t) => head(top(n)).row([80, 'RETRIBUZIONE'], [480, a, R]).row([80, 'IRPEF'], [560, i, R]).gap().row([450, 'NETTO A PAGARE'], [560, t, R]).row([500, 'PAG. 1/2']);
  assert.deepEqual(docs(one(1, '2.100,00', '493,00', '1.607,00'), one(2, '1.000,00', '200,00', '800,00')).map(d => d.totals.netto.v), [1607, 800]);
});

// ——— Quarta revisione ———
test('una somma già pagata non è un netto diviso su due conti', () => {
  for (const l of ['GIA CORRISPOSTO CON BONIFICO', 'CONTANTI GIA CORRISPOSTI', 'BONIFICO GIA EFFETTUATO', 'IMPORTO GIA ACCREDITATO']) assert.deepEqual(nums(docs(std('NETTO').row([250, l], [420, '500,00', R], [450, 'NETTO A PAGARE'], [560, '1.107,00', R]))[0]), [2100, 993, 1107], l);
  for (const l of ['RIMBORSO QUOTA CRAL', 'RIMBORSO RITENUTE 730']) assert.deepEqual(nums(docs(std('NETTO').row([250, l], [420, '500,00', R], [450, 'NETTO A PAGARE'], [560, '2.107,00', R]))[0]), [2600, 493, 2107], l);
});
test('riporto dei totali in seconda pagina: resta un cedolino', () => {
  const p = body(top()).gap().row([450, 'NETTO A PAGARE'], [560, '1.607,00', R]).row([500, 'PAG. 1/2']);
  const q = head(top(2)).row([80, 'RIPORTO COMPETENZE'], [480, '2.100,00', R]).row([80, 'RIPORTO TRATTENUTE'], [560, '493,00', R]).row([80, 'PREMIO PRESENZA'], [480, '100,00', R]).row([80, 'TRATT. SINDACALE'], [560, '10,00', R]);
  assert.deepEqual(docs(p, foot(q, '2.200,00', '503,00', '1.697,00')).map(nums), [[2200, 503, 1697]]);
});
test('colonne intestate «AVERE EURO» e «DARE EURO»', () => {
  const p = top().row([30, 'COD'], [80, 'DESCRIZIONE'], [300, 'ORE/GG'], [360, 'BASE'], [480, 'AVERE EURO', R], [560, 'DARE EURO', R]).row([80, 'RETRIBUZIONE ORDINARIA'], [480, '2.100,00', R]).row([80, 'CONTRIBUTO IVS'], [560, '193,00', R]).row([80, 'IRPEF'], [560, '300,00', R]);
  const [d] = docs(foot(p, '2.100,00', '493,00', '1.607,00'));
  assert.deepEqual([d.items.filter(i => i.side === 'tratt').length, d.confidence], [2, 1]);
});
test('MESE / ANNO a colonne larghe: la cella vuota del mese non prende il valore dell’anno', () => {
  const p = std().gap().row([30, 'DATI FISCALI'], [200, 'MESE'], [285, 'ANNO']);
  for (const [l, m, a] of [['IRPEF LORDA', '438,61', '877,22'], ['DETRAZIONI', '', '138,61'], ['IRPEF NETTA', '300,00', '738,61'], ['QUOTA TFR', '', '290,12']]) p.row([30, l], ...(m ? [[270, m, R]] : []), [355, a, R]);
  const [d] = docs(p);
  assert.deepEqual([d.bases.irpefNetta.v, d.bases.detrazioni, d.tfr.quota], [300, undefined, undefined]);
});
test('un riquadro del mese sotto quello dei progressivi', () => {
  for (const h of ['T.F.R. DEL MESE', 'DATI DEL MESE', 'DATI FISCALI']) {
    const p = std().gap(10).row([30, 'PROGRESSIVI']).row(...box('IMPONIBILE INPS', '17.163,00')).row(...box('IMPONIBILE FISCALE', '15.600,00')).row([30, h]).row(...box('RETRIBUZIONE UTILE TFR', '2.100,00')).row(...box('QUOTA TFR', '145,06'));
    const [d] = docs(p);
    assert.deepEqual([d.tfr.utile?.v, d.tfr.quota?.v, d.bases.inps], [2100, 145.06, undefined], h);
  }
});
test('«GIORNI PROGRESSIVI 90» è un campo, non un titolo', () => {
  const p = std().gap(10).row([30, 'GIORNI PROGRESSIVI'], [200, '90', R]).row(...box('IMPONIBILE INPS', '2.100,00')).row(...box('IMPONIBILE FISCALE', '1.907,00')).row(...box('QUOTA TFR', '145,06'));
  const [d] = docs(p);
  assert.deepEqual([d.bases.inps?.v, d.bases.fiscale?.v, d.tfr.quota?.v], [2100, 1907, 145.06]);
});
test('mese in testata accanto a parole ambigue', () => {
  for (const s of ['LIBRO UNICO DEL LAVORO - PRESENZE E RETRIBUZIONI MARZO 2026', 'RETRIBUZIONE PAGATA MARZO 2026', 'PERIODO DI RETRIBUZIONE 1-31 MARZO 2026', 'PERIODO DI COMPETENZA: 01-31 MARZO 2026']) assert.equal(docs(std2(intro([[250, s]])).gap(20).row([30, 'DA APRILE 2026 NUOVI MINIMI CONTRATTUALI']))[0].period.month, 3, s);
});
test('maternità: la coppia stampata di TFR non si spezza', () => {
  const p = head(top()).row([80, 'INDENNITA MATERNITA INPS'], [480, '280,00', R]).row([80, 'IRPEF'], [560, '28,00', R]);
  const [d] = docs(foot(p, '280,00', '28,00', '252,00').gap(10).row(...box('RETRIBUZIONE UTILE TFR', '1.400,00')).row(...box('QUOTA TFR', '96,74')));
  assert.deepEqual([d.tfr.utile.v, d.tfr.quota.v, d.tfr.quota.how], [1400, 96.74, 'letto']);
});
test('MESE / ANNO intestati a sinistra e importi a destra: il mese si legge', () => {
  const p = std().gap().row([30, 'DATI FISCALI'], [200, 'MESE'], [280, 'ANNO']);
  for (const [l, m, a] of [['IMPONIBILE FISCALE', '1.907,00', '3.814,00'], ['IRPEF LORDA', '438,61', '877,22'], ['DETRAZIONI', '138,61', '277,22'], ['IRPEF NETTA', '300,00', '600,00'], ['QUOTA TFR', '', '290,12']]) p.row([30, l], ...(m ? [[275, m, R]] : []), [355, a, R]);
  const [d] = docs(p);
  assert.deepEqual([d.bases.fiscale?.v, d.bases.irpefLorda?.v, d.bases.detrazioni?.v, d.bases.irpefNetta?.v, d.tfr.quota], [1907, 438.61, 138.61, 300, undefined]);
});
test('due copie della stessa pagina, i totali su una sola', () => {
  const p = body(top()).gap().row([450, 'NETTO A PAGARE'], [560, '1.607,00', R]);
  const l = docs(p, std('NETTO A PAGARE', 2));
  assert.deepEqual([l.length, l[0].items.length, l[0].confidence], [1, 3, 1]);
});
