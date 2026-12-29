// Parametri fiscali e contributivi, calcolo annuo e simulatore. Funzioni pure, nessuna dipendenza.
// Solo legge in vigore. Le frazioni sono decimali (0.0919 = 9,19%).

/** Arrotonda ai centesimi, con metà lontano dallo zero. */
export function round2(n) {
  if (!Number.isFinite(n)) return n;
  const s = n < 0 ? -1 : 1;
  const r = Math.round((Math.abs(n) + 1e-9) * 100) / 100;
  return r === 0 ? 0 : s * r;
}

/** 1.234,56 € con spazio non separabile e segno meno tipografico, come nell'interfaccia. */
export function euro(n) {
  const v = round2(n);
  const [i, d] = Math.abs(v).toFixed(2).split('.');
  return `${v < 0 ? '\u2212' : ''}${i.replace(/\B(?=(\d{3})+$)/g, '.')},${d}\u00a0€`;
}
/** Frazione in percentuale italiana: 0.0919 → 9,19%. */
export function perc(f, d = 2) {
  const t = Math.abs(f * 100).toFixed(d);
  return `${f < 0 && Number(t) ? '\u2212' : ''}${(t.includes('.') ? t.replace(/\.?0+$/, '') : t).replace('.', ',')}%`;
}

// ---------------------------------------------------------------- parametri comuni a più anni

// Art. 13, c. 1, 1.1 e 6, TUIR (DPR 917/1986). `base` è l'importo fino a 15.000 euro:
// 1.880 fino al 2023; 1.955 dal 2024 (D.Lgs. 216/2023 art. 1 c. 2, poi L. 207/2024 art. 1 c. 2).
const detrazioneLavoro = (base) => ({
  base, minimo: 690, minimoDeterminato: 1380,
  soglia1: 15000, soglia2: 28000, soglia3: 50000,
  fissa: 1910, variabile: 1190,
  extra: 65, extraDa: 25000, extraA: 35000,
});

// DL 3/2020 art. 1; dal 2024 la detrazione di confronto è ridotta di 75 euro (D.Lgs. 216/2023, poi L. 207/2024 art. 1 c. 3).
const integrativo = (riduzione) => ({ massimo: 1200, soglia1: 15000, soglia2: 28000, riduzione });

// L. 207/2024 art. 1: c. 4 (somma che non concorre al reddito), c. 6 (ulteriore detrazione), c. 7 (recupero in 10 rate oltre 60 euro).
const CUNEO = {
  somma: { limite: 20000, fasce: [{ fino: 8500, aliquota: 0.071 }, { fino: 15000, aliquota: 0.053 }, { fino: Infinity, aliquota: 0.048 }] },
  ulteriore: { da: 20000, piena: 32000, zero: 40000, importo: 1000 },
};

// D.Lgs. 216/2023 art. 1 (2024), reso stabile da L. 207/2024 art. 1 c. 2 (2025).
const SCAGLIONI_2024 = [{ fino: 28000, aliquota: 0.23 }, { fino: 50000, aliquota: 0.35 }, { fino: Infinity, aliquota: 0.43 }];

// Art. 51 c. 5 TUIR: quota esente al giorno per trasferte fuori dal comune della sede di lavoro.
const TRASFERTE = { italia: 46.48, estero: 77.47, italiaRidotta1: 30.99, esteroRidotta1: 51.65, italiaRidotta2: 15.49, esteroRidotta2: 25.82 };

/** Parametri per anno di pagamento. */
export const TAX = {
  2023: {
    scaglioni: [{ fino: 15000, aliquota: 0.23 }, { fino: 28000, aliquota: 0.25 }, { fino: 50000, aliquota: 0.35 }, { fino: Infinity, aliquota: 0.43 }], // art. 11 TUIR, L. 234/2021
    detrazione: detrazioneLavoro(1880),
    integrativo: integrativo(0),
    cuneo: null,
    inps: { fascia: 52190, massimale: 113520 }, // INPS circ. 11/2023; 1% art. 3-ter DL 384/1992; massimale art. 2 c. 18 L. 335/1995
    fringe: { base: 258.23, figli: 3000 }, // art. 51 c. 3 TUIR; DL 48/2023 art. 40
    buoni: { elettronico: 8, cartaceo: 4 }, // art. 51 c. 2 lett. c TUIR
    pdr: { aliquota: 0.05, limite: 3000, redditoMax: 80000 }, // L. 208/2015 art. 1 c. 182; L. 197/2022 art. 1 c. 63
    fondoPensione: 5164.57, // D.Lgs. 252/2005 art. 8 c. 4
    trasferte: TRASFERTE,
  },
  2024: {
    scaglioni: SCAGLIONI_2024,
    detrazione: detrazioneLavoro(1955),
    integrativo: integrativo(75),
    cuneo: null,
    inps: { fascia: 55008, massimale: 119650 }, // INPS circ. 21/2024
    fringe: { base: 1000, figli: 2000 }, // L. 213/2023 art. 1 c. 16
    buoni: { elettronico: 8, cartaceo: 4 },
    pdr: { aliquota: 0.05, limite: 3000, redditoMax: 80000 }, // L. 213/2023 art. 1 c. 18
    fondoPensione: 5164.57,
    trasferte: TRASFERTE,
  },
  2025: {
    scaglioni: SCAGLIONI_2024,
    detrazione: detrazioneLavoro(1955),
    integrativo: integrativo(75),
    cuneo: CUNEO,
    inps: { fascia: 55448, massimale: 120607 }, // INPS circ. 26/2025
    fringe: { base: 1000, figli: 2000 }, // L. 207/2024 art. 1 c. 390-391
    buoni: { elettronico: 8, cartaceo: 4 },
    pdr: { aliquota: 0.05, limite: 3000, redditoMax: 80000 }, // L. 207/2024 art. 1 c. 385
    fondoPensione: 5164.57,
    trasferte: TRASFERTE,
  },
  2026: {
    scaglioni: [{ fino: 28000, aliquota: 0.23 }, { fino: 50000, aliquota: 0.33 }, { fino: Infinity, aliquota: 0.43 }], // L. 199/2025 art. 1 c. 3
    detrazione: detrazioneLavoro(1955),
    integrativo: integrativo(75),
    cuneo: CUNEO,
    inps: { fascia: 56224, massimale: 122295 }, // INPS circ. 6/2026
    fringe: { base: 1000, figli: 2000 }, // L. 207/2024 art. 1 c. 390-391
    buoni: { elettronico: 10, cartaceo: 4 }, // L. 199/2025 art. 1 c. 14
    pdr: { aliquota: 0.01, limite: 5000, redditoMax: 80000 }, // L. 199/2025 art. 1
    fondoPensione: 5300, // L. 199/2025
    sostitutivaRinnovi: { aliquota: 0.05, redditoMax: 33000 }, // L. 199/2025 art. 1 c. 7
    sostitutivaNotturno: { aliquota: 0.15, limite: 1500, redditoMax: 40000 }, // L. 199/2025 art. 1 c. 10-11
    trasferte: TRASFERTE,
  },
};

const YEARS = Object.keys(TAX).map(Number);
const FIRST = Math.min(...YEARS);
const LAST = Math.max(...YEARS);

/**
 * Parametri per un anno. Se l'anno manca usa il più vicino disponibile e lo dichiara con `approx`.
 * @returns {object} { year (richiesto), usato (anno dei parametri), approx, nota, ...parametri }
 */
export function paramsFor(year) {
  const y = Number.isFinite(year) ? Math.trunc(year) : null;
  const usato = y === null ? LAST : Math.min(LAST, Math.max(FIRST, y));
  const approx = usato !== y;
  return {
    ...TAX[usato], year: y ?? usato, usato, approx,
    nota: approx ? (y === null ? `Anno non trovato: uso le regole del ${usato}.` : `Per il ${y} non ho parametri verificati: uso le regole del ${usato}.`) : null,
  };
}

const pos = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
const frazione = (n, oltre) => (pos(n) > oltre ? pos(n) / 100 : pos(n)); // accetta 0.0919 e 9.19

/** Art. 13 c. 6 TUIR: il rapporto si assume nelle prime quattro cifre decimali (troncato). */
const rapporto4 = (n) => Math.floor(n * 10000 + 1e-7) / 10000;

export function irpefLorda(year, imponibile) {
  let tot = 0, da = 0;
  for (const s of paramsFor(year).scaglioni) {
    if (imponibile > da) tot += (Math.min(imponibile, s.fino) - da) * s.aliquota;
    da = s.fino;
  }
  return round2(tot);
}

/** Aliquota IRPEF dello scaglione in cui cade il prossimo euro. */
export function aliquotaScaglione(year, imponibile) {
  return paramsFor(year).scaglioni.find((s) => pos(imponibile) < s.fino).aliquota;
}

function detrazioneArt13(p, r, giorni, determinato) {
  const d = p.detrazione, q = giorni / 365;
  let v = 0;
  if (r <= d.soglia1) v = giorni > 0 ? Math.max(d.base * q, determinato ? d.minimoDeterminato : d.minimo) : 0;
  else if (r <= d.soglia2) v = (d.fissa + d.variabile * rapporto4((d.soglia2 - r) / (d.soglia2 - d.soglia1))) * q;
  else if (r < d.soglia3) v = d.fissa * rapporto4((d.soglia3 - r) / (d.soglia3 - d.soglia2)) * q;
  // La maggiorazione di 65 euro (c. 1.1) spetta per intero, senza ragguaglio ai giorni (AdE circ. 4/E del 18/2/2022).
  if (giorni > 0 && r > d.extraDa && r <= d.extraA) v += d.extra;
  return round2(v);
}

/**
 * IRPEF di un anno per chi ha solo reddito da lavoro dipendente.
 * @param {object} o
 * @param {number} o.year
 * @param {number} o.imponibile   reddito imponibile fiscale dell'anno (già al netto dei contributi)
 * @param {number} [o.giorni=365] giorni di lavoro dipendente che danno diritto alle detrazioni
 * @param {boolean} [o.determinato=false] contratto a tempo determinato (minimo di detrazione più alto)
 * @param {number} [o.altreDetrazioni=0]  detrazioni per familiari e altre, se note
 * @returns {{lorda, detrazione, ulteriore, trattamentoIntegrativo, sommaIntegrativa, netta, saldo, passi, params}}
 *   `netta` è l'IRPEF dopo tutte le detrazioni; `saldo` = netta − trattamento integrativo − somma integrativa;
 *   `passi` = [{ label, value, formula, fonte }]
 */
export function annualTax({ year, imponibile, giorni = 365, determinato = false, altreDetrazioni = 0 }) {
  const p = paramsFor(year);
  const r = pos(imponibile);
  const g = Math.min(365, Math.max(0, Number.isFinite(giorni) ? giorni : 365));
  const q = g / 365;
  const lorda = irpefLorda(year, r);
  const detrazione = detrazioneArt13(p, r, g, determinato);
  const altre = pos(altreDetrazioni);

  let ulteriore = 0, sommaIntegrativa = 0;
  if (p.cuneo && g > 0) {
    const { somma, ulteriore: u } = p.cuneo;
    if (r > 0 && r <= somma.limite) {
      const annuo = r / q; // il reddito rapportato all'anno serve solo a scegliere la percentuale
      sommaIntegrativa = round2(r * somma.fasce.find((f) => annuo <= f.fino).aliquota);
    } else if (r > u.da && r <= u.piena) ulteriore = round2(u.importo * q);
    else if (r > u.piena && r < u.zero) ulteriore = round2(u.importo * ((u.zero - r) / (u.zero - u.piena)) * q);
  }

  let trattamentoIntegrativo = 0;
  const ti = p.integrativo;
  if (r > 0 && r <= ti.soglia1) {
    if (lorda > round2(detrazione - ti.riduzione * q)) trattamentoIntegrativo = round2(ti.massimo * q);
  } else if (r > ti.soglia1 && r <= ti.soglia2) {
    trattamentoIntegrativo = round2(Math.max(0, Math.min(ti.massimo * q, detrazione + altre - lorda)));
  }

  const netta = round2(Math.max(0, lorda - detrazione - altre - ulteriore));
  const passi = [
    { label: 'IRPEF lorda', value: lorda, formula: formulaScaglioni(p, r), fonte: 'irpef' },
    { label: 'Detrazione lavoro dipendente', value: -detrazione, formula: `reddito ${euro(r)}, ${g} giorni su 365`, fonte: 'detrazione' },
  ];
  if (altre) passi.push({ label: 'Altre detrazioni', value: -altre, formula: 'importo indicato', fonte: null });
  if (ulteriore) passi.push({ label: 'Ulteriore detrazione', value: -ulteriore, formula: r <= 32000 ? `1.000 € × ${g}/365` : `1.000 € × (40.000 − ${euro(r)}) / 8.000 × ${g}/365`, fonte: 'cuneo' });
  passi.push({ label: 'IRPEF netta', value: netta, formula: 'IRPEF lorda − detrazioni, mai sotto zero', fonte: 'irpef' });
  if (trattamentoIntegrativo) passi.push({ label: 'Trattamento integrativo', value: trattamentoIntegrativo, formula: `1.200 € × ${g}/365, somma aggiunta al netto`, fonte: 'integrativo' });
  if (sommaIntegrativa) passi.push({ label: 'Somma integrativa', value: sommaIntegrativa, formula: `${euro(r)} × ${perc(sommaIntegrativa / r, 1)}, somma aggiunta al netto`, fonte: 'cuneo' });

  return { lorda, detrazione, ulteriore, trattamentoIntegrativo, sommaIntegrativa, netta, saldo: round2(netta - trattamentoIntegrativo - sommaIntegrativa), passi, params: { year: p.year, usato: p.usato, approx: p.approx, nota: p.nota } };
}

function formulaScaglioni(p, r) {
  const parti = [];
  let da = 0;
  for (const s of p.scaglioni) {
    if (r > da) parti.push(`${euro(Math.min(r, s.fino) - da)} × ${perc(s.aliquota)}`);
    da = s.fino;
  }
  return parti.join(' + ') || '0,00 €';
}

/**
 * Contributi a carico del dipendente su un anno, con 1% oltre la prima fascia e massimale.
 * @param {boolean} [o.massimale=true] il massimale vale per chi è iscritto dal 1996 in poi
 */
export function annualInps({ year, lordo, inpsRate, massimale = true }) {
  const p = paramsFor(year).inps;
  const rate = frazione(inpsRate, 0.5);
  const l = pos(lordo);
  const base = massimale ? Math.min(l, p.massimale) : l;
  // Oltre il massimale restano solo le quote minori (CIGS, FIS), cioè quanto supera il 9,19% di IVS.
  const oltre = (l - base) * Math.max(0, rate - 0.0919);
  const aggiuntivo = round2(Math.max(0, base - p.fascia) * 0.01);
  const ordinari = round2(base * rate + oltre);
  return { ordinari, aggiuntivo, totale: round2(ordinari + aggiuntivo) };
}

/**
 * Quanto resta di un euro lordo in più.
 * @returns {{ irpef:number, effettiva:number, scalino:null|{soglia, distanza, effetto} }} frazioni.
 *   `irpef` è l'aliquota dello scaglione; `effettiva` comprende contributi, detrazioni che calano, bonus che spariscono.
 *   `scalino` segnala la prossima soglia (entro 1.500 euro di imponibile) dove il netto cambia di colpo.
 */
export function marginalRate({ year, imponibile, inpsRate = 0 }) {
  const r = pos(imponibile), aliquota = frazione(inpsRate, 0.5);
  const p = paramsFor(year);
  // Contributi sul prossimo euro: +1% oltre la prima fascia, solo quote minori oltre il massimale.
  const lordo = r / (1 - aliquota);
  const i = !aliquota ? 0 : lordo >= p.inps.massimale ? Math.max(0, aliquota - 0.0919) : lordo >= p.inps.fascia ? aliquota + 0.01 : aliquota;
  const saldo = (x) => annualTax({ year, imponibile: x }).saldo;
  // Passo di 286 euro: multiplo esatto dei gradini creati dalle quattro cifre decimali della detrazione
  // (1,30 e 2,20 euro), così l'aliquota non oscilla. Le soglie dove il netto salta (`salti`) e i cambi di
  // pendenza (`pieghe`) non vengono mai scavalcati: lo scalino va detto a parte, non spacciato per aliquota.
  const PASSO = 286;
  const d = p.detrazione, u = p.cuneo?.ulteriore;
  const avvioTi = Math.floor((d.base - p.integrativo.riduzione) / 0.23 * 10) / 10;
  const salti = [avvioTi, d.soglia1, d.extraDa, d.extraA, ...(p.cuneo ? [8500, 20000] : [])];
  const pieghe = [d.base / 0.23, d.soglia2, d.soglia3, ...(u ? [u.piena, u.zero] : []), ...p.scaglioni.map((s) => s.fino)];
  const libero = (x, y) => x >= 0 && !salti.some((s) => x <= s && y > s) && !pieghe.some((s) => x < s && y > s);
  let da = r, a = r + PASSO;
  if (!libero(da, a)) {
    if (libero(r - PASSO, r)) { da = r - PASSO; a = r; }
    else {
      // Tratto corto tra due soglie: usa quel tratto.
      const tutte = [...salti.map((s) => s + 0.1), ...pieghe].sort((x, y) => x - y);
      const dopo = [...salti, ...pieghe].filter((s) => s > r).sort((x, y) => x - y)[0];
      const prima = tutte.filter((s) => s <= r).pop() ?? 0;
      if (dopo - prima >= 1) { da = prima; a = Math.min(dopo, prima + PASSO); }
    }
  }
  const sulFiscale = (saldo(a) - saldo(da)) / (a - da);
  const effettiva = i + (1 - i) * sulFiscale;

  let scalino = null;
  for (const s of salti.filter((x) => x >= r && x - r <= 1500).sort((x, y) => x - y)) {
    const effetto = round2(saldo(s) - saldo(s + 0.1)); // positivo = il netto sale
    if (Math.abs(effetto) >= 1) { scalino = { soglia: s, distanza: round2(s - r), effetto }; break; }
  }
  return { irpef: aliquotaScaglione(year, r), effettiva: Math.round(effettiva * 1e4) / 1e4, scalino };
}

/** Ipotesi del simulatore, da mostrare sempre accanto al risultato. */
export const SIM_ASSUMPTIONS = [
  'Un solo datore di lavoro, anno intero (365 giorni) e nessun altro reddito.',
  'Detrazioni per familiari a carico e spese non considerate: non cambiano la differenza, salvo redditi bassi in cui l\'imposta arriva a zero.',
  'Lo stipendio è uguale in tutte le mensilità indicate.',
  'I contributi usano l\'aliquota letta sul cedolino, con l\'1% in più oltre la prima fascia di retribuzione pensionabile.',
  'Il massimale contributivo è applicato come per chi ha iniziato a versare contributi dal 1996 in poi.',
  'Lo straordinario è trattato come paga ordinaria: contributi e IRPEF piena, senza imposte sostitutive.',
  'Le addizionali sono calcolate sull\'imponibile dell\'anno, anche se in busta arrivano a rate l\'anno dopo.',
  'Il versamento al fondo pensione è dedotto dal reddito fino al limite annuo; non è denaro perso, resta tuo nel fondo.',
  'L\'effetto mensile è la differenza annua divisa per 12.',
];

/**
 * Confronta un anno "com'è" con un anno "e se".
 * @param {object} base { year, monthlyInps, inpsRate, months=13, ral, addizionaliRate, 
 *   fondoAttuale=0 (quanto versi già tu in un anno), fondoDatore=0 (quanto versa l'azienda in un anno), massimale=true }
 *   Aliquote come frazione (0.0919) o percentuale (9.19). `ral`, se presente, prevale su monthlyInps × months.
 * @param {object} change { ralDelta, straordinari:{ ore, tariffaOraria }, fondoPensione:{ percent } }
 *   `ore` è il totale NELL'ANNO, `tariffaOraria` è già comprensiva di maggiorazione, `percent` è in punti (2 = 2% del lordo annuo).
 * @returns {null | { before, after, deltaNettoAnno, deltaNettoMese, steps:[{label, value, formula}], assumptions, params }}
 *   la somma di steps[].value è uguale a deltaNettoAnno. null se manca la retribuzione o l'aliquota.
 */
export function simulate(base, change = {}) {
  const { year, monthlyInps, inpsRate, months = 13, ral, addizionaliRate = 0, fondoAttuale = 0, fondoDatore = 0, massimale = true } = base ?? {};
  const lordo0 = pos(ral) || pos(monthlyInps) * (pos(months) || 13);
  if (!lordo0 || !Number.isFinite(inpsRate)) return null;
  const p = paramsFor(year);
  const add = frazione(addizionaliRate, 0.2);

  const ralDelta = Number.isFinite(change.ralDelta) ? change.ralDelta : 0;
  const ore = pos(change.straordinari?.ore), tariffa = pos(change.straordinari?.tariffaOraria);
  const straord = round2(ore * tariffa);
  const lordo1 = Math.max(0, lordo0 + ralDelta + straord);
  const pct = Math.min(100, pos(change.fondoPensione?.percent));
  const nuovoFondo = round2(lordo1 * pct / 100);

  const anno = (lordo, versato) => {
    const l = round2(lordo);
    const inps = annualInps({ year, lordo: l, inpsRate, massimale });
    // Il contributo del datore è reddito e viene dedotto insieme al tuo: conta solo per il limite annuo.
    const mio = round2(pos(fondoAttuale) + versato), suo = pos(fondoDatore);
    const dedotto = Math.min(mio + suo, p.fondoPensione);
    const imponibile = round2(Math.max(0, l + suo - inps.totale - dedotto));
    const t = annualTax({ year, imponibile });
    const addizionali = t.netta > 0 ? round2(imponibile * add) : 0;
    const netto = round2(l - inps.totale - mio - t.netta + t.trattamentoIntegrativo + t.sommaIntegrativa - addizionali);
    return {
      lordo: l, inps: inps.totale, fondo: mio, imponibile, irpefLorda: t.lorda, detrazioni: round2(t.lorda - t.netta), irpef: t.netta,
      trattamentoIntegrativo: t.trattamentoIntegrativo, sommaIntegrativa: t.sommaIntegrativa, addizionali, netto,
    };
  };
  const before = anno(lordo0, 0), after = anno(lordo1, nuovoFondo);
  const diff = (k, segno) => round2(segno * (after[k] - before[k]));
  const daA = (k) => `da ${euro(before[k])} a ${euro(after[k])}`;

  const steps = [];
  const put = (label, value, formula) => { if (value !== 0) steps.push({ label, value, formula }); };
  const dStraord = straord;
  const dRal = round2(after.lordo - before.lordo - dStraord);
  put('Variazione della retribuzione lorda', dRal, `da ${euro(before.lordo)} a ${euro(before.lordo + dRal)}`);
  put('Straordinario lordo', dStraord, `${String(ore).replace('.', ',')} ore nell'anno × ${euro(tariffa)}`);
  put('Contributi a tuo carico', diff('inps', -1), `${daA('inps')} (aliquota ${perc(frazione(inpsRate, 0.5))})`);
  put('Versamento al fondo pensione', diff('fondo', -1), `${euro(after.lordo)} × ${perc(pct / 100)}, in aggiunta a quanto versi già`);
  put('IRPEF lorda', diff('irpefLorda', -1), `${daA('irpefLorda')}; imponibile ${daA('imponibile')}`);
  put('Detrazioni utilizzate', diff('detrazioni', 1), daA('detrazioni'));
  put('Trattamento integrativo', diff('trattamentoIntegrativo', 1), daA('trattamentoIntegrativo'));
  put('Somma integrativa', diff('sommaIntegrativa', 1), daA('sommaIntegrativa'));
  put('Addizionali regionale e comunale', diff('addizionali', -1), `${daA('addizionali')} (${perc(add)} dell'imponibile)`);

  const deltaNettoAnno = round2(steps.reduce((s, x) => s + x.value, 0));
  const assumptions = [...SIM_ASSUMPTIONS];
  if (p.approx) assumptions.unshift(p.nota);
  if (p.usato < 2025) assumptions.push('L\'esonero contributivo del 2023 e 2024 (contributi ridotti di alcuni punti sotto certe soglie mensili) non è simulato.');
  if (!add) assumptions.push('Addizionali non indicate: il risultato non le comprende.');
  if (pos(fondoAttuale) + pos(fondoDatore) + nuovoFondo > p.fondoPensione) assumptions.push(`I versamenti superano il limite deducibile di ${euro(p.fondoPensione)}: la parte oltre non riduce l'IRPEF.`);
  return { before, after, deltaNettoAnno, deltaNettoMese: round2(deltaNettoAnno / 12), steps, assumptions, params: { year: p.year, usato: p.usato, approx: p.approx, nota: p.nota } };
}

/** Ipotesi della proiezione del TFR. */
export const TFR_ASSUMPTIONS = [
  'Quota annua costante e nessun anticipo.',
  'Rivalutazione annua: 1,5% fisso più il 75% dell\'inflazione indicata (art. 2120 c.c.).',
  'Sulla sola rivalutazione è tolta l\'imposta sostitutiva del 17%.',
  'La quota maturata nell\'anno si rivaluta dall\'anno successivo.',
  'Importi prima della tassazione separata dovuta alla liquidazione, in euro correnti.',
];

/**
 * Proiezione del fondo TFR lasciato in azienda.
 * @param {number} o.inflazione frazione (0.02) o percentuale da 0,2 in su (2 = 2%)
 * @returns {[{ anno, saldo, versato, rivalutazione }]} `anno` 0 è la situazione di partenza; versato e rivalutazione sono cumulati.
 */
export function projectTfr({ fondo = 0, quotaAnnua = 0, anni = 20, inflazione = 0.02 }) {
  const infl = frazione(inflazione, 0.1999);
  const tasso = (0.015 + 0.75 * infl) * (1 - 0.17);
  const q = round2(pos(quotaAnnua));
  let saldo = round2(pos(fondo)), versato = saldo, riv = 0;
  const out = [{ anno: 0, saldo, versato, rivalutazione: 0 }];
  for (let anno = 1; anno <= Math.min(60, Math.trunc(pos(anni))); anno++) {
    const r = round2(saldo * tasso);
    riv = round2(riv + r);
    versato = round2(versato + q);
    saldo = round2(saldo + r + q);
    out.push({ anno, saldo, versato, rivalutazione: riv });
  }
  return out;
}

/**
 * Stima del costo per l'azienda nel mese. È una stima: i contributi del datore non sono in busta.
 * @param {number} o.competenze competenze soggette a contributi (senza rimborsi e trasferte esenti)
 * @param {number|null} [o.base] imponibile previdenziale del mese, se letto: i contributi si calcolano su questo
 * @param {boolean} [o.apprendista] usa l'aliquota dell'apprendistato
 * @param {number|null} [o.tfr] quota TFR del mese; se manca è stimata
 * @returns {null | { competenze, contributi, tfr, totale, min, max, stima:true, ipotesi:[string] }}
 */
export function employerCost({ competenze, base = null, tfr = null, apprendista = false, aliquotaDatore = apprendista ? 0.1161 : 0.29 }) {
  if (!pos(competenze)) return null;
  const al = frazione(aliquotaDatore, 0.99);
  const letto = Number.isFinite(tfr);
  const quota = letto ? round2(tfr) : round2(competenze / 13.5 - competenze * 0.005);
  const imp = pos(base) ? base : competenze, lo = apprendista ? 0.0311 : 0.25, hi = apprendista ? 0.1323 : 0.33;
  const tot = (a) => round2(competenze + imp * a + quota);
  return {
    competenze: round2(competenze), contributi: round2(imp * al), tfr: quota,
    totale: tot(al), min: tot(Math.min(al, lo)), max: tot(Math.max(al, hi)), stima: true,
    ipotesi: [
      `Contributi a carico del datore ipotizzati al ${perc(al)} ${pos(base) ? 'dell\'imponibile previdenziale' : 'delle competenze'}${apprendista ? ', come per l\'apprendistato' : ''}: il valore reale dipende da settore, dimensione, qualifica ed esoneri.`,
      `L'intervallo mostrato usa aliquote del ${perc(lo)} e del ${perc(hi)}.`,
      letto ? 'Quota TFR letta sul cedolino.' : 'Quota TFR stimata: competenze / 13,5 meno lo 0,50%.',
      'Esclusi premio INAIL, IRAP, ratei di mensilità aggiuntive e ferie, welfare e costi indiretti.',
    ],
  };
}

/**
 * Riferimenti normativi dei parametri, per l'interfaccia: [{ id, label, norm }].
 * Dal 1/1/2027 il TUIR del 1986 è sostituito dal D.Lgs. 117/2026: gli articoli qui sotto sono quelli in vigore fino al 2026.
 */
export const SOURCES = [
  { id: 'irpef', label: 'Scaglioni e aliquote IRPEF', norm: 'Art. 11 TUIR (DPR 917/1986); L. 234/2021 (2023); D.Lgs. 216/2023 (2024); L. 207/2024 (2025); L. 199/2025 (2026)' },
  { id: 'detrazione', label: 'Detrazione per lavoro dipendente', norm: 'Art. 13, commi 1, 1.1 e 6, TUIR' },
  { id: 'integrativo', label: 'Trattamento integrativo', norm: 'DL 3/2020, art. 1; D.Lgs. 216/2023, art. 1; L. 207/2024, art. 1, c. 3' },
  { id: 'cuneo', label: 'Somma integrativa e ulteriore detrazione', norm: 'L. 207/2024, art. 1, commi 4-9' },
  { id: 'inps', label: 'Contributi del dipendente, 1% aggiuntivo e massimale', norm: 'Art. 3-ter DL 384/1992; art. 2, c. 18, L. 335/1995; circolari INPS 11/2023, 21/2024, 26/2025, 6/2026' },
  { id: 'tfr', label: 'TFR', norm: 'Art. 2120 codice civile; L. 297/1982, art. 3; imposta sostitutiva: D.Lgs. 47/2000, art. 11' },
  { id: 'trasferte', label: 'Trasferte e rimborsi', norm: 'Art. 51, commi 5 e 6, TUIR' },
  { id: 'buoni', label: 'Buoni pasto', norm: 'Art. 51, c. 2, lett. c, TUIR; L. 199/2025 (2026)' },
  { id: 'fringe', label: 'Fringe benefit', norm: 'Art. 51, c. 3, TUIR; DL 48/2023, art. 40 (2023); L. 213/2023 (2024); L. 207/2024 (2025-2027)' },
  { id: 'pdr', label: 'Premi di risultato', norm: 'L. 208/2015, art. 1, commi 182 e seguenti; L. 199/2025 (2026)' },
  { id: 'sostitutive', label: 'Imposte sostitutive 2026 su rinnovi, notte, festivi e turni', norm: 'L. 199/2025, art. 1, commi 7, 10 e 11' },
  { id: 'fondo', label: 'Previdenza complementare', norm: 'D.Lgs. 252/2005, art. 8, c. 4; L. 199/2025 (2026)' },
  { id: 'orario', label: 'Straordinario, ferie e riposi', norm: 'D.Lgs. 66/2003, artt. 4, 5 e 10' },
  { id: 'addizionali', label: 'Addizionali regionale e comunale', norm: 'D.Lgs. 446/1997, art. 50; D.Lgs. 360/1998, art. 1' },
];
