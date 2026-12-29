import test from 'node:test';
import assert from 'node:assert/strict';
import { TAX, SOURCES, SIM_ASSUMPTIONS, annualInps, annualTax, employerCost, irpefLorda, marginalRate, paramsFor, projectTfr, round2, simulate, euro, perc } from '../src/core/tax.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b}`);

test('vettori di prova: lorda, detrazione, netta, bonus', () => {
  // anno, reddito, lorda, detrazione, ulteriore, somma, TI, netta. Le detrazioni di riferimento non troncano il
  // rapporto a 4 decimali (art. 13 c. 6 TUIR): la differenza massima è 1.910 × 0,0001 = 0,19.
  const V = `2023 8000 1840 1880 0 0 0 0|2023 12000 2760 1880 0 0 1200 880|2023 18000 4200 2825.38 0 0 0 1374.62|2023 25000 5950 2184.62 0 0 0 3765.38
2023 30000 7400 1801.36 0 0 0 5598.64|2023 36000 9500 1215.45 0 0 0 8284.55|2023 45000 12650 434.09 0 0 0 12215.91|2023 52000 15260 0 0 0 0 15260|2023 60000 18700 0 0 0 0 18700
2024 8000 1840 1955 0 0 0 0|2024 12000 2760 1955 0 0 1200 805|2024 18000 4140 2825.38 0 0 0 1314.62|2024 25000 5750 2184.62 0 0 0 3565.38
2024 30000 7140 1801.36 0 0 0 5338.64|2024 36000 9240 1215.45 0 0 0 8024.55|2024 45000 12390 434.09 0 0 0 11955.91|2024 60000 18440 0 0 0 0 18440
2025 8000 1840 1955 0 568 0 0|2025 12000 2760 1955 0 636 1200 805|2025 18000 4140 2825.38 0 864 0 1314.62|2025 25000 5750 2184.62 1000 0 0 2565.38
2025 30000 7140 1801.36 1000 0 0 4338.64|2025 36000 9240 1215.45 500 0 0 7524.55|2025 45000 12390 434.09 0 0 0 11955.91|2025 52000 15000 0 0 0 0 15000
2026 8000 1840 1955 0 568 0 0|2026 12000 2760 1955 0 636 1200 805|2026 18000 4140 2825.38 0 864 0 1314.62|2026 25000 5750 2184.62 1000 0 0 2565.38
2026 30000 7100 1801.36 1000 0 0 4298.64|2026 36000 9080 1215.45 500 0 0 7364.55|2026 45000 12050 434.09 0 0 0 11615.91|2026 52000 14560 0 0 0 0 14560|2026 60000 18000 0 0 0 0 18000`;
  for (const r of V.split(/[|\n]/)) {
    const [year, imponibile, lorda, det, ult, som, ti, netta] = r.split(' ').map(Number);
    const t = annualTax({ year, imponibile });
    assert.equal(t.lorda, lorda, r);
    near(t.detrazione, det, 0.2, r); near(t.netta, netta, 0.2, r);
    assert.equal(t.ulteriore, ult, r); assert.equal(t.sommaIntegrativa, som, r); assert.equal(t.trattamentoIntegrativo, ti, r);
  }
});

test('rapporto della detrazione troncato a quattro decimali', () => {
  // (28.000 − 18.000) / 13.000 = 0,76923 → 0,7692; 1.910 + 1.190 × 0,7692 = 2.825,348
  assert.equal(annualTax({ year: 2026, imponibile: 18000 }).detrazione, 2825.35);
  // (50.000 − 36.000) / 22.000 = 0,63636 → 0,6363; 1.910 × 0,6363 = 1.215,333
  assert.equal(annualTax({ year: 2026, imponibile: 36000 }).detrazione, 1215.33);
});

test('bordi: 15.000, 20.000, 25.000, 32.000, 35.000, 40.000, 50.000', () => {
  const t = (x, y = 2026) => annualTax({ year: y, imponibile: x });
  assert.equal(t(15000).detrazione, 1955);
  assert.equal(t(15000).trattamentoIntegrativo, 1200);
  near(t(15000.01).detrazione, 3099.88, 0.01);
  assert.equal(t(15000.01).trattamentoIntegrativo, 0);
  assert.equal(t(20000).sommaIntegrativa, 960);
  assert.equal(t(20000).ulteriore, 0);
  assert.equal(t(20000.01).sommaIntegrativa, 0);
  assert.equal(t(20000.01).ulteriore, 1000);
  assert.equal(round2(t(25000.01).detrazione - t(25000).detrazione), 65);
  assert.equal(t(32000).ulteriore, 1000);
  assert.equal(t(40000).ulteriore, 0);
  near(t(35000).detrazione - t(35000.01).detrazione, 65, 0.2);
  assert.equal(t(50000).detrazione, 0);
  assert.equal(t(0).netta, 0);
  assert.equal(t(0).sommaIntegrativa, 0);
  assert.equal(t(-5).lorda, 0);
  assert.equal(t(15000, 2024).sommaIntegrativa, 0);
});

test('trattamento integrativo: soglia di capienza e detrazioni superiori all\'imposta', () => {
  assert.equal(annualTax({ year: 2026, imponibile: 8173 }).trattamentoIntegrativo, 0);
  assert.equal(annualTax({ year: 2026, imponibile: 8175 }).trattamentoIntegrativo, 1200);
  assert.equal(annualTax({ year: 2023, imponibile: 8173 }).trattamentoIntegrativo, 0);
  assert.equal(annualTax({ year: 2023, imponibile: 8175 }).trattamentoIntegrativo, 1200);
  const f = annualTax({ year: 2026, imponibile: 18000, altreDetrazioni: 1500 }); // 2.825,35 + 1.500 − 4.140
  assert.equal(f.trattamentoIntegrativo, 185.35);
  assert.equal(f.netta, 0);
  assert.equal(annualTax({ year: 2026, imponibile: 18000, altreDetrazioni: 9000 }).trattamentoIntegrativo, 1200);
});

test('giorni: ragguaglio, minimo, 65 euro interi, fascia della somma sul reddito annualizzato', () => {
  const m = annualTax({ year: 2026, imponibile: 6000, giorni: 100 }); // 1.955 × 100/365 = 535,62 → minimo 690
  assert.equal(m.detrazione, 690);
  assert.equal(annualTax({ year: 2026, imponibile: 6000, giorni: 100, determinato: true }).detrazione, 1380);
  assert.equal(m.sommaIntegrativa, 288); // annualizzato 21.900 → 4,8% di 6.000
  assert.equal(m.trattamentoIntegrativo, round2(1200 * 100 / 365));
  assert.equal(annualTax({ year: 2026, imponibile: 26000, giorni: 73 }).detrazione, round2((1910 + 1190 * 0.1538) * 0.2) + 65);
  assert.equal(annualTax({ year: 2026, imponibile: 26000, giorni: 73 }).ulteriore, 200);
  const z = annualTax({ year: 2026, imponibile: 1000, giorni: 0 });
  assert.equal(z.detrazione + z.sommaIntegrativa + z.trattamentoIntegrativo, 0);
});

test('parametri: anni fuori elenco dichiarati, fonti presenti', () => {
  assert.equal(paramsFor(2026).approx, false);
  const f = paramsFor(2027);
  assert.deepEqual([f.approx, f.usato, f.year], [true, 2026, 2027]);
  assert.match(f.nota, /2027.*2026/);
  assert.equal(paramsFor(2019).usato, 2023);
  assert.equal(paramsFor(null).approx, true);
  assert.ok(!(2027 in TAX));
  assert.ok(SOURCES.every((s) => s.id && s.label && s.norm));
  for (const p of annualTax({ year: 2026, imponibile: 25000 }).passi) assert.ok(p.label && p.formula && Number.isFinite(p.value));
});

test('INPS: 1% oltre la fascia e massimale', () => {
  assert.deepEqual(annualInps({ year: 2026, lordo: 30000, inpsRate: 0.0919 }), { ordinari: 2757, aggiuntivo: 0, totale: 2757 });
  assert.equal(annualInps({ year: 2026, lordo: 60000, inpsRate: 9.19 }).aggiuntivo, 37.76); // (60.000 − 56.224) × 1%
  const alto = annualInps({ year: 2026, lordo: 150000, inpsRate: 0.0949 });
  assert.equal(alto.ordinari, round2(122295 * 0.0949 + (150000 - 122295) * 0.003));
  assert.equal(alto.aggiuntivo, round2((122295 - 56224) * 0.01));
  assert.ok(annualInps({ year: 2026, lordo: 150000, inpsRate: 0.0949, massimale: false }).totale > alto.totale);
});

test('aliquota marginale: calcolo a mano', () => {
  // 30.000: 33% + 1.910/22.000 = 41,68% sull'imponibile; con 9,19% INPS: 0,0919 + 0,9081 × 0,41682
  near(marginalRate({ year: 2026, imponibile: 30000, inpsRate: 0.0919 }).effettiva, 0.4704, 0.0005);
  // 36.000: si aggiunge l'ulteriore detrazione che cala, 1.000/8.000 = 12,5%
  near(marginalRate({ year: 2026, imponibile: 36000, inpsRate: 0 }).effettiva, 0.5418, 0.0005);
  assert.equal(marginalRate({ year: 2026, imponibile: 28000 }).irpef, 0.33);
  assert.equal(marginalRate({ year: 2026, imponibile: 27999 }).irpef, 0.23);
  near(marginalRate({ year: 2026, imponibile: 70000, inpsRate: 0.0919 }).effettiva, 0.1019 + 0.8981 * 0.43, 0.0005);
  for (let x = 0; x < 80000; x += 137) for (const year of [2023, 2024, 2025, 2026]) {
    const m = marginalRate({ year, imponibile: x, inpsRate: 9.19 });
    assert.ok(m.effettiva > 0 && m.effettiva < 0.62, `${year} ${x} ${m.effettiva}`);
  }
  assert.equal(marginalRate({ year: 2026, imponibile: 19900 }).scalino.soglia, 20000);
});

test('simulatore: aumento, verificato a mano', () => {
  const s = simulate({ year: 2026, ral: 30000, inpsRate: 0.0919, addizionaliRate: 0 }, { ralDelta: 1000 });
  // INPS 2.757,00 → 2.848,90; imponibile 27.243,00 → 28.151,10
  assert.equal(s.before.inps, 2757); assert.equal(s.after.inps, 2848.9);
  assert.equal(s.before.imponibile, 27243); assert.equal(s.after.imponibile, 28151.1);
  // prima: 6.265,89 − (1.910 + 1.190 × 0,0582 + 65) − 1.000 = 3.221,63
  assert.equal(s.before.irpef, round2(6265.89 - round2(1910 + 1190 * 0.0582 + 65) - 1000));
  // dopo: 6.440 + 151,10 × 33% − (1.910 × 0,9931 + 65) − 1.000
  assert.equal(s.after.irpef, round2(6489.86 - round2(1910 * 0.9931 + 65) - 1000));
  assert.equal(s.deltaNettoAnno, round2(1000 - 91.9 - (s.after.irpef - s.before.irpef)));
  assert.equal(s.deltaNettoMese, round2(s.deltaNettoAnno / 12));
});

test('simulatore: straordinari, fondo pensione e limite deducibile', () => {
  const b = { year: 2026, monthlyInps: 2000, months: 13, inpsRate: 9.49, addizionaliRate: 2 };
  const st = simulate(b, { straordinari: { ore: 10, tariffaOraria: 15 } });
  assert.equal(st.steps.find((x) => x.label === 'Straordinario lordo').value, 150);
  assert.ok(st.deltaNettoAnno > 0 && st.deltaNettoAnno < 150);
  const f = simulate(b, { fondoPensione: { percent: 2 } });
  assert.equal(f.steps.find((x) => /fondo/.test(x.label)).value, -520);
  assert.ok(f.deltaNettoAnno < 0 && f.deltaNettoAnno > -520);
  const oltre = simulate({ ...b, ral: 80000 }, { fondoPensione: { percent: 10 } }); // 8.000 versati, 5.300 dedotti
  assert.equal(round2(oltre.before.imponibile - oltre.after.imponibile), 5300);
  assert.ok(oltre.assumptions.some((x) => /limite deducibile/.test(x)));
  // con i versamenti attuali e del datore già pari al limite, il nuovo versamento non riduce l'imponibile
  const pieno = simulate({ ...b, ral: 80000, fondoAttuale: 3000, fondoDatore: 2300 }, { fondoPensione: { percent: 1 } });
  assert.equal(pieno.before.imponibile, pieno.after.imponibile);
});

test('simulatore: i passi sommano sempre alla differenza, che è netto dopo meno netto prima', () => {
  let seme = 7; const caso = () => (seme = seme * 48271 % 2147483647) / 2147483647;
  for (let k = 0; k < 3000; k++) {
    const s = simulate({ year: 2023 + k % 4, ral: 3000 + caso() * 140000, inpsRate: 0.05 + caso() * 0.05, addizionaliRate: caso() * 0.03, fondoAttuale: caso() * 3000 },
      { ralDelta: (caso() - 0.3) * 9000, straordinari: { ore: caso() * 100, tariffaOraria: caso() * 40 }, fondoPensione: { percent: caso() * 10 } });
    assert.equal(round2(s.steps.reduce((a, x) => a + x.value, 0)), s.deltaNettoAnno);
    near(s.after.netto - s.before.netto, s.deltaNettoAnno, 0.005);
  }
  assert.equal(simulate({ year: 2026, inpsRate: 0.09 }, {}), null);
  assert.equal(simulate({ year: 2026, ral: 20000 }, {}), null);
  const fermo = simulate({ year: 2026, ral: 20000, inpsRate: 0.09 }, {});
  assert.deepEqual([fermo.deltaNettoAnno, fermo.steps], [0, []]);
  assert.ok(SIM_ASSUMPTIONS.length > 5 && simulate({ year: 2027, ral: 20000, inpsRate: 0.09 }).assumptions[0].includes('2027'));
});

test('TFR: rivalutazione al netto del 17%', () => {
  const t = projectTfr({ fondo: 10000, quotaAnnua: 2000, anni: 2, inflazione: 0.02 }); // (1,5% + 1,5%) × 0,83 = 2,49%
  assert.deepEqual(t.map((x) => [x.anno, x.saldo]), [[0, 10000], [1, 12249], [2, 14554]]);
  assert.deepEqual(projectTfr({ fondo: 10000, quotaAnnua: 2000, anni: 2, inflazione: 2 }), t);
  assert.equal(projectTfr({ fondo: 0, quotaAnnua: 1000, anni: 20, inflazione: 0 }).at(-1).anno, 20);
});

test('costo azienda: stima dichiarata', () => {
  const c = employerCost({ competenze: 2000, tfr: 138.15 });
  assert.equal(c.totale, 2718.15);
  assert.ok(c.stima && c.min < c.totale && c.totale < c.max && c.ipotesi.length >= 3);
  assert.equal(employerCost({ competenze: 2000 }).tfr, 138.15);
  assert.equal(employerCost({ competenze: null }), null);
});

test('formati e arrotondamento', () => {
  assert.equal(euro(-1234567.5), '\u22121.234.567,50\u00a0€');
  assert.equal(perc(0.0919), '9,19%'); assert.equal(perc(0.1), '10%'); assert.equal(perc(0.2, 0), '20%');
  assert.equal(round2(1.005), 1.01); assert.equal(Object.is(round2(-0.001), 0), true);
  assert.equal(irpefLorda(2026, 28000.01), 6440);
});
