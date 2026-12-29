// Difetti trovati in revisione: ognuno resta coperto da un controllo sul PDF che lo mostrava.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPages } from '../tools/fixtures/compare.mjs';
import { analyze } from '../src/core/analyze.js';
import { insights, samePerson, groupPeople } from '../src/core/insights.js';
import { overtime, simBase } from '../src/ui/derive.js';
import { employerCost } from '../src/core/tax.js';

const read = async id => analyze(await openPages(`pdf/${id}.pdf`)).docs;

test('una cella vuota di TFR a fondi o Rivalutazione non prende il numero di un’altra riga', async () => {
  for (const id of ['02-zucchetti-esse-glifi-ott2025', '14-zucchetti-dic2025-conguaglio', '15-zucchetti-trasferte-straord-apr2026', '17-zucchetti-tre-mesi-2026']) for (const d of await read(id)) {
    assert.equal(d.tfr.aFondo, undefined, id); if (d.tfr.rivalutazione) assert.notEqual(d.tfr.rivalutazione.v, d.tfr.utile.v, id);
  }
});
test('la tariffa degli straordinari esclude le maggiorazioni su ore ordinarie', async () => {
  for (const [id, rate] of [['18-lul-neutra-sostitutive-mag2026', 17.84], ['11-generico-apprendista-set2025', 8.59], ['08-adp-storico-nov2025', 19.18], ['02-zucchetti-esse-glifi-ott2025', 10.94]]) assert.equal(overtime((await read(id))[0]).rate, rate, id);
});
test('persone diverse non si sommano', async () => {
  const [colf] = await read('10-colf-giu2026'), [dir] = await read('12-generico-dirigente-lug2026');
  assert.equal(samePerson(colf, dir), false); assert.equal(groupPeople([colf, dir, colf]).length, 2);
  assert.deepEqual(insights(colf, [dir]), insights(colf)); assert.ok(!insights(colf).some(i => i.id === 'fringe-soglia'));
  assert.equal(simBase(colf).domestico, true); assert.ok(Math.abs(simBase(dir).inpsRate - 0.0919) < 0.0005);
});
test('il costo per l’azienda usa l’aliquota dell’apprendistato', () => {
  const c = employerCost({ competenze: 1203.03, base: 1203.03, tfr: 83.09, apprendista: true });
  assert.equal(c.totale, 1425.79);
});
