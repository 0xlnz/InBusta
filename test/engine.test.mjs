// Proprietà del motore: numeri, lessico, determinismo, nessun "torna" falso, nessun crash su input rovinato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseDec, round2 } from '../src/core/numbers.js';
import { classify, CATEGORIES, RULES } from '../src/core/lexicon.js';
import { analyze, recompute } from '../src/core/analyze.js';
import { fixText } from '../src/io/ocr.js';

const demo = () => JSON.parse(fs.readFileSync(new URL('../samples/demo.json', import.meta.url))).pages
  .map(p => ({ ...p, source: 'demo', tokens: p.tokens.map(([text, x, y, w, h, base, fs]) => ({ text, x, y, w, h, base, fs, ang: 0 })) }));
// generatore pseudocasuale fisso: i test non dipendono dal caso
const rng = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('numeri italiani', () => {
  const v = s => parseDec(s)?.v ?? null;
  assert.equal(v('1.234,56'), 1234.56); assert.equal(v('17,33-'), -17.33); assert.equal(v('-17,33'), -17.33);
  assert.equal(v('****1.675,00'), 1675); assert.equal(v('(12,00)'), 12); assert.equal(v('23,000'), 23); assert.equal(v('%23,41000'), 23.41);
  assert.equal(v('168,00ORE'), 168); assert.equal(v(',50'), 0.5);
  for (const s of ['12.34', '31/12', 'L.234/2021', '1.23,4,5', '', 'ORE', '12/03/2024']) assert.equal(v(s), null, s);
  assert.equal(round2(1.005), 1.01); assert.equal(round2(-0.001), 0);
});
test('correzioni OCR prudenti', () => {
  assert.equal(fixText('1.234.56'), '1.234,56'); assert.equal(fixText('l67,9O'), '167,90'); assert.equal(fixText('SOLE'), 'SOLE'); assert.equal(fixText('L.234'), 'L.234');
});
test('lessico: tutti gli esempi e tutte le categorie', () => {
  const S = { C: 'comp', T: 'tratt', F: 'info' }, skip = new Set(['retribuzione.altri_elementi']);
  for (const [desc, cat, side] of JSON.parse(fs.readFileSync(new URL('./lexicon-examples.json', import.meta.url)))) if (!skip.has(cat)) assert.equal(classify(desc, S[side]), cat, desc);
  for (const [cat] of RULES) assert.ok(CATEGORIES[cat], cat);
});
test('stesso input, stesso output', () => assert.deepEqual(analyze(demo()), analyze(demo())));
test('l’ordine dei token non conta', () => {
  const r = rng(7), p = demo(); for (const x of p) x.tokens.sort(() => r() - 0.5);
  assert.deepEqual(analyze(p).docs.map(d => d.totals.netto.v), analyze(demo()).docs.map(d => d.totals.netto.v));
});
test('piccoli spostamenti non cambiano i totali', () => {
  const r = rng(11), p = demo().slice(0, 4);
  const want = analyze(demo().slice(0, 4)).docs.map(d => [d.totals.competenze.v, d.totals.netto.v]);
  for (const x of p) for (const t of x.tokens) { t.x += (r() - 0.5) * 0.8; }
  assert.deepEqual(analyze(p).docs.map(d => [d.totals.competenze.v, d.totals.netto.v]), want);
});
test('se un totale è alterato, il controllo non dice mai che tutto torna', () => {
  const base = analyze(demo().slice(0, 1)).docs[0];
  for (const k of ['competenze', 'trattenute', 'netto']) {
    const p = demo().slice(0, 1), ref = base.totals[k].ref;
    const t = p[0].tokens.find(t => Math.abs(t.x - ref.x) < 1 && Math.abs(t.y - ref.y) < 1);
    t.text = '9.876,54';
    const d = analyze(p).docs[0];
    assert.ok(!d || d.checks.some(c => c.level === 'warn') || d.checks.find(c => c.id === 'netto').level !== 'ok', k);
  }
});
test('input rovinato: mai eccezioni, mai NaN', () => {
  const r = rng(3);
  for (let i = 0; i < 40; i++) {
    const p = demo().slice(i % 13, i % 13 + 1);
    for (const x of p) x.tokens = x.tokens.filter(() => r() > 0.15).map(t => (r() < 0.05 ? { ...t, text: ['—', '1.2.3,4', '((', '<b>x</b>', 'TOTALE', '0,00', '99999999999,99'][Math.floor(r() * 7)] } : t));
    const out = analyze(p);
    assert.ok(out.docs.length || out.rejected);
    assert.doesNotMatch(JSON.stringify(out, (k, v) => (Number.isNaN(v) || v === Infinity ? 'NAN!' : v)), /NAN!/);
  }
  for (const pages of [[], [{ n: 1, width: 595, height: 842, tokens: [], source: 'pdf' }]]) assert.equal(analyze(pages).docs.length, 0);
});
test('recompute è idempotente', () => { const d = analyze(demo().slice(0, 1)).docs[0]; assert.deepEqual(recompute(d), d); });
