// TEMPORANEO, solo per lo sviluppo dell'interfaccia: quattro mesi inventati. Persona, azienda e importi non esistono.
import { round2, num2, qty } from './format.js';

const W = 595, H = 842;
const width = (t, fs) => [...t].reduce((a, c) => a + (/[ .,;:'|!iljI/()\-t]/.test(c) ? .3 : /[A-ZMW]/.test(c) ? .68 : .55), 0) * fs;
function sheet(n) {
  const tokens = [];
  const put = (text, x, base, fs = 8, right = false) => {
    text = String(text);
    const total = width(text, fs), x0 = right ? x - total : x;
    let cx = x0;
    for (const w of text.split(' ')) { const ww = width(w, fs); if (w) tokens.push({ text: w, x: cx, y: base - fs * .8, w: ww, h: fs, base, fs, ang: 0 }); cx += ww + .3 * fs; }
    return { page: n, x: x0, y: base - fs * .8, w: total, h: fs };
  };
  return { page: { n, width: W, height: H, source: 'demo', tokens }, put };
}
const L = (v, ref) => ({ v, how: 'letto', ref });

function month(idx, m) {
  const { page, put } = sheet(idx + 1);
  const year = 2026, label = `${m.name} ${year}`;
  put('OFFICINE LEVANTE S.R.L. (AZIENDA INVENTATA)', 36, 44, 10); put('Via dell\'Esempio 1, 00000 Cittanova', 36, 57, 7.5);
  const company = { nome: { v: 'Officine Levante S.r.l.', ref: { page: idx + 1, x: 36, y: 36, w: 250, h: 10 } } };
  put('PERIODO DI PAGA', 420, 40, 6.5); const pref = put(label.toUpperCase(), 420, 53, 10);
  put('COGNOME E NOME', 36, 82, 6.5); const nref = put('ESEMPIO GIULIA', 36, 95, 10);
  put('MATRICOLA', 220, 82, 6.5); put('0042', 220, 95, 9); put('LIVELLO', 290, 82, 6.5); const lref = put('C2', 290, 95, 9); put('QUALIFICA', 345, 82, 6.5); put('Impiegata', 345, 95, 9); put('CCNL', 430, 82, 6.5); put('Metalmeccanici (demo)', 430, 95, 9);
  put('PAGA BASE', 36, 118, 6.5); put('SCATTI', 130, 118, 6.5); put('SUPERMINIMO', 210, 118, 6.5); put('TOTALE', 310, 118, 6.5);
  const pay = [['Paga base', 1962.4, 36], ['Scatti di anzianità', 62.1, 130], ['Superminimo', 175, 210]].map(([l, v, x]) => ({ label: l, v, ref: put(num2(v), x, 130, 9) }));
  put('2.199,50', 310, 130, 9);
  let y = 160;
  for (const [t, x, r] of [['COD.', 36], ['DESCRIZIONE', 72], ['QUANTITÀ', 320, 1], ['BASE', 380, 1], ['TRATTENUTE', 470, 1], ['COMPETENZE', 556, 1]]) put(t, x, y, 6.5, r);
  y += 16;
  const items = [];
  const line = (code, desc, q, unit, base, amount, side, cat, group) => {
    if (!amount) return;
    amount = round2(amount);
    put(code, 36, y); put(desc, 72, y);
    if (q !== null) put(qty(q), 320, y, 8, true);
    if (base !== null) put(num2(base), 380, y, 8, true);
    const ref = side === 'info' ? put(num2(amount), 320, y, 8, true) : put(num2(amount), side === 'comp' ? 556 : 470, y, 8, true);
    items.push({ id: `v${idx}-${items.length}`, code, desc, qty: q, unit, base, amount, side, cat, group, ref });
    y += 13.5;
  };
  const rate = 2199.5 / 173, ordH = 173 - m.ferie;
  line('0010', 'Retribuzione ordinaria', ordH, 'ore', rate, rate * ordH, 'comp', 'retribuzione.base', 'base');
  line('0120', 'Ferie godute', m.ferie, 'ore', rate, rate * m.ferie, 'comp', 'ferie', 'assenze');
  line('0201', 'Straordinario 25%', m.s25, 'ore', rate * 1.25, rate * 1.25 * m.s25, 'comp', 'straordinari.straordinario', 'straordinari');
  line('0204', 'Straordinario notturno 50%', m.sn, 'ore', rate * 1.5, rate * 1.5 * m.sn, 'comp', 'straordinari.notturno', 'straordinari');
  line('0207', 'Lavoro festivo 55%', m.sf, 'ore', rate * 1.55, rate * 1.55 * m.sf, 'comp', 'straordinari.festivo', 'straordinari');
  line('0310', 'Trasferta Italia quota esente', m.gg, 'giorni', 46.48, 46.48 * m.gg, 'comp', 'trasferte.indennita', 'trasferte');
  line('0311', 'Trasferta Italia quota imponibile', m.gg, 'giorni', 8.52, 8.52 * m.gg, 'comp', 'trasferte.imponibile', 'trasferte');
  line('0320', 'Rimborso chilometrico km', m.km, null, .42, .42 * m.km, 'comp', 'trasferte.rimborso_km', 'trasferte');
  line('0410', 'Premio di risultato', null, null, null, m.premio, 'comp', 'premi.risultato', 'premi');
  line('0350', 'Indennità di reperibilità', m.rep, 'giorni', 18, 18 * m.rep, 'comp', 'indennita.reperibilita', 'indennita');
  const comp0 = items.reduce((a, i) => a + i.amount, 0), ex = round2(46.48 * m.gg) + round2(.42 * m.km);
  const inpsB = Math.round(comp0 - ex), ivs = round2(inpsB * .0919), cigs = round2(inpsB * .003), fondo = round2(2199.5 * .02);
  y += 4;
  line('0800', 'Contributo IVS 9,19%', null, null, inpsB, ivs, 'tratt', 'contributi.ivs', 'contributi');
  line('0803', 'Contributo CIGS 0,30%', null, null, inpsB, cigs, 'tratt', 'contributi.cigs', 'contributi');
  line('0850', 'Fondo pensione COMETA 2%', null, null, 2199.5, fondo, 'tratt', 'previdenza_complementare.dipendente', 'previdenza');
  const fisc = round2(inpsB - ivs - cigs - fondo);
  const lorda = round2(Math.min(fisc, 2333.33) * .23 + Math.max(0, fisc - 2333.33) * .33), detr = m.detr;
  const irpef = round2(lorda - detr);
  line('0900', 'Imponibile fiscale', null, null, null, fisc, 'info', 'imposte.imponibile', 'info');
  line('0901', 'IRPEF lorda', null, null, null, lorda, 'info', 'imposte.irpef_lorda', 'info');
  line('0902', 'Detrazioni lavoro dipendente', null, null, null, detr, 'info', 'imposte.detrazioni', 'info');
  line('0910', 'IRPEF netta', null, null, null, irpef, 'tratt', 'imposte.irpef', 'imposte');
  line('0920', 'Addizionale regionale', null, null, null, 38.42, 'tratt', 'imposte.addizionale_regionale', 'imposte');
  line('0921', 'Addizionale comunale saldo', null, null, null, 11.35, 'tratt', 'imposte.addizionale_comunale', 'imposte');
  line('0922', 'Acconto addizionale comunale', null, null, null, 5.1, 'tratt', 'imposte.addizionale_comunale_acconto', 'imposte');
  line('0960', 'Quota sindacale', null, null, null, 21.99, 'tratt', 'trattenute.sindacato', 'trattenute');
  line('0965', 'Trattenuta mensa', m.mensa, 'giorni', 1.8, 1.8 * m.mensa, 'tratt', 'trattenute.mensa', 'trattenute');
  const S = (f) => round2(items.filter(f).reduce((a, i) => a + i.amount, 0));
  const comp = S(i => i.side === 'comp'), tratt = S(i => i.side === 'tratt'), raw = round2(comp - tratt), net = Math.round(raw), arr = round2(net - raw);
  const cell = (t, v, x, yy, fs = 9) => { put(t, x, yy, 6.5); return put(num2(v), x, yy + 12, fs); };
  const totals = { competenze: L(comp, cell('TOTALE COMPETENZE', comp, 36, 610)), trattenute: L(tratt, cell('TOTALE TRATTENUTE', tratt, 170, 610)), arrAtt: L(arr, cell('ARROTONDAMENTO', arr, 300, 610)), netto: L(net, cell('NETTO DEL MESE', net, 420, 610, 14)) };
  const bases = { inps: L(inpsB, cell('IMPONIBILE INPS', inpsB, 36, 650)), fiscale: L(fisc, cell('IMPONIBILE FISCALE', fisc, 130, 650)), irpefLorda: L(lorda, cell('IRPEF LORDA', lorda, 240, 650)), detrazioni: L(detr, cell('DETRAZIONI', detr, 330, 650)), irpefNetta: L(irpef, cell('IRPEF NETTA', irpef, 420, 650)) };
  const utile = round2(2199.5 + (m.rep ? 18 * m.rep : 0)), quota = round2(utile / 13.5 - inpsB * .005);
  const tfr = { utile: L(utile, cell('RETR. UTILE TFR', utile, 36, 690)), quota: L(quota, cell('QUOTA TFR MESE', quota, 130, 690)), fondo: L(9184.3, cell('FONDO TFR 31/12', 9184.3, 240, 690)), quotaAnno: { v: round2(quota * (m.m + 1)), how: 'calcolato', formula: `${num2(quota)} × ${m.m + 1} ratei` } };
  put('FERIE E PERMESSI', 36, 725, 6.5); for (const [t, x] of [['A.P.', 160], ['MATURATI', 230], ['GODUTI', 300], ['SALDO', 370]]) put(t, x, 725, 6.5, true);
  const lv = (kind, lab, yy, a, b, c) => { put(lab, 36, yy); const g = (v, x) => L(v, put(num2(v), x, yy, 8, true)); return { kind, label: lab, unit: 'ore', prev: g(a, 160), accrued: g(b, 230), used: g(c, 300), balance: g(round2(a + b - c), 370) }; };
  const leave = [lv('ferie', 'Ferie', 738, 31, round2(13.33 * m.m), m.fer), lv('rol', 'Permessi ROL', 751, 12.5, round2(6 * m.m), m.rol), lv('exfest', 'Ex festività', 764, 0, 32, 32)];
  put('Documento inventato a scopo dimostrativo. Non è una vera busta paga.', 36, 806, 7);
  const g = (side) => { const o = {}; for (const i of items) if (i.side === side) o[i.group] = round2((o[i.group] ?? 0) + i.amount); return o; };
  const ps = {
    id: `demo-${m.m}`, software: null, period: { month: m.m, year, label, kind: 'mensile', ref: pref },
    person: { nome: { v: 'Giulia Esempio', ref: nref }, livello: { v: 'C2', ref: lref }, qualifica: { v: 'Impiegata' }, ccnl: { v: 'Metalmeccanici' } }, company, totals, bases, tfr, leave, payElements: pay, items,
    buckets: { comp: g('comp'), tratt: g('tratt'), irpef, addizionali: 54.87, sostitutiva: 0, inps: round2(ivs + cigs), straordinariOre: round2(m.s25 + m.sn + m.sf), straordinariEuro: g('comp').straordinari ?? 0, trasferteEsenti: ex, trasferteImponibili: round2(8.52 * m.gg), unexplainedComp: 0, unexplainedTratt: 0 },
    checks: [
      { id: 'quadratura', level: 'ok', title: 'Il netto torna', detail: `Competenze meno trattenute, più l'arrotondamento, dà ${num2(net)} €.` },
      { id: 'somma-comp', level: 'ok', title: 'Le voci sommano al totale', detail: 'Competenze e trattenute coincidono con i totali stampati.' },
      { id: 'aliquota', level: 'ok', title: 'Aliquota contributiva plausibile', detail: 'I contributi sono il 9,49% dell\'imponibile INPS.' }],
    confidence: .97, warnings: [],
  };
  return { page, ps };
}
const M = [
  { m: 9, name: 'Settembre', ferie: 16, s25: 6, sn: 0, sf: 0, gg: 3, km: 0, premio: 0, rep: 0, mensa: 17, detr: 139.4, fer: 96, rol: 40 },
  { m: 10, name: 'Ottobre', ferie: 0, s25: 11, sn: 4, sf: 0, gg: 5, km: 310, premio: 0, rep: 3, mensa: 16, detr: 131.2, fer: 96, rol: 44 },
  { m: 11, name: 'Novembre', ferie: 8, s25: 9.5, sn: 0, sf: 8, gg: 2, km: 0, premio: 0, rep: 0, mensa: 18, detr: 134.75, fer: 104, rol: 48 },
  { m: 12, name: 'Dicembre', ferie: 0, s25: 14, sn: 6, sf: 4, gg: 6, km: 420, premio: 650, rep: 4, mensa: 15, detr: 118.6, fer: 104, rol: 52 },
].map((m, i) => month(i, m));
export const mockPages = M.map(x => x.page);
export const mockPayslips = M.map(x => x.ps);

// Finti moduli del motore, stesse firme del contratto.
export const mockApi = {
  analyze: () => ({ docs: mockPayslips, rejected: null }),
  insights: p => [
    { id: 'ferie', tone: 'info', title: 'Hai molte ferie da smaltire', body: `Il saldo è di ${num2(p.leave[0].balance.v)} ore, circa ${Math.round(p.leave[0].balance.v / 8)} giorni.`, ref: p.leave[0].balance.ref, rule: 'Due settimane vanno godute nell\'anno di maturazione, il resto entro 18 mesi (D.Lgs. 66/2003, art. 10).' },
    { id: 'marg', tone: 'warn', title: 'Straordinari sopra la media degli altri mesi', body: `Questo mese sono ${num2(p.buckets.straordinariOre)} ore.`, rule: 'Limite legale di 250 ore l\'anno, salvo contratto.' }],
  compare: (a, b) => {
    const steps = [];
    for (const [side, sg] of [['comp', 1], ['tratt', -1]]) for (const k of new Set([...Object.keys(a.buckets[side]), ...Object.keys(b.buckets[side])])) { const d = round2(sg * ((b.buckets[side][k] ?? 0) - (a.buckets[side][k] ?? 0))); if (d) steps.push({ label: { base: 'Paga ordinaria', straordinari: 'Straordinari', trasferte: 'Trasferte', premi: 'Premi', assenze: 'Ferie', indennita: 'Indennità', contributi: 'Contributi INPS', imposte: 'Imposte', previdenza: 'Fondo pensione', trattenute: 'Altre trattenute' }[k] ?? k, group: k, delta: d }); }
    const deltaNetto = round2(b.totals.netto.v - a.totals.netto.v), r = round2(deltaNetto - steps.reduce((x, y) => x + y.delta, 0));
    if (r) steps.push({ label: 'Altro', group: 'altro', delta: r });
    return { deltaNetto, steps };
  },
  simulate: ({ inpsRate, months, ral }, ch) => {
    const net = r => { const i = r * inpsRate, t = r - i, lorda = Math.min(t, 28000) * .23 + Math.max(0, Math.min(t, 50000) - 28000) * .33 + Math.max(0, t - 50000) * .43; return r - i - Math.max(0, lorda - 1700); };
    const extra = (ch.ralDelta ?? 0) + (ch.straordinari ? ch.straordinari.ore * ch.straordinari.tariffaOraria : 0), f = (ch.fondoPensione?.percent ?? 0) / 100 * ral;
    const a = net(ral), b = net(ral + extra) - f * .7, d = round2(b - a);
    return { before: { netto: round2(a) }, after: { netto: round2(b) }, deltaNettoAnno: d, deltaNettoMese: round2(d / months), steps: [{ label: 'Lordo in più', value: round2(extra) }, { label: 'Contributi INPS', value: -round2(extra * inpsRate) }, { label: 'Fondo pensione', value: -round2(f) }, { label: 'Imposte', value: round2(d - extra + extra * inpsRate + f) }].filter(x => x.value) };
  },
  projectTfr: ({ fondo, quotaAnnua, anni, inflazione }) => { let s = fondo; const i = inflazione > 1 ? inflazione / 100 : inflazione; return Array.from({ length: anni + 1 }, (_, k) => { if (k) s = s * (1 + .015 + .75 * i) + quotaAnnua; return { anno: k, saldo: round2(s) }; }); },
  employerCost: ({ competenze, tfr }) => ({ totale: round2(competenze * 1.3 + tfr), contributi: round2(competenze * .3), tfr, ipotesi: ['Contributi azienda stimati al 30% delle competenze', 'INAIL e fondi di categoria non inclusi'] }),
  GLOSSARY: [
    { id: 'irpef', term: 'IRPEF', short: 'L\'imposta sul reddito, calcolata a scaglioni.', long: 'Si calcola sull\'imponibile fiscale: ogni fetta di reddito paga la sua aliquota. Dall\'imposta lorda si tolgono le detrazioni.', cats: ['imposte.irpef', 'imposte.irpef_lorda'] },
    { id: 'ivs', term: 'Contributo IVS', short: 'La tua parte di contributi per la pensione.', long: 'Invalidità, vecchiaia e superstiti: di solito è il 9,19% dell\'imponibile INPS e finanzia la pensione pubblica.', cats: ['contributi.ivs'] },
    { id: 'straord', term: 'Straordinario', short: 'Le ore oltre l\'orario normale, pagate con una maggiorazione.', long: 'La percentuale dipende dal contratto collettivo e dal momento in cui lavori: diurno, notturno, festivo.', cats: ['straordinari.straordinario', 'straordinari.notturno', 'straordinari.festivo'] },
    { id: 'trasferta', term: 'Indennità di trasferta', short: 'Una somma per i giorni di lavoro fuori sede.', long: 'In Italia è esente fino a 46,48 € al giorno senza rimborsi di vitto e alloggio; la parte oltre è tassata.', cats: ['trasferte.indennita', 'trasferte.imponibile'] },
    { id: 'tfr', term: 'TFR', short: 'La liquidazione: una quota messa da parte ogni mese.', long: 'La quota è la retribuzione utile divisa per 13,5, meno lo 0,50% di contributo. Si riceve alla fine del rapporto.', cats: ['tfr.quota'] }],
};
mockApi.explain = it => mockApi.GLOSSARY.find(g => g.cats.includes(it.cat)) ?? null;
