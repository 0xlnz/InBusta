import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOverrides, emptyOverrides, setField, setItem, addItem, countOverrides, balance } from '../src/ui/edit.js';
import { parseNum, eur, kindOf } from '../src/ui/format.js';
import { split, travel, sentence } from '../src/ui/derive.js';

const L = v => ({ v, how: 'letto', ref: { page: 1, x: 0, y: 0, w: 1, h: 1 } });
const doc = () => ({
  period: { month: 3, year: 2026, kind: 'mensile', label: 'Marzo 2026' },
  totals: { competenze: L(2100), trattenute: L(600), netto: L(1500) }, bases: {}, tfr: {}, leave: [{ kind: 'ferie', label: 'Ferie', unit: 'ore', balance: L(10) }],
  items: [
    { id: 'a', desc: 'Retribuzione', amount: 2000, side: 'comp', cat: 'retribuzione.base', group: 'base', qty: 168, unit: 'ore' },
    { id: 'b', desc: 'Straordinario 25%', amount: 100, side: 'comp', cat: 'straordinari.straordinario', group: 'straordinari', qty: 5, unit: 'ore' },
    { id: 'c', desc: 'IVS', amount: 200, side: 'tratt', cat: 'contributi.ivs', group: 'contributi' },
    { id: 'd', desc: 'IRPEF', amount: 400, side: 'tratt', cat: 'imposte.irpef', group: 'imposte' }],
  buckets: { comp: { base: 2000, straordinari: 100 }, tratt: { contributi: 200, imposte: 400 }, irpef: 400, addizionali: 0, sostitutiva: 0, inps: 200, straordinariOre: 5, straordinariEuro: 100, trasferteEsenti: 0, trasferteImponibili: 0, unexplainedComp: 0, unexplainedTratt: 0 },
  checks: [], warnings: [],
});

test('senza correzioni restituisce lo stesso oggetto', () => { const p = doc(); assert.equal(applyOverrides(p, emptyOverrides()), p); });
test('un campo corretto è manuale, ricorda il valore letto e non tocca l’originale', () => {
  const p = doc(), o = setField(emptyOverrides(), 'totals.netto', 1490, 1500), q = applyOverrides(p, o);
  assert.deepEqual([q.totals.netto.v, q.totals.netto.how, q.totals.netto.letto], [1490, 'manuale', 1500]);
  assert.equal(p.totals.netto.v, 1500); assert.equal(balance(q).ok, false); assert.ok(q.checks.some(c => c.level === 'warn'));
});
test('rimettere il valore letto toglie la correzione', () => { let o = setField(emptyOverrides(), 'totals.netto', 1, 1500); o = setField(o, 'totals.netto', 1500, 1500); assert.equal(countOverrides(o), 0); });
test('i saldi ferie dentro un elenco si correggono senza cambiare l’originale', () => {
  const p = doc(), q = applyOverrides(p, setField(emptyOverrides(), 'leave.0.balance', 12, 10));
  assert.ok(Array.isArray(q.leave)); assert.equal(q.leave[0].balance.v, 12); assert.equal(p.leave[0].balance.v, 10);
});
test('cambiare importo e colonna sposta i gruppi', () => {
  const p = doc(); let o = setItem(emptyOverrides(), 'b', { amount: 80 }, p.items[1]);
  let q = applyOverrides(p, o); assert.equal(q.buckets.comp.straordinari, 80); assert.equal(q.buckets.straordinariEuro, 80); assert.equal(q.buckets.unexplainedComp, 20);
  o = setItem(o, 'b', { removed: true }, p.items[1]); q = applyOverrides(p, o); assert.equal(q.buckets.comp.straordinari, undefined); assert.equal(q.buckets.straordinariOre, 0); assert.equal(q.items.length, 3);
  assert.equal(p.items.length, 4);
});
test('aggiungere una voce', () => {
  const p = doc(), q = applyOverrides(p, addItem(emptyOverrides(), { id: 'x', desc: 'Premio', amount: 50, side: 'comp', cat: 'premi.bonus', group: 'premi' }));
  assert.equal(q.buckets.comp.premi, 50); assert.equal(q.buckets.unexplainedComp, -50);
});
test('un totale calcolato segue gli altri due', () => {
  const p = doc(); p.totals.trattenute = { v: 600, how: 'calcolato' };
  assert.equal(applyOverrides(p, setField(emptyOverrides(), 'totals.netto', 1400, 1500)).totals.trattenute.v, 700);
});
test('un totale mancante si ricava quando gli altri due ci sono', () => {
  const p = doc(); delete p.totals.netto; delete p.totals.trattenute;
  const q = applyOverrides(p, setField(emptyOverrides(), 'totals.netto', 1500)); assert.equal(q.totals.trattenute.v, 600); assert.equal(q.totals.trattenute.how, 'calcolato');
});
test('usa la ricostruzione del motore quando c’è', async () => {
  const { recompute } = await import('../src/core/analyze.js'), p = doc();
  const q = applyOverrides(p, setItem(emptyOverrides(), 'c', { amount: 210 }, p.items[2]), recompute);
  assert.equal(q.buckets.tratt.contributi, 210); assert.equal(q.corrected, 1);
});
test('un percorso ostile non tocca i prototipi', () => { applyOverrides(doc(), { ...emptyOverrides(), fields: { '__proto__.polluted': 1 } }); assert.equal({}.polluted, undefined); });
test('numeri scritti all’italiana e all’inglese', () => {
  for (const [s, v] of [['1.234,56', 1234.56], ['1234,5', 1234.5], ['1234.56', 1234.56], ['1.234', 1234], ['€ 12', 12], ['12,50-', -12.5], ['-3', -3], ['', null], ['abc', null], ['1,2,3', null], ['.', null]]) assert.equal(parseNum(s), v, s);
  assert.equal(eur(-1234.5), '\u22121.234,50\u00a0€');
});
test('le imposte restituite non entrano nella ciambella', () => {
  const p = doc(); p.buckets.tratt.imposte = -50; p.totals.netto = L(1950);
  const s = split(p); assert.equal(s.back.length, 1); assert.ok(s.segs.every(x => x.value > 0)); assert.equal(s.whole, 2150);
});
test('i totali mancanti non diventano zeri', () => { const p = doc(); delete p.totals.netto; assert.equal(split(p), null); assert.equal(sentence(p).length, 1); });
test('i giorni di trasferta non si sommano tra parte esente e tassata', () => {
  const p = doc(); p.items.push({ id: 't1', desc: 'Trasferta esente', group: 'trasferte', side: 'comp', cat: 'trasferte.indennita', unit: 'giorni', qty: 3, amount: 100 }, { id: 't2', desc: 'Trasferta imponibile', group: 'trasferte', side: 'comp', cat: 'trasferte.imponibile', unit: 'giorni', qty: 3, amount: 10 });
  assert.equal(travel(p).giorni, 3);
});
test('un cedolino di sola tredicesima si riconosce', () => { const p = doc(); p.period.kind = 'aggiuntivo'; p.items = [{ side: 'comp', amount: 10, cat: 'mensilita.tredicesima' }]; assert.equal(kindOf(p), 'tredicesima'); });
