import test from 'node:test';
import assert from 'node:assert/strict';
import { insights, compare, yearView, RULE_IDS } from '../src/core/insights.js';
import { GLOSSARY, explain, searchGlossary } from '../src/core/glossary.js';
import { CATEGORIES } from '../src/core/lexicon.js';

const r2 = (n) => Math.round(n * 100) / 100;
const L = (v, how = 'letto') => ({ v, how, ref: { page: 1, x: 1, y: 2, w: 3, h: 4 } });
const I = (cat, side, amount, extra = {}) => ({ id: cat, code: '', desc: CATEGORIES[cat].label, qty: null, unit: null, base: null, amount, side, cat, group: side === 'info' ? 'info' : CATEGORIES[cat].group, ref: { page: 1, x: 0, y: 0, w: 1, h: 1 }, ...extra });

/** Cedolino coerente costruito dalle voci. */
function doc(items, { month = 5, year = 2026, kind = 'mensile', bases = {}, tfr = {}, leave = [], arr = 0, ...altro } = {}) {
  const S = (f) => r2(items.filter(f).reduce((s, i) => s + i.amount, 0));
  const g = (side) => { const o = {}; for (const i of items) if (i.side === side) o[i.group] = r2((o[i.group] ?? 0) + i.amount); return o; };
  const C = S((i) => i.side === 'comp'), T = S((i) => i.side === 'tratt'), comp = g('comp'), tratt = g('tratt');
  const ore = items.filter((i) => i.group === 'straordinari' && i.unit === 'ore');
  return {
    id: `t-${year}-${month}-${kind}`, period: { month, year, kind, label: `${month}/${year}` }, person: {}, company: {},
    totals: { competenze: L(C), trattenute: L(T), netto: L(r2(C - T + arr)), arrotondamento: arr }, bases, tfr, leave, payElements: [], items, checks: [], warnings: [], confidence: 1,
    buckets: {
      comp, tratt, irpef: S((i) => i.side === 'tratt' && i.cat === 'imposte.irpef'), addizionali: S((i) => i.side === 'tratt' && /addizional/.test(i.cat)), sostitutiva: 0, inps: tratt.contributi ?? 0,
      straordinariOre: ore.length ? ore.reduce((s, i) => s + i.qty, 0) : null, straordinariEuro: comp.straordinari ?? 0,
      trasferteEsenti: S((i) => i.side === 'comp' && /^trasferte\.(indennita|rimborso)/.test(i.cat)), trasferteImponibili: 0, unexplainedComp: 0, unexplainedTratt: 0,
    }, ...altro,
  };
}
const normale = (o = {}, extra = []) => doc([
  I('retribuzione.base', 'comp', 2000, { qty: 160, unit: 'ore', base: 12.5 }), I('contributi.ivs', 'tratt', 189.8, { base: 2000, desc: 'Contributo IVS 9,49%' }),
  I('imposte.irpef', 'tratt', 180), I('imposte.addizionale_regionale', 'tratt', 25), ...extra,
], { bases: { inps: L(2000), fiscale: L(1810.2), irpefLorda: L(416.35), detrazioni: L(236.35), irpefNetta: L(180) }, tfr: { utile: L(2000), quota: L(138.15) }, ...o });
const ids = (l) => l.map((i) => i.id);
const get = (l, id) => l.find((i) => i.id === id);

test('cedolino normale: nessun avviso, forma del contratto', () => {
  const l = insights(normale());
  assert.ok(l.length >= 6);
  assert.equal(l.filter((i) => i.tone === 'warn').length, 0, JSON.stringify(l.filter((i) => i.tone === 'warn')));
  for (const i of l) { assert.ok(i.id && i.title && i.body && ['good', 'warn', 'info'].includes(i.tone)); assert.doesNotMatch(i.title + i.body, /NaN|undefined|null|Infinity|\u2014/); }
  assert.match(get(l, 'inps-aliquota').title, /9,49%/);
  assert.equal(get(l, 'tfr-quota').tone, 'good');
  assert.match(get(l, 'netto-orario').title, /10,03/); // 1.605,20 ÷ 160
  assert.match(get(l, 'quota-tasse').title, /19,7%/); // (189,80 + 205) ÷ 2.000
  assert.match(get(l, 'giorno-tasse').title, /Dal 7 maggio/); // 19,74% × 31 = 6,1
  assert.ok(RULE_IDS.length >= 18);
  assert.equal(new Set(RULE_IDS).size, RULE_IDS.length);
});

test('documenti incompleti: nessun crash e nessun dato inventato', () => {
  for (const p of [null, {}, { items: [] }, { totals: {} }, { period: {}, totals: { netto: { v: null } }, bases: {}, tfr: {}, leave: [{}], items: [{ cat: 'ferie' }, null] }]) {
    assert.deepEqual(insights(p, [null, {}]), []);
  }
  // si toglie un pezzo alla volta: mai errori, mai testi rotti
  const pieno = normale({ leave: [{ kind: 'ferie', label: 'Ferie', unit: 'ore', balance: L(200) }] }, Object.keys(CATEGORIES).map((c) => I(c, CATEGORIES[c].side === 'colonna' ? 'tratt' : CATEGORIES[c].side, 10, { qty: 2, unit: 'giorni', base: 5 })));
  const togli = (o, via) => { const c = structuredClone(o); let x = c; for (const k of via.slice(0, -1)) x = x?.[k]; if (x) delete x[via.at(-1)]; return c; };
  const vie = [];
  for (const [k, v] of Object.entries(pieno)) { vie.push([k]); if (v && typeof v === 'object') for (const j of Object.keys(v)) { vie.push([k, j]); if (v[j] && typeof v[j] === 'object') for (const h of Object.keys(v[j])) vie.push([k, j, h]); } }
  for (const via of vie) for (const i of insights(togli(pieno, via))) assert.doesNotMatch(i.title + i.body, /NaN|undefined|null|Infinity/, `${via} ${i.id}`);
});

test('totali che non tornano', () => {
  const p = normale(); p.totals.netto = L(1500);
  assert.equal(insights(p)[0].id, 'totali');
  const q = normale({ checks: [{ id: 'netto', level: 'warn', title: 'Il netto non torna', detail: 'x' }] });
  assert.match(insights(q)[0].body, /Il netto non torna/);
  assert.equal(get(insights(normale({ arr: 0.31 })), 'totali'), undefined);
});

test('situazioni insolite ma legittime non diventano errori', () => {
  const conAliquota = (a) => { const p = normale(); p.items[1].amount = r2(2000 * a); return insights(p); };
  for (const a of [0.0584, 0.0936, 0.0946, 0.0976, 0.0219, 0.02, 0.11]) assert.ok(!ids(conAliquota(a).filter((i) => i.tone === 'warn')).includes('inps-aliquota'), String(a));
  // colf senza IRPEF
  const colf = doc([I('retribuzione.base', 'comp', 900), I('contributi.domestico', 'tratt', 25)], { bases: { fiscale: L(875) } });
  const l = insights(colf);
  assert.ok(ids(l).includes('colf'));
  assert.equal(l.filter((i) => i.tone === 'warn').length, 0);
  // tredicesima senza detrazioni
  const t = doc([I('mensilita.tredicesima', 'comp', 2000), I('contributi.ivs', 'tratt', 183.8), I('imposte.irpef', 'tratt', 417.73)], { month: 12, kind: 'tredicesima', bases: { inps: L(2000), fiscale: L(1816.2), irpefLorda: L(417.73), detrazioni: L(0), irpefNetta: L(417.73) } });
  const m = insights(t);
  assert.ok(ids(m).includes('mensilita-netto'));
  assert.ok(!ids(m).includes('detrazioni-assenti'));
  assert.equal(m.filter((i) => i.tone === 'warn').length, 0);
  // conguaglio di dicembre
  const d = insights(normale({ month: 12 }, [I('imposte.conguaglio', 'comp', 120)]));
  assert.match(get(d, 'conguaglio').title, /restituisce 120,00/);
});

test('detrazioni: servono valori letti, non mancanti', () => {
  const senza = normale(); delete senza.bases.detrazioni; delete senza.bases.irpefNetta;
  assert.equal(get(insights(senza), 'detrazioni-assenti'), undefined);
  const zero = normale({ bases: { inps: L(2000), fiscale: L(1810.2), irpefLorda: L(416.35), detrazioni: L(0), irpefNetta: L(416.35) } });
  assert.equal(get(insights(zero), 'detrazioni-assenti').tone, 'warn');
});

test('trasferte: limite al giorno, solo con i giorni noti', () => {
  const con = (amount, x = {}) => get(insights(normale({}, [I('trasferte.indennita', 'comp', amount, { qty: 5, unit: 'giorni', ...x })])), 'trasferte-limite');
  assert.equal(con(232.4).tone, 'good');
  assert.equal(con(300).tone, 'info');
  assert.equal(con(300, { desc: 'Trasferta Italia' }).tone, 'warn');
  assert.equal(con(300, { desc: 'Trasferta estero' }).tone, 'good');
  assert.equal(con(450).tone, 'warn');
  assert.equal(con(450, { unit: null }), undefined);
});

test('bonus e reddito annuo ipotetico', () => {
  const ti = (f) => insights(normale({ bases: { inps: L(2000), fiscale: L(f) } }, [I('bonus_fiscali.trattamento_integrativo', 'comp', 100)]));
  assert.ok(ids(ti(1000)).includes('trattamento-integrativo') && !ids(ti(1000)).includes('bonus-soglia'));
  assert.equal(get(ti(2500), 'bonus-soglia').tone, 'warn');
  const som = insights(normale({ bases: { fiscale: L(1810.2) } }, [I('bonus_fiscali.somma_l207', 'comp', 60)]));
  assert.equal(get(som, 'bonus-soglia').tone, 'warn');
  assert.ok(!ids(insights(normale({ year: 2024 }, [I('bonus_fiscali.somma_l207', 'comp', 60)]))).includes('somma-integrativa'));
});

test('ferie: oltre quattro settimane, negative, unità sconosciuta', () => {
  const f = (v, unit) => get(insights(normale({ leave: [{ kind: 'ferie', label: 'Ferie', unit, balance: L(v) }] })), 'ferie-saldo');
  assert.equal(f(150, 'ore'), undefined);
  assert.equal(f(180, 'ore').tone, 'info');
  assert.equal(f(260, 'ore').tone, 'warn');
  assert.equal(f(22, 'giorni').tone, 'info');
  assert.match(f(-8, 'ore').title, /più ferie/);
  assert.equal(f(180, null), undefined);
});

test('straordinari: tariffa e totale annuo senza contare due volte lo stesso mese', () => {
  const s = (month, ore) => normale({ month }, [I('straordinari.straordinario', 'comp', ore * 15.625, { qty: ore, unit: 'ore', base: 15.625 })]);
  const a = s(1, 90), b = s(2, 90), c = s(3, 90);
  assert.match(get(insights(a), 'straordinario-tariffa').title, /25%/);
  assert.equal(get(insights(a, [a, structuredClone(a), b]), 'straordinario-anno').title.startsWith('180'), true);
  assert.equal(get(insights(a, [b, c]), 'straordinario-anno').tone, 'warn');
  const solo = normale({}, [I('straordinari.straordinario', 'comp', 25, { qty: 8, unit: 'ore' })]);
  assert.match(get(insights(solo), 'straordinario-tariffa').body, /solo la maggiorazione/);
});

test('altre regole con soglia', () => {
  const con = (cat, side, v, x, o) => insights(normale(o, [I(cat, side, v, x)]));
  assert.equal(get(con('trattenute.cessione_quinto', 'tratt', 250), 'cessione-quinto').tone, 'good');
  assert.equal(get(con('trattenute.cessione_quinto', 'tratt', 450), 'cessione-quinto').tone, 'warn');
  assert.equal(get(con('benefit.fringe', 'info', 1200), 'fringe-soglia').tone, 'warn');
  assert.equal(get(con('benefit.fringe', 'info', 300), 'fringe-soglia').tone, 'info');
  assert.equal(get(con('previdenza_complementare.dipendente', 'tratt', 40), 'fondo-pensione').tone, 'info');
  assert.equal(get(con('previdenza_complementare.dipendente', 'tratt', 500), 'fondo-pensione').tone, 'warn');
  assert.match(get(con('benefit.buoni_pasto', 'info', 160, { qty: 20, base: 8 }), 'buoni-pasto').body, /cartacei/);
  assert.match(get(con('trattenute.acconto', 'tratt', 300), 'acconto').title, /300,00/);
  const pdr = insights(normale({}, [I('premi.risultato', 'comp', 1000), I('imposte.sostitutiva', 'tratt', 9.05)]));
  assert.match(get(pdr, 'premio-risultato').title, /1%/);
  assert.ok(ids(con('straordinari.notturno', 'comp', 50)).includes('sostitutiva-notte'));
  assert.ok(!ids(con('straordinari.notturno', 'comp', 50, {}, { year: 2025 })).includes('sostitutiva-notte'));
});

test('ordine: prima gli avvisi', () => {
  const l = insights(normale({ leave: [{ kind: 'ferie', unit: 'ore', balance: L(300) }] }, [I('trattenute.cessione_quinto', 'tratt', 600)]));
  const t = l.map((i) => i.tone);
  assert.deepEqual(t, [...t].sort((a, b) => 'warn info good'.indexOf(a) - 'warn info good'.indexOf(b)));
  assert.equal(t[0], 'warn');
});

test('confronto: somma esatta, voci abbinate, segni', () => {
  const a = normale({ month: 4 }, [I('straordinari.straordinario', 'comp', 100, { qty: 8, unit: 'ore', desc: 'STRAORDINARIO 25% APRILE 2026' }), I('imposte.addizionale_comunale', 'tratt', 10, { desc: 'Add. comunale rata 4/11' })]);
  const b = normale({ month: 5, arr: 0.4 }, [I('straordinari.straordinario', 'comp', 150, { qty: 12, unit: 'ore', desc: 'STRAORDINARIO 25% MAGGIO 2026' }), I('imposte.addizionale_comunale', 'tratt', 12, { desc: 'Add. comunale rata 5/11' }), I('trattenute.multe_danni', 'tratt', 7)]);
  const c = compare(a, b);
  assert.equal(c.deltaNetto, 41.4);
  assert.deepEqual(c.steps.map((s) => s.delta), [50, -7, -2, 0.4]);
  assert.match(c.steps[0].detail, /da 8 a 12 ore/);
  assert.equal(c.steps[0].label, 'Straordinario 25% maggio 2026');
  assert.deepEqual(compare(b, a).steps.map((s) => s.delta), [-50, 7, 2, -0.4]);
  assert.deepEqual(compare(a, a), { deltaNetto: 0, steps: [] });
  assert.deepEqual(compare(a, {}), { deltaNetto: null, steps: [] });
  const buco = normale(); buco.totals.netto = L(1700);
  assert.equal(compare(normale(), buco).steps.at(-1).label, 'Altro');
});

test('confronto: somma esatta anche con dati casuali', () => {
  let s = 3; const x = () => (s = s * 48271 % 2147483647) / 2147483647, cats = Object.keys(CATEGORIES);
  const caso = () => doc(Array.from({ length: 25 }, () => I(cats[Math.floor(x() * cats.length)], ['comp', 'tratt', 'info'][Math.floor(x() * 3)], r2((x() - 0.2) * 1500), { desc: `Voce ${Math.floor(x() * 9)}` })), { arr: r2(x()) });
  for (let k = 0; k < 300; k++) {
    const a = caso(), b = caso(); if (k % 3 === 0) b.totals.netto.v = r2(b.totals.netto.v + 13.37);
    const c = compare(a, b);
    assert.equal(r2(c.steps.reduce((t, i) => t + i.delta, 0)) + 0, c.deltaNetto + 0);
  }
});

test('vista anno: ordine, somme, medie, mesi mancanti, doppioni', () => {
  const a = normale({ month: 1 }), b = normale({ month: 2 }, [I('straordinari.straordinario', 'comp', 100, { qty: 8, unit: 'ore' })]), d = normale({ month: 4 });
  delete d.tfr.quota;
  const tred = doc([I('mensilita.tredicesima', 'comp', 2000)], { month: 12, kind: 'tredicesima' });
  const y = yearView([tred, d, b, a, structuredClone(a)]);
  assert.deepEqual(y.months.map((m) => m.month), [1, 2, 4, 12]);
  assert.equal(y.duplicates, 1);
  assert.deepEqual(y.missing, [{ year: 2026, month: 3 }]);
  assert.equal(y.totals.competenze, 8100);
  assert.equal(y.totals.straordinariOre, 8);
  assert.deepEqual([y.totals.tfr, y.counts.tfr], [276.3, 2]);
  assert.equal(y.average.mesi, 3);
  assert.equal(y.average.competenze, 2033.33);
  assert.equal(y.average.tariffaStraordinario, 12.5);
  assert.equal(y.best.month, 2);
  assert.equal(y.totals.premi, null);
  const vuota = yearView([]);
  assert.deepEqual([vuota.months, vuota.totals.netto, vuota.best], [[], null, null]);
  yearView([{}, null]);
});

test('dizionario: copre tutte le categorie, testi in ordine', () => {
  assert.ok(GLOSSARY.length >= 70);
  assert.equal(new Set(GLOSSARY.map((g) => g.id)).size, GLOSSARY.length);
  const coperte = new Set(GLOSSARY.flatMap((g) => g.cats));
  assert.deepEqual(Object.keys(CATEGORIES).filter((c) => !coperte.has(c)), []);
  assert.deepEqual([...coperte].filter((c) => !(c in CATEGORIES)), []);
  for (const g of GLOSSARY) {
    const frasi = g.long.split(/[.!?](?:\s|$)/).filter(Boolean).length;
    assert.ok(frasi >= 2 && frasi <= 4, `${g.id}: ${frasi} frasi`);
    assert.ok(g.short.length < 140 && g.short.endsWith('.'), g.id);
    assert.doesNotMatch(g.term + g.short + g.long, /\u2014|\b(?:e|a|u|perche|piu|puo|cosi|gia)'(?=\s)/, g.id);
  }
});

test('dizionario: spiegazione per categoria, poi per parole', () => {
  assert.equal(explain({ cat: 'imposte.detrazioni', desc: 'Detr. lavoro dip.' }).id, 'detrazioni');
  assert.equal(explain({ cat: 'imposte.detrazioni', desc: 'Ulteriore detr. L.207/24' }).id, 'ulteriore-detrazione');
  assert.equal(explain({ cat: 'trattenute.varie', desc: 'Pignoramento presso terzi' }).id, 'pignoramento');
  assert.equal(explain({ cat: 'trattenute.varie', desc: 'Codice 88' }).id, 'trattenute-varie');
  assert.equal(explain({ desc: 'TREDICESIMA' }).id, 'tredicesima');
  assert.equal(explain({ cat: 'inesistente', desc: 'xyz' }), null);
  assert.equal(explain(null), null);
  for (const cat of Object.keys(CATEGORIES)) assert.ok(explain({ cat, desc: '' })?.short, cat);
  assert.equal(searchGlossary('contributo 1%')[0].id, 'ivs-1');
});
