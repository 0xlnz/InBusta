// Storia 2026 di una persona inventata: 12 mesi e tredicesima a parte, come pagine di token (nessun PDF).
import { compute, addizionali, r2, r5 } from './payroll.mjs';
import { pers, azi } from './cases.mjs';
import { zucchetti } from './layouts.mjs';
import { expectedDoc } from './expected.mjs';

export function buildDemo() {
  const person = pers('SERENARI|GIULIA', 27, [14, 9, 1991], true, [2, 5, 2019], 'Impiegata tecnica', 'B2 Livello', 'METALMECCANICI IND.'), company = azi('BUSSOLA E COMPASSO SRL', '000100', 7);
  const no = { inps: false, irpef: false, tfr: false };
  const STR = { 2: 6, 3: 10, 5: 4, 7: 12, 10: 8, 11: 5 }, FERIE = { 1: 8, 4: 16, 6: 8, 8: 88, 12: 24 }, ROL = { 2: 4, 5: 8, 9: 4, 11: 8 };
  const TRAS = { 3: [3, 0, 180], 5: [2, 2, 0], 9: [5, 0, 264], 10: [2, 3, 96] };
  const GIORNI = { 1: [5], 4: [2, 3], 6: [1], 8: [3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 17], 12: [29, 30, 31] };
  let prog = { inps: 0, fiscale: 0, irpef: 0, tfr: 0 }, arrPrec = 0.44, fe = 0, ro = 0; const slips = [];
  const mese = (m, kind = 'mensile') => {
    const paga = m >= 6 ? 1986.55 : 1933.35, pe = [['PAGA BASE', paga], ['SCATTI', 74.37], ['SUPERMIN.', 190]], mens = r2(pe.reduce((t, e) => t + e[1], 0)), h = r5(mens / 173), extra = kind !== 'mensile';
    const voci = [], crediti = [];
    if (extra) voci.push({ k: 'm13', desc: "Tredicesima mensilita'", qty: 12, unit: 'ratei', base: r5(mens / 12), group: 'mensilita' });
    else {
      voci.push({ k: 'ret', desc: 'Retribuzione', qty: 26, unit: 'gg', base: r5(mens / 26) });
      if (FERIE[m]) voci.push({ k: 'ferie', desc: 'Ferie godute', qty: FERIE[m], unit: 'ore', neutra: true, ...no, group: 'assenze' });
      if (ROL[m]) voci.push({ k: 'rol', desc: 'Permessi R.O.L. goduti', qty: ROL[m], unit: 'ore', neutra: true, ...no, group: 'assenze' });
      if (STR[m]) voci.push({ k: 'str25', desc: 'Straordinario 25%', qty: STR[m], unit: 'ore', base: r5(h * 1.25), group: 'straordinari', ore: true });
      if (m === 7) voci.push({ k: 'festl', desc: 'Lavoro festivo 55%', qty: 6, unit: 'ore', base: r5(h * 1.55), group: 'straordinari', ore: true });
      if (TRAS[m]) { const [it, es, km] = TRAS[m];
        voci.push({ k: 'tie', desc: 'Trasferta Italia esente', qty: it, unit: 'gg', base: 46.48, group: 'trasferte', esente: true, ...no });
        if (es) voci.push({ k: 'tee', desc: 'Trasferta estero esente', qty: es, unit: 'gg', base: 77.47, group: 'trasferte', esente: true, ...no }, { k: 'tem', desc: 'Trasferta estero imponibile', qty: es, unit: 'gg', base: 7.53, group: 'trasferte', tfr: false });
        if (km) voci.push({ k: 'km', desc: 'Rimborso km auto propria', qty: km, unit: 'km', base: 0.4431, group: 'trasferte', esente: true, ...no }); }
      if (m === 6) voci.push({ k: 'pdr', desc: 'Premio di risultato 2025', amount: 1150, sost: 1, group: 'premi', tfr: false });
      if (m === 7) crediti.push({ k: 'r730', desc: 'Rimborso IRPEF mod. 730/2026', amount: 486 });
      fe = r5(fe + 160 / 12 - (FERIE[m] ?? 0)); ro = r5(ro + 6 - (ROL[m] ?? 0));
    }
    const usati = (o) => Object.entries(o).reduce((t, [k, v]) => t + (+k <= m ? v : 0), 0);
    const s = compute({ id: `demo-${m}-${kind}`, year: 2026, month: m, kind, R: 27500, person, company, prog, payElements: pe, voci, crediti, conguaglio: m === 12 && !extra,
      inps: [{ k: 'ivs', desc: 'Contributo IVS', rate: 9.19 }, { k: 'cigs', desc: 'Contributo CIGS', rate: 0.3 }], prev: extra ? [] : [{ k: 'prev', desc: 'Contributo Fondo Cometa', rate: 1.2 }],
      add: extra ? [] : addizionali({ redditoPrec: 28350, reg: 1.73, com: 0.8, month: m }), arrPrec: extra ? 0 : arrPrec, tfrFondo: 13480.26, tfrAFondo: undefined, oreStr: (STR[m] ?? 0) + (m === 7 ? 6 : 0), cal: extra ? {} : { FE: GIORNI[m] ?? [], TR: [] },
      leave: extra ? [] : [{ kind: 'ferie', label: 'Ferie', prev: 32, accrued: r5((160 / 12) * m), used: usati(FERIE) }, { kind: 'rol', label: 'Perm.R.O.L', prev: 10, accrued: 6 * m, used: usati(ROL) }],
      note: ['Cedolino di esempio: persona, azienda e importi sono inventati.'] });
    prog = s.progr; if (!extra) arrPrec = s.arrAtt; slips.push(s);
  };
  for (let m = 1; m <= 11; m++) mese(m);
  mese(12, 'tredicesima'); mese(12);
  const outs = slips.map((s) => zucchetti(s));
  return { pages: outs.map((o, i) => o.pages[0].tokens(i + 1)), docs: outs.map((o, i) => expectedDoc(slips[i], o)), slips };
}
