// Casi del corpus. Persone, aziende e codici sono inventati (comune "X9xx" inesistente, partite IVA non valide).
import { compute, withYear, addizionali, finto, r2, r5 } from './payroll.mjs';
import * as L from './layouts.mjs';

export const pers = (nome, matricola, nato, donna, assunto, qualifica, livello, ccnl, extra = {}) => {
  const [cognome, ...n] = nome.split('|'); const comune = 'X9' + String((matricola * 7) % 90 + 10);
  return { nome: `${cognome} ${n.join(' ')}`, matricola: String(matricola).padStart(7, '0'), nato, assunto, qualifica, livello, ccnl, sesso: donna ? 'F' : 'M', cf: finto(cognome.replace(/[ ']/g, ''), n.join(''), ...nato, donna, comune), ...extra };
};
export const azi = (nome, codice, i) => ({ nome, codice, cf: `9999999${String(1000 + i)}`, inps: `00000${String(10000 + i)}/00`, inail: `0000${1000 + i}/00`, indirizzo: `Via Inesistente ${i} - 00000 Fantasia (XX)` });

const ret = (mens, desc = 'Retribuzione', qty = 26) => ({ k: 'ret', desc, qty, unit: 'gg', base: r5(mens / qty) });
const orario = (ore, base, desc) => ({ k: 'ret', desc, qty: ore, unit: 'ore', base });
const ore = (k, desc, q, tariffa, perc, extra = {}) => ({ k, desc, qty: q, unit: 'ore', base: r5(tariffa * (1 + perc / 100)), group: 'straordinari', ore: true, ...extra });
const IVS = (d = 'Contributo IVS', rate = 9.19) => ({ k: 'ivs', desc: d, rate });
const CIGS = (d = 'Contributo CIGS') => ({ k: 'cigs', desc: d, rate: 0.3 });
const esente = { inps: false, irpef: false, tfr: false };

const list = [];
const caso = (id, family, layout, input, opts = {}) => list.push({ id, family, layout, input, opts });

caso('01-zucchetti-classico-mar2026', 'Zucchetti classico', L.zucchetti, {
  year: 2026, month: 3, R: 27400,
  person: pers("BRENTAZZI|OTTAVIA", 45, [12, 4, 1988], true, [1, 3, 2018], 'Impiegato', '4 Livello', 'METALMECCANICI IND.'), company: azi('OFFICINE CHIMERA SRL', '000123', 11),
  payElements: [['PAGA BASE', 1890.46], ['SCATTI', 62.18], ['CONTING.', 0], ['E.D.R.', 10.33], ['SUPERMIN.', 210]].filter((e) => e[1]),
  voci: [ret(2172.97), { k: 'ferie', desc: 'Ferie godute', qty: 16, unit: 'ore', neutra: true, base: undefined, inps: false, irpef: false, tfr: false, group: 'assenze' }],
  inps: [IVS(), CIGS()], prev: [{ k: 'prev', desc: 'Contributo Fondo Cometa', rate: 1.2 }], tfrAFondo: 'Fondo Cometa',
  dittaRows: [{ k: 'prevd', desc: 'Contributo Fondo Cometa C/Ditta', base: 47.81 }],
  add: addizionali({ redditoPrec: 26910, reg: 1.73, com: 0.8, month: 3 }), altre: [{ k: 'sind', desc: 'Trattenuta sindacale', amount: 19.87 }],
  arrPrec: 0.41, tfrFondo: 9512.77, cal: { FE: [19, 20] },
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 41.33333, accrued: 40, used: 16 }, { kind: 'exfest', label: 'Perm.Ex-Fs', prev: 8, accrued: 8 }, { kind: 'rol', label: 'Perm.R.O.L', prev: 3.5, accrued: 18, used: 6 }],
});

caso('02-zucchetti-esse-glifi-ott2025', 'Zucchetti, "s" al posto degli spazi e codici a glifi', L.zucchetti, {
  year: 2025, month: 10, R: 22100,
  person: pers('DELL\'ORSETTO|GIANVITO', 318, [3, 11, 1995], false, [15, 9, 2021], 'Impiegato', '5 Livello', 'COMMERCIO CONFCOMM.'), company: azi('EMPORIO LUNA STORTA SNC', '000731', 23),
  payElements: [['PAGA BASE', 1053.88], ['CONTING.', 521.94], ['TERZO ELEM.', 2.07], ['SCATTI', 20.66]],
  voci: [ret(1598.55), ore('str15', 'Straordinario 15%', 6, 9.51518, 15), { k: 'fest', desc: 'Domeniche lavorate magg.30%', qty: 8, unit: 'ore', base: 2.85455, group: 'straordinari' }],
  inps: [IVS(), { k: 'fis', desc: 'Contributo FIS', rate: 0.26667 }], add: addizionali({ redditoPrec: 21050, reg: 1.23, com: 0.6, month: 10 }),
  altre: [{ k: 'est', desc: 'Contributo Fondo EST', amount: 2 }], arrPrec: 0.18, tfrFondo: 4870.02, oreStr: 6, cal: { PR: [9] },
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 22.66667, accrued: 144.44444, used: 120 }, { kind: 'exfest', label: 'Perm.Ex-Fs', accrued: 26.66667, used: 24 }],
}, { esse: true, glifi: true });

caso('03-hornet-mag2026', 'Zucchetti HR (Hornet), 2 pagine', L.hornet, {
  year: 2026, month: 5, R: 36300, arr: 'dentro',
  person: pers('QUARTAPELLE|TESEO', 90417, [27, 8, 1981], false, [2, 5, 2012], 'Impiegato tecnico', '3S', 'TERZIARIO'), company: azi('CANTIERI NUVOLARI SPA', '77', 31),
  voci: [{ k: 'ret', desc: 'Retrib. ordinaria', qty: 30, unit: 'gg', base: 95.21333 }, ore('str15', 'Straordinario diurno', 4, 16.98, 15), { k: 'rep', desc: "Indennita' reperibilita'", qty: 5, unit: 'gg', base: 18.5, group: 'indennita' }],
  inps: [IVS(), CIGS('Contributo CIGS'), { k: 'fis', desc: "Fondo solidarieta'", rate: 0.26667 }], add: addizionali({ redditoPrec: 35240, reg: 1.58, com: 0.8, month: 5 }),
  altre: [{ k: 'sind', desc: 'Quota associativa sindacale', amount: 21.4 }], arrPrec: 0.63, oreStr: 4, tfrFondo: 31077.4, cal: { FE: [29] }, figurativi: [{ code: 'Z7139', desc: 'TFR maturato', quotaTfr: true }],
  leave: [{ kind: 'ferie', label: 'Ferie', unit: 'giorni', prev: 6, accrued: 10.833, used: 1 }, { kind: 'rol', label: 'Rol', prev: 12, accrued: 30, used: 0 }, { kind: 'exfest', label: 'Ex fest', accrued: 13.333, used: 8 }, { kind: 'bancaore', label: 'B.ore', prev: 2.5 }],
});

caso('04-sistemi-job-feb2026', 'Sistemi JOB, INPS e IRPEF solo nei riquadri', L.sistemi, {
  year: 2026, month: 2, R: 21900, arr: 'box',
  person: pers('PAVONCELLO|SELENE', 12, [9, 1, 1992], true, [4, 11, 2019], 'OPERAIO SPECIALIZZATO', '4', 'LEGNO ARTIGIANATO'), company: azi('FALEGNAMERIA IL TARLO DI P. INVENTATI', '41', 47),
  payElements: [['MINIMO', 1571.42], ['AUM.PER.ANZ.', 25.56], ['SUPERMINIMO', 95]],
  voci: [ret(1691.98, 'Retribuzione ordinaria'), { k: 'ferie', desc: 'Ferie godute', qty: 16, unit: 'ore', neutra: true, ...esente, group: 'assenze' }, ore('str25', 'Lavoro straordinario 25%', 5, 9.78023, 25), { k: 'mensa', desc: "Indennita' di mensa", qty: 18, unit: 'gg', base: 3.1, group: 'indennita' }],
  infoComp: [{ desc: 'Ferie anno precedente valore', amount: 412.6 }, { desc: 'Imponibile contr. ditta', amount: 1809 }],
  inps: [IVS('INPS'), { k: 'fis', desc: 'FSBA', rate: 0.15 }], add: addizionali({ redditoPrec: 20480, reg: 1.4, com: 0.7, month: 2 }),
  altre: [{ k: 'sind', desc: 'Contributo sindacale', amount: 15.92 }], arrPrec: 0.27, cal: { FE: [5, 6] }, note: ['Il valore delle ferie residue è indicato a titolo informativo.'],
  leave: [{ kind: 'ferie', prev: 34.5, accrued: 26.667, used: 16 }, { kind: 'rol', prev: 7.25, accrued: 2.667, used: 0 }, { kind: 'exfest', prev: 0, accrued: 5.333, used: 0 }],
});

caso('05-sistemi-job-dic2025-conguaglio', 'Sistemi JOB, dicembre con riquadri mese e anno', L.sistemi, {
  year: 2025, month: 12, R: 22500, arr: 'box', conguaglio: true, prog13: true,
  person: pers('STRAMBELLI|CORRADO', 7, [30, 6, 1979], false, [10, 1, 2008], 'IMPIEGATO', '3', 'TESSILE INDUSTRIA'), company: azi('TESSITURA ARIANNA SRL', '58', 52),
  payElements: [['MINIMO', 1902.11], ['AUM.PER.ANZ.', 61.98], ['E.D.R.', 10.33]],
  voci: [ret(1974.42, 'Retribuzione ordinaria'), { k: 'fest', desc: "Festivita' non goduta", qty: 8, unit: 'ore', base: 11.41283, group: 'base' }], vociAnno: [ret(2046.13)],
  inps: [IVS('INPS'), CIGS('CIGS')], altre: [], arrPrec: 0.52, cal: { FE: [24, 29, 30, 31] },
  leave: [{ kind: 'ferie', prev: 18, accrued: 160, used: 152 }, { kind: 'rol', prev: 0, accrued: 32, used: 28 }, { kind: 'exfest', prev: 4, accrued: 32, used: 32 }],
});

caso('06-teamsystem-riquadri-apr2026', 'TeamSystem 3a, riquadri, calendario a destra, assenze negative', L.teamsystemA, {
  year: 2026, month: 4, R: 20900, arr: 'box',
  person: pers('MOZZARIBALDI|ERMETE', 233, [18, 2, 1985], false, [7, 6, 2016], 'OPERAIO COMUNE', '5', 'TERZIARIO'), company: azi('MAGAZZINI PETTIROSSO SRL', '204', 61),
  payElements: [['PAGA BASE', 1540, 1512], ['SUPERMIN.', 90, 90], ['SCATTI', 41.6, 41.6]],
  voci: [orario(176, 9.9500, 'Lavoro ordinario ore'), { k: 'ass', desc: 'Assenze (ore)', qty: 16, unit: 'ore', base: -9.95, group: 'assenze' }, { k: 'ferie', desc: 'Ferie godute', qty: 16, unit: 'ore', base: 9.95, group: 'assenze' }, { k: 'tie', desc: 'Trasferta Italia', qty: 3, unit: 'gg', base: 30.98, group: 'trasferte', esente: true, ...esente }, ore('str25', 'Lavoro straordinario 25%', 7, 9.95, 25)],
  statistiche: [{ code: '9001', desc: 'Ore ordinarie anno', stat: 688 }, { code: '9002', desc: 'Costo ore str.', stat: 113.2 }], inps: [IVS('IVS'), CIGS('CIGS')],
  add: addizionali({ redditoPrec: 20110, reg: 1.23, com: 0.8, month: 4 }), altre: [{ k: 'sind', desc: 'Sindacato', amount: 17.6 }], arrPrec: 0.29, cal: { FE: [16, 17] },
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 52, accrued: 57.68, used: 16 }, { kind: 'permessi', label: 'Permessi', prev: 4, accrued: 10.67, used: 0 }, { kind: 'rol', label: 'Rol', prev: 0, accrued: 12, used: 9 }],
});

const mGg = 1987.4 / 26; const mInps = r2(5 * mGg * 0.5);
caso('07-teamsystem-voci-malattia-gen2026', 'TeamSystem 3b, malattia INPS e integrazione ditta', L.teamsystemB, {
  year: 2026, month: 1, R: 25100, giorni: 31,
  person: pers('ZANFROGNINI|ILARIA MATILDE', 1021, [21, 9, 1990], true, [1, 10, 2015], 'Impiegata 3 livello', '3', 'TERZIARIO CONFCOMMERCIO'), company: azi('LIBRERIE CARTAPESTA SPA', '9', 73),
  payElements: [['PAGA BASE', 1862.4], ['SUPERMINIMO', 80], ['SCATTI', 45]],
  voci: [{ k: 'ret', desc: 'Retribuzione ordinaria', qty: 26, unit: 'gg', base: 76.43846 }, { k: 'ass', desc: 'Assenza per malattia', qty: 8, unit: 'gg', base: -76.43846, group: 'assenze' },
    { k: 'car', desc: 'Carenza malattia c/ditta', qty: 3, unit: 'gg', base: 76.43846, group: 'assenze' }, { k: 'malinps', desc: "Indennita' malattia INPS 50%", qty: 5, unit: 'gg', base: r5(mGg * 0.5), group: 'assenze', inps: false },
    { k: 'malditta', desc: 'Integrazione malattia ditta', amount: r2(5 * mGg - mInps / (1 - 0.0919)), group: 'assenze' }], vociAnno: [ret(1987.4)],
  inps: [IVS('Contributo IVS'), { k: 'fis', desc: 'Contributo FIS', rate: 0.2667 }], add: addizionali({ redditoPrec: 24890, reg: 1.62, com: 0.8, month: 1 }),
  altre: [{ k: 'est', desc: 'Fondo EST c/dip.', amount: 2 }], arrPrec: 0.09, tfrFondo: 15224.9, cal: { MA: [12, 13, 14, 15, 16, 19, 20, 21] }, note: ['Certificato medico n. 000000417 dal 12/01/2026 al 19/01/2026'],
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 61.5, accrued: 14.44 }, { kind: 'rol', label: 'Permessi ROL', prev: 9, accrued: 6 }, { kind: 'exfest', label: "Ex festivita'", prev: 0, accrued: 2.67 }],
});

caso('08-adp-storico-nov2025', 'ADP storico, due pagine, etichette spaziate', L.adp, {
  year: 2025, month: 11, R: 33900,
  person: pers('CASTELBUFFO|LEANDRA', 5518, [6, 12, 1983], true, [1, 3, 2004], 'Impiegata', '6', 'CHIMICI'), company: azi('LABORATORI PIRITE SPA', '12', 84),
  payElements: [['MINIMO', 2204.5], ['CONTING.', 0], ['SCATTI', 88.44], ['SUPERMINIMO', 260]].filter((e) => e[1]),
  voci: [{ k: 'ret', desc: 'Retribuzione base', qty: 26, unit: 'gg', base: 98.19 }, ore('str30', 'Straordinario feriale 30%', 9, 14.75688, 30), { k: 'turno', desc: "Indennita' turno", qty: 12, unit: 'gg', base: 7.25, group: 'straordinari' }],
  inps: [IVS('Contributo IVS'), { k: 'fis', desc: "Fondo solidarieta'", rate: 0.3 }], add: addizionali({ redditoPrec: 33020, reg: 1.58, com: 0.8, month: 11 }),
  altre: [{ k: 'sind', desc: 'Contrib. sindacale', amount: 25.53 }, { k: 'prestito', desc: 'Rata prestito aziendale', amount: 150 }], arrPrec: 0.44, tfrFondo: 41203.18, oreLav: 160,
  leave: [{ kind: 'ferie', label: 'Ferie gg', unit: 'giorni', prev: 5, spettanti: 26, accrued: 23.83, used: 21 }, { kind: 'rol', label: 'Par ore', prev: 0, spettanti: 40, accrued: 36.67, used: 24 }],
});

caso('09-noipa-ott2025', 'NoiPA, riepilogo e dettaglio', L.noipa, {
  year: 2025, month: 10, R: 25300, arr: null, inpsNoRound: true,
  person: pers('FIORDALISI|EUGENIO', 4417, [14, 3, 1977], false, [1, 9, 2011], 'Docente scuola secondaria II grado', 'KA08 fascia 9', 'ISTRUZIONE E RICERCA'), company: azi("ISTITUTO SUPERIORE 'A. DELLE NEBBIE'", '-', 90),
  voci: [{ code: 'A001', desc: 'Stipendio tabellare', amount: 1938.74 }, { code: 'A025', desc: "Retribuzione professionale docenti", amount: 194.8, group: 'indennita' }, { code: 'A071', desc: "Indennita' di vacanza contrattuale", amount: 19.39 }, { code: 'B310', desc: 'Ore eccedenti sostituzione colleghi', amount: 118.26, accessoria: true, group: 'straordinari', periodo: '09/2025' }],
  inps: [{ code: 'R801', desc: 'Ritenuta pensione INPDAP', rate: 8.8 }, { code: 'R804', desc: 'Fondo credito', rate: 0.35 }, { code: 'R802', desc: 'Opera di previdenza TFR', rate: 2, baseShare: 0.8 }],
  add: addizionali({ redditoPrec: 24870, reg: 1.73, com: 0.8, month: 10 }).map((a, i) => ({ ...a, code: ['ADR', 'ADC', 'ADA'][i] })), altre: [{ code: 'S120', desc: 'Contributo sindacale delega', amount: 9.7 }],
});

caso('10-colf-giu2026', 'Lavoro domestico', L.colf, {
  year: 2026, month: 6, R: 0, noIrpef: true, arr: 'box', payElements: [['PAGA ORARIA', 8.4]],
  person: pers('TARANTASIO|MIRELA', 1, [25, 5, 1974], true, [8, 1, 2020], 'Colf', 'B', 'DOMESTICO'), company: { ...azi('PERBELLINI IMMAGINARI ADALGISA', '1', 99), cf: finto('PERBELLINI', 'ADALGISA', 4, 10, 1951, true, 'X917') },
  voci: [{ desc: 'Ore ordinarie', qty: 84, unit: 'ore', base: 8.4 }, { desc: 'Straordinario 25%', qty: 3, unit: 'ore', base: 10.5, group: 'straordinari', ore: true }, { desc: 'Festività 2 giugno', qty: 4, unit: 'ore', base: 8.4 }],
  figurativi: [{ desc: 'Vitto e alloggio (indennità sostitutiva)', qty: 21, unit: 'gg', base: 2.33, figurativo: 48.93 }],
  inps: [{ k: 'ivs', desc: 'Contributi INPS a carico lavoratore', qty: 91, unit: 'ore', base: 0.43, amount: 39.13 }, { k: 'cassa', desc: 'Contributo CAS.SA.COLF', qty: 91, unit: 'ore', base: 0.02, amount: 1.82 }], rateo13: 64.75,
});

caso('11-generico-apprendista-set2025', 'Fornitore ignoto, colonna unica con meno finale, apprendista', L.genericoUnico, {
  year: 2025, month: 9, R: 14300, ti: true, somma: 5.3, arr: 'box',
  person: pers('GIROTONDI|SVEVA', 88, [2, 7, 2004], true, [3, 2, 2025], 'Apprendista professionalizzante', '6', 'PUBBLICI ESERCIZI'), company: azi('BAR GELATERIA SATURNO SAS', '3', 15),
  voci: [orario(172, 6.61, 'Retribuzione ordinaria'), { desc: 'Maggiorazione lavoro notturno', qty: 14, unit: 'ore', base: 1.6525, group: 'straordinari' }, ore('str', 'Lavoro straordinario 30%', 5, 6.61, 30)],
  inps: [{ k: 'ivs', desc: 'Contributo INPS apprendisti', rate: 5.84 }], altre: [{ desc: 'Trattenuta divisa', amount: 12.5 }, { desc: 'Recupero anticipo contanti', amount: 150.35 }], tfrFondo: 0,
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 0, accrued: 115.56, used: 80 }, { kind: 'permessi', label: 'Permessi', prev: 0, accrued: 21.33, used: 6 }],
});

caso('12-generico-dirigente-lug2026', 'Fornitore ignoto, COMPETENZE per prima colonna, pagina ruotata, dirigente', L.genericoCompetenzePrima, {
  year: 2026, month: 7, R: 88000, agg1: 'Contributo aggiuntivo 1%', arr: 'box',
  person: pers('VALDINFERNO|ATTILIO MARIA', 3, [11, 10, 1968], false, [1, 2, 2003], 'Dirigente', 'DIR', 'DIRIGENTI INDUSTRIA'), company: azi('ACCIAIERIE ATLANTIDE SPA', '2', 4),
  payElements: [['Minimo contrattuale', 6153.85], ['Superminimo individuale', 1120], ['Aumento anzianita', 129.11]],
  voci: [{ desc: 'Stipendio mensile', qty: 26, unit: 'gg', amount: 7402.96 }, { desc: 'Fringe benefit auto uso promiscuo', amount: 287.41, group: 'benefit', tfr: false }, { desc: 'Polizza infortuni extraprofessionale', figurativo: 38.12, neutra: true, inps: false, irpef: false, tfr: false, group: 'benefit' }],
  inps: [IVS('Contributo IVS')], prev: [{ desc: 'Contributo Previndai 4%', rate: 4 }], add: addizionali({ redditoPrec: 91200, reg: 3.23, com: 0.9, month: 7 }),
  altre: [{ desc: 'Contributo FASI dirigente', amount: 100 }, { desc: 'Storno fringe benefit auto', amount: 287.41 }], tfrFondo: 118420.55,
  leave: [{ kind: 'ferie', label: 'Ferie', unit: 'giorni', prev: 14, accrued: 17.5, used: 9 }],
});

caso('13-zucchetti-tredicesima-2025', 'Zucchetti, cedolino di tredicesima', L.zucchetti, {
  year: 2025, month: 12, kind: 'tredicesima', R: 27100,
  person: pers('BRENTAZZI|OTTAVIA', 45, [12, 4, 1988], true, [1, 3, 2018], 'Impiegato', '4 Livello', 'METALMECCANICI IND.'), company: azi('OFFICINE CHIMERA SRL', '000123', 11), payElements: [['PAGA BASE', 1848.2], ['SCATTI', 62.18], ['E.D.R.', 10.33], ['SUPERMIN.', 210]],
  voci: [{ k: 'm13', desc: "Tredicesima mensilita'", qty: 12, unit: 'ratei', base: 177.55917, group: 'mensilita' }], vociAnno: [ret(2130.71)], inps: [IVS('Contributo IVS 13ma'), CIGS('Contributo CIGS 13ma')], arrPrec: 0, tfrFondo: 7605.21, leave: [],
});

caso('14-zucchetti-dic2025-conguaglio', 'Zucchetti, dicembre con conguaglio e rivalutazione TFR', L.zucchetti, {
  year: 2025, month: 12, R: 31100, conguaglio: true, prog13: true,
  person: pers('MONTELUPONI|DIEGO', 262, [17, 3, 1986], false, [4, 4, 2011], 'Operaio', '3 Livello', 'ALIMENTARI IND.'), company: azi('MOLINI BORGOVENTO SPA', '000088', 35), payElements: [['PAGA BASE', 1932.6], ['CONTING.', 525.61], ['SCATTI', 77.1], ['SUPERMIN.', 60]],
  voci: [ret(2595.31), ore('str25', 'Straordinario 25%', 10, 15.00179, 25), ore('festl', 'Lavoro festivo 50%', 8, 15.00179, 50), { k: 'fest', desc: "Festivita' 8 dicembre", neutra: true, qty: 8, unit: 'ore', ...esente, group: 'base' }], vociAnno: [ret(2688.4)],
  inps: [IVS(), CIGS()], arrPrec: 0.77, tfrFondo: 24110.63, rival: r2(24110.63 * 0.02311148), impRival: r2(r2(24110.63 * 0.02311148) * 0.17), oreStr: 18, cal: { FE: [29, 30, 31] },
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 12, accrued: 173.33333, used: 160 }, { kind: 'rol', label: 'Perm.R.O.L', prev: 5.25, accrued: 60, used: 44 }],
});

caso('15-zucchetti-trasferte-straord-apr2026', 'Zucchetti, trasferte Italia ed estero, km, notturno e festivo', L.zucchetti, {
  year: 2026, month: 4, R: 38600,
  person: pers('SCARPANTIBUS|RUGGERO', 611, [8, 8, 1984], false, [20, 6, 2014], 'Tecnico trasfertista', '5S Livello', 'METALMECCANICI IND.'), company: azi('MONTAGGI IPOTETICI SRL', '000455', 28), payElements: [['PAGA BASE', 2246.12], ['SCATTI', 87.5], ['SUPERMIN.', 480]],
  voci: [ret(2813.62), ore('str25', 'Straordinario 25%', 12, 16.26370, 25), ore('str50', 'Straordinario 50%', 6, 16.2637, 50), { k: 'nott', desc: 'Magg. lavoro notturno 20%', qty: 16, unit: 'ore', base: 3.25274, group: 'straordinari' }, ore('festl', 'Lavoro festivo', 8, 16.2637, 55),
    { k: 'tie', desc: 'Trasferta Italia esente', qty: 6, unit: 'gg', base: 46.48, group: 'trasferte', esente: true, ...esente }, { k: 'tim', desc: 'Trasferta Italia imponibile', qty: 6, unit: 'gg', base: 8.52, group: 'trasferte', tfr: false },
    { k: 'tee', desc: 'Trasferta estero esente', qty: 4, unit: 'gg', base: 77.47, group: 'trasferte', esente: true, ...esente }, { k: 'tem', desc: 'Trasferta estero imponibile', qty: 4, unit: 'gg', base: 12.53, group: 'trasferte', tfr: false },
    { k: 'km', desc: 'Rimborso km auto propria', qty: 412, unit: 'km', base: 0.4527, group: 'trasferte', esente: true, ...esente }],
  inps: [IVS(), CIGS()], add: addizionali({ redditoPrec: 37900, reg: 1.73, com: 0.8, month: 4 }), arrPrec: 0.05, oreStr: 26, tfrFondo: 22931.8, cal: { TR: [7, 8, 9, 14, 15, 16, 21, 22, 23, 24] },
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 88, accrued: 53.33333 }, { kind: 'rol', label: 'Perm.R.O.L', prev: 11.5, accrued: 24, used: 2 }],
});

caso('16-foglio-parttime-cessione-nov2025', 'Foglio retribuzione, part-time con cessione del quinto', L.foglio, {
  year: 2025, month: 11, R: 15900, somma: 4.8, arr: 'box',
  person: pers('PENNACCHIOTTI|ROSALBA', 72, [23, 1, 1971], true, [12, 5, 2009], 'Impiegata d\'ordine', '4', 'STUDI PROFESSIONALI', { pt: 62.5 }), company: azi('STUDIO ASSOCIATO CERBERO E FURIE', '6', 19), payElements: [],
  voci: [{ desc: 'Retribuzione ordinaria', qty: 106.25, unit: 'ore', base: 11.27647 }, { desc: 'Lavoro supplementare 35%', qty: 7, unit: 'ore', base: r5(11.27647 * 1.35), group: 'straordinari', ore: true }, { desc: 'Permesso L.104/92 INPS', qty: 10, unit: 'ore', base: 11.27647, group: 'assenze', inps: false }], vociAnno: [orario(116.25, 11.27647, 'Retribuzione ordinaria')],
  inps: [IVS('Contributo INPS')], add: addizionali({ redditoPrec: 15600, reg: 1.23, com: 0.5, month: 11 }), altre: [{ desc: 'Cessione del quinto dello stipendio', amount: 215, testo: 'rata 41/120' }, { desc: 'Pignoramento presso terzi', amount: 60 }], tfrFondo: 13350.71,
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 6.5, accrued: 99.17, used: 75 }, { kind: 'permessi', label: 'Permessi', prev: 0, accrued: 22.92, used: 20 }],
});

{ // Tre mesi in un unico PDF.
  const person = pers('ABBONDANTIERI|LUDOVICO', 154, [19, 5, 1993], false, [1, 2, 2022], 'Impiegato', '4 Livello', 'COMMERCIO CONFCOMM.'), company = azi('TIPOGRAFIA REFUSO SRL', '000301', 41);
  let prog, arrPrec = 0.36; const slips = [];
  for (const m of [1, 2, 3]) {
    const s = compute({ id: '17', year: 2026, month: m, R: 23900, person, company, prog, payElements: [['PAGA BASE', 1330.5], ['CONTING.', 524.22], ['SUPERMIN.', 55]],
      voci: [ret(1909.72), ...(m === 2 ? [ore('str15', 'Straordinario 15%', 11, 11.36738, 15)] : []), ...(m === 3 ? [{ k: 'tie', desc: 'Trasferta Italia esente', qty: 2, unit: 'gg', base: 46.48, group: 'trasferte', esente: true, ...esente }] : [])],
      inps: [IVS(), { k: 'fis', desc: 'Contributo FIS', rate: 0.26667 }], add: addizionali({ redditoPrec: 23410, reg: 1.23, com: 0.8, month: m }), altre: [{ k: 'est', desc: 'Contributo Fondo EST', amount: 2 }], arrPrec, tfrFondo: 6218.4, oreStr: m === 2 ? 11 : 0,
      leave: [{ kind: 'ferie', label: 'Ferie', prev: 30, accrued: r5(14.44444 * m), used: m === 3 ? 8 : 0 }, { kind: 'rol', label: 'Perm.R.O.L', prev: 4, accrued: r5(4.66667 * m) }], cal: m === 3 ? { FE: [6] } : {} });
    slips.push(s); prog = s.progr; arrPrec = s.arrAtt;
  }
  list.push({ id: '17-zucchetti-tre-mesi-2026', family: 'Zucchetti, un PDF con tre mesi', layout: L.zucchetti, slips, opts: {} });
}

caso('18-lul-neutra-sostitutive-mag2026', 'LUL a colonna neutra, imposte sostitutive 2026 del 5% e 15%', L.neutra, {
  year: 2026, month: 5, R: 26900,
  person: pers('CROCEFIESCHI|NIVES', 509, [28, 2, 1989], true, [9, 9, 2013], 'Operaia turnista', 'C2', 'GOMMA PLASTICA INDUSTRIA'), company: azi('STAMPAGGI MERAVIGLIA SPA', '18', 66), payElements: [['MINIMO TABELLARE', 1988.3], ['SCATTI', 51.2], ['SUPERMINIMO', 74]],
  voci: [ret(2113.5, 'Retribuzione mensile'), { desc: 'Incremento rinnovo CCNL 2025', amount: 96.4, sost: 5 }, { desc: 'Magg. lavoro notturno a turni 30%', qty: 48, unit: 'ore', base: 3.66503, sost: 15, group: 'straordinari' }, ore('x', 'Straordinario festivo 60%', 6, 12.21676, 60, { sost: 15 }), ore('y', 'Straordinario diurno 25%', 4, 12.21676, 25)], vociAnno: [ret(2209.9)],
  inps: [IVS('Contributo INPS'), CIGS('Contributo CIGS')], add: addizionali({ redditoPrec: 26120, reg: 1.4, com: 0.8, month: 5 }), arrPrec: 0.31, tfrFondo: 19870.04, cal: { N: [4, 5, 6, 7, 8, 18] }, note: ['Imposte sostitutive ai sensi della L. 199/2025, art. 1, commi 7 e 10.'],
  leave: [{ kind: 'ferie', label: 'Ferie', prev: 24, accrued: 66.67, used: 8 }, { kind: 'rol', label: 'Riduz. orario', prev: 0, accrued: 21.67, used: 0 }],
});

export const CASES = list.map((c) => ({ ...c, slips: c.slips ?? [withYear({ ...c.input, id: c.id })] }));

const pn = pers('CASTELBUFFO|LEANDRA', 5518, [6, 12, 1983], true, [1, 3, 2004], 'Impiegata', '6', 'CHIMICI'), an = azi('LABORATORI PIRITE SPA', '12', 84);
export const NEGATIVES = [
  { id: '90-negativo-cu2026', family: 'Certificazione Unica', kind: 'cu', pages: () => L.certificazioneUnica(pn, an, 2026) },
  { id: '91-negativo-pensione', family: 'Cedolino di pensione INPS', kind: 'pensione', pages: () => L.cedolinoPensione(pers('ANTICAGLIA|EVARISTO', 41, [5, 4, 1952], false, [1, 1, 2017], '', '', ''), 3, 2026) },
  { id: '92-negativo-cartellino', family: 'Cartellino presenze', kind: 'presenze', pages: () => L.cartellino(pn, an, 3, 2026) },
  { id: '93-negativo-f24', family: 'Modello F24', kind: 'f24', pages: () => L.f24(an, 2025) },
];
