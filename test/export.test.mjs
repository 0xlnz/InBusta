import test from 'node:test';
import assert from 'node:assert/strict';
import { toCSV, toJSON, cellaTesto, CSV_COLUMNS } from '../src/core/export.js';

const ref = { page: 2, x: 1, y: 1, w: 1, h: 1 };
const doc = {
  id: 'c0', period: { month: 3, year: 2026, label: 'Marzo 2026', kind: 'mensile' },
  person: { nome: { v: 'Esempio Giulia', ref }, cf: { v: 'XXXXXX00X00X000X', ref }, matricola: { v: '0042', ref }, livello: { v: 'C2', ref } }, company: { nome: { v: 'Azienda', ref }, cf: { v: '00000000000', ref } },
  totals: { competenze: { v: 1234.5, how: 'letto', ref }, netto: { v: 1000, how: 'manuale' }, trattenute: { v: null, how: 'letto' } }, bases: {}, tfr: {},
  leave: [{ kind: 'ferie', label: 'Ferie', unit: 'ore', balance: { v: 12.345, how: 'letto', ref } }],
  items: [
    { id: 'a', code: '0001', desc: '=HYPERLINK("http://x";"y")', qty: 12.5, unit: 'ore', base: 9.87654, amount: 1234.5, side: 'comp', cat: 'retribuzione.base', ref },
    { id: 'b', code: '-1+1', desc: 'Storno; con "virgolette"\ne a capo', qty: null, unit: null, base: null, amount: -20, side: 'tratt', cat: 'trattenute.varie', ref },
  ],
};
/** Lettore CSV minimo per controllare il giro completo. */
function leggi(csv) {
  const out = [[]]; let c = '', q = false;
  for (let i = 0; i < csv.length; i++) {
    const x = csv[i];
    if (q) { if (x === '"' && csv[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; }
    else if (x === '"') q = true; else if (x === ';') { out.at(-1).push(c); c = ''; }
    else if (x === '\r' && csv[i + 1] === '\n') { out.at(-1).push(c); c = ''; out.push([]); i++; } else c += x;
  }
  out.pop();
  return out;
}

test('CSV: BOM, colonne regolari, virgola decimale, celle vuote per i dati mancanti', () => {
  const csv = toCSV([doc]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const r = leggi(csv.slice(1));
  assert.ok(r.every((x) => x.length === CSV_COLUMNS.length));
  const col = (n) => CSV_COLUMNS.indexOf(n);
  assert.equal(r[1][col('Importo')], '1234,50');
  assert.equal(r[1][col('Quantità')], '12,5');
  assert.equal(r[1][col('Base')], '9,87654');
  assert.equal(r[2][col('Importo')], '-20,00');
  assert.equal(r[2][col('Quantità')], '');
  assert.ok(!r.some((x) => x[col('Descrizione')] === 'Totale trattenute'));
  assert.equal(r.find((x) => x[col('Descrizione')] === 'Netto')[col('Origine')], 'corretto a mano');
  assert.equal(r.at(-1)[col('Quantità')], '12,345');
});

test('CSV: le formule diventano testo', () => {
  const r = leggi(toCSV([doc]).slice(1));
  assert.equal(r[1][6], '\'=HYPERLINK("http://x";"y")');
  assert.equal(r[2][5], "'-1+1");
  assert.equal(r[2][6], 'Storno; con "virgolette"\ne a capo');
  for (const t of ['=1', '+1', '-1', '@A1', '\t=1', '\r=1', '\n=1', ' =1', '\u00a0=1', '\ufeff=1', '＝1', '＋1', '－1', '＠1', '\u0000=1']) assert.match(cellaTesto(t), /^"?'/, JSON.stringify(t));
  assert.equal(cellaTesto('Paga base'), 'Paga base');
  assert.equal(cellaTesto(null), '');
});

test('dati personali fuori dalle esportazioni, salvo richiesta', () => {
  assert.doesNotMatch(toCSV([doc]), /Giulia|XXXXXX00/);
  const j = JSON.parse(toJSON([doc]));
  assert.doesNotMatch(JSON.stringify(j), /Giulia|XXXXXX00|0042|00000000000/);
  assert.equal(j.cedolini[0].person.livello.v, 'C2');
  assert.equal(j.cedolini[0].items.length, 2);
  assert.match(toJSON([doc], { personali: true }), /Giulia/);
  assert.ok(doc.person.nome, 'l\'originale non cambia');
});

test('casi vuoti e risultato ripetibile', () => {
  assert.equal(leggi(toCSV([]).slice(1)).length, 1);
  assert.equal(leggi(toCSV([{}, null]).slice(1)).length, 1);
  assert.deepEqual(JSON.parse(toJSON()).cedolini, []);
  assert.equal(toCSV([doc]), toCSV([doc]));
});

test('il JSON senza dati personali non nomina il datore né la data di assunzione', () => {
  const p = { person: { assunzione: { v: '01/02/2020' }, livello: { v: 'C2' } }, company: { nome: { v: 'BIANCHI ADA' } } }, t = toJSON([p]);
  assert.ok(!/BIANCHI|2020/.test(t) && /C2/.test(t));
});
