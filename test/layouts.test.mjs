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
