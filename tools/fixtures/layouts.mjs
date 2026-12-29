// Moduli sintetici ispirati alle famiglie descritte nelle note di ricerca. Nessun modulo e' la copia di un originale.
// Ogni funzione riceve un cedolino calcolato e restituisce { pages, exp, absent, boxSecs, software }:
// exp = percorso -> valore atteso (o elenco di valori accettabili) per i soli campi davvero stampati.
import { Page, textWidth } from './pdf.mjs';
import { MESI, daysIn, r2, sum } from './payroll.mjs';

export const num = (x, d = 2, dots = true) => {
  if (x === undefined || x === null) return '';
  let [i, f] = Math.abs(x).toFixed(d).split('.');
  if (dots) i = i.replace(/\B(?=(\d{3})+$)/g, '.');
  return (x < 0 ? '-' : '') + i + (f ? ',' + f : '');
};
const date = ([g, m, a], s = '/') => [String(g).padStart(2, '0'), String(m).padStart(2, '0'), a].join(s);
const UP = (s) => s.toUpperCase();

function cell(p, x, y, w, h, label, val, { al = 'r', fs = 7.5, lfs = 5, f = 'H', lf = 'H', box = true, cs = 0, dy = 0, lcs = 0 } = {}) {
  if (box) p.rect(x, y, w, h);
  p.text(x + 2, y + lfs + 1.2, label, { fs: lfs, f: lf, cs: lcs });
  if (val !== undefined && val !== '') p.text(al === 'r' ? x + w - 3 : al === 'c' ? x + w / 2 : x + 3, y + h - 3 + dy, val, { fs, al, f, cs });
}
// Fila di celle: [larghezza, etichetta, valore, opzioni]
function band(p, x, y, h, cells, opts = {}) {
  for (const [w, l, v, o] of cells) { cell(p, x, y, w, h, l, v, { ...opts, ...o }); x += w; }
  return y + h;
}

const EASTER = { 2025: [4, 21], 2026: [4, 6] };
export function giorno(s, d) {
  const dow = new Date(Date.UTC(s.year, s.month - 1, d)).getUTCDay();
  const fest = ['1/1', '6/1', '25/4', '1/5', '2/6', '15/8', '1/11', '8/12', '25/12', '26/12'].includes(`${d}/${s.month}`) || EASTER[s.year]?.join() === `${s.month},${d}`;
  const sigla = Object.entries(s.cal ?? {}).find(([, ds]) => ds.includes(d))?.[0];
  return { d, dow, riposo: dow === 0 || dow === 6, fest, sigla, l: 'DLMMGVS'[dow] };
}
function calendarioRiga(p, x, y, w, s, ore = '8,00') {
  const n = daysIn(s.year, s.month), cw = w / 31;
  for (let d = 1; d <= n; d++) {
    const g = giorno(s, d), cx = x + (d - 1) * cw;
    p.rect(cx, y, cw, 25, { lw: 0.25 });
    p.text(cx + cw / 2, y + 6, `${d}`, { fs: 5, al: 'c' });
    p.text(cx + cw / 2, y + 14, g.fest ? 'F' : g.riposo ? (g.dow ? 'S' : 'D') : g.sigla ? '' : ore, { fs: 4.6, al: 'c' });
    p.text(cx + cw / 2, y + 22, g.sigla ?? '', { fs: 4.8, al: 'c' });
  }
}

const COD = {
  zucchetti: { ret: 'Z00001', ferie: 'Z00250', rol: 'Z00255', fest: 'Z00240', str15: '000115', str25: '000125', str50: '000150', nott: '000171', festl: '000181', tie: '000310', tim: '000311', tee: '000320', tem: '000321', km: '000340', ivs: 'Z00000', cigs: 'Z00087', fis: 'Z00054', est: 'Z31000', prev: 'Z20000', prevd: 'Z20003', tfrf: 'Z20008', irpef: 'F03020', imp: 'F02000', lorda: 'F02010', detr: 'F02500', detr2: 'F02801', addreg: 'F09110', addcom: 'F09130', addacc: 'F09140', sost5: 'F03325', sost15: 'F03327', sost1: 'F03330', cong: 'F03030', arrprec: 'ZP9960', m13: 'Z50000', m14: 'Z50022', r730: 'F00880', pdr: '000702', trec: '001100', sind: '000900' },
  ts: { ret: '8001', ferie: '8101', rol: '8105', str25: '8005', tie: '601', ass: '8724', mal: '8300', car: '8356', malinps: '8310', malditta: '8311', ivs: '39400', fis: '39410', irpef: '32081', addreg: '9117', addcom: '9119', addacc: '9173', arrprec: '32087', detr2: '9424', prev: '9500', est: '9510', sind: '9601', premio: '8200' },
  hornet: { ret: 'AA245', ferie: 'AB100', str15: 'AC015', rep: 'AD210', ivs: '005', cigs: '043', fis: '041', irpef: 'Z7010', addreg: 'Z7120', addcom: 'Z7130', addacc: 'Z7131', est: 'E0400', prev: 'TFR200', sind: 'S0010' },
  sistemi: { ret: '0', ferie: '200', rol: '210', str25: '10', festl: '20', fest: '230', addreg: '828', addcom: '826', addacc: '827', sind: '256', m13: '250', mensa: '310', cong: '824' },
  adp: { ret: '1000', ferie: '2100', str30: '1530', turno: '1610', ivs: '5154', fis: '5483', irpef: '7833', addreg: '7858', addcom: '7855', addacc: '7856', sind: '8446', arrprec: '8833', prestito: '8510' },
};
const code = (v, r) => r.code ?? COD[v]?.[r.k] ?? '';
const unita = { ore: 'ORE', gg: 'GG' };

// Campi comuni attesi.
function baseExp(s, keys) {
  const all = {
    'totals.competenze': s.comp, 'totals.trattenute': s.tratt, 'totals.netto': s.netto, 'totals.arrAtt': s.arrAtt, 'totals.arrPrec': s.arrPrec,
    'bases.inps': s.impInps, 'bases.fiscale': s.fiscale, 'bases.irpefLorda': s.lorda, 'bases.detrazioni': s.totDetr, 'bases.irpefNetta': s.netta,
    'tfr.quota': s.quota, 'tfr.utile': s.utile, 'tfr.fondo': s.tfrFondo, 'tfr.quotaAnno': s.progr.tfr, 'tfr.rivalutazione': s.rival, 'tfr.aFondo': s.tfrAFondo ? s.quota : undefined,
  };
  const out = {};
  for (const k of keys) if (all[k] !== undefined && all[k] !== 0) out[k] = all[k];
  return out;
}

/* ------------------------------------------------------------------ Zucchetti classico */
export function zucchetti(s, { esse = false, glifi = false } = {}) {
  const p = new Page(), L = 24, W = 547, lf = esse ? 'S' : 'H', b = { lf }, mix = (t) => (esse ? t.replace(/ /g, ' ') : t);
  const cd = (x, y, t) => p.text(x, y, t, { fs: 6.8, glyph: glifi });
  const P = s.person, C = s.company;
  p.rect(L, 22, W, 52);
  band(p, L, 22, 24, [[62, mix('Codice Azienda'), C.codice, { al: 'l' }], [225, mix('Ragione Sociale'), C.nome, { al: 'l', f: 'B', fs: 8 }], [90, mix('Codice Fiscale'), C.cf, { al: 'l' }], [90, mix('Posizione Inps'), C.inps, { al: 'l' }], [80, mix('Posizione Inail'), C.inail, { al: 'l' }]], b);
  p.text(L + 65, 56, C.indirizzo, { fs: 6.5 });
  p.text(L + 380, 53, 'PERIODO DI RETRIBUZIONE', { fs: 5, f: lf });
  p.text(L + 380, 66, s.kind === 'tredicesima' ? `${MESI[s.month]} ${s.year} AGG.` : s.kind === 'quattordicesima' ? `${MESI[s.month]} ${s.year} AGG.` : `${MESI[s.month]} ${s.year}`, { fs: 9, f: 'B' });
  let y = 78;
  y = band(p, L, y, 22, [[62, mix('Codice dipendente'), P.matricola, { al: 'l' }], [285, 'COGNOME E NOME', P.nome, { al: 'l', f: 'B', fs: 8 }], [120, mix('Codice Fiscale'), P.cf, { al: 'l' }], [80, mix('Pos. Inail'), '01', { al: 'l' }]], b);
  y = band(p, L, y, 22, [[72, mix('Data di Nascita'), date(P.nato, '-'), { al: 'l' }], [72, mix('Data Assunzione'), date(P.assunto, '-'), { al: 'l' }], [72, mix('Data Cessazione'), '', { al: 'l' }], [131, 'Qualifica', P.qualifica, { al: 'l' }], [120, 'Livello', P.livello, { al: 'l' }], [80, '% Part Time', P.pt ? num(P.pt, 2) : '', { al: 'l' }]], b);
  y = band(p, L, y, 20, [[60, 'Settimane', '4'], [70, mix('GG retribuiti'), '26'], [70, mix('GG lavorati'), String(s.ggLav ?? 21)], [80, mix('Ore ordinarie'), num(s.oreLav ?? 168)], [80, mix('Ore straord.'), s.oreStr ? num(s.oreStr) : ''], [80, mix('GG detrazioni'), s.giorni ? String(s.giorni) : ''], [107, mix('Contratto collettivo'), P.ccnl, { al: 'l', fs: 6 }]], b);
  y += 3; p.rect(L, y, W, 31); p.text(L + 3, y + 7, 'ELEMENTI DELLA RETRIBUZIONE', { fs: 5.5, f: esse ? 'S' : 'B' });
  const pe = s.payElements, pw = 78; let tp = 0;
  pe.forEach(([l, v], i) => { p.text(L + 4 + i * pw, y + 16, l, { fs: 5, f: lf }); p.text(L + 60 + i * pw, y + 26, num(v, 5), { fs: 7, al: 'r' }); tp += v; });
  p.text(L + W - 60, y + 16, 'TOTALE', { fs: 5, f: lf }); p.text(L + W - 4, y + 26, num(tp, 5), { fs: 7, al: 'r', f: 'B' });
  y += 34;
  const bodyTop = y, bodyBot = 598, cBase = L + 330, cRif = L + 400, cTr = L + 477, cCo = L + W - 4;
  p.rect(L, y, W, 13, { fill: 0.9 });
  p.text(L + 4, y + 9, 'VOCI VARIABILI DEL MESE', { fs: 6, f: lf });
  for (const [x, t] of [[cBase, 'IMPORTO BASE'], [cRif, 'RIFERIMENTO'], [cTr, 'TRATTENUTE'], [cCo, 'COMPETENZE']]) p.text(x, y + 9, t, { fs: 6, al: 'r', f: lf });
  for (const x of [L + 268, L + 334, L + 422, L + 481]) p.line(x, bodyTop, x, bodyBot, 0.3);
  p.rect(L, bodyTop, W, bodyBot - bodyTop);
  y += 23;
  const riga = (r, star = '') => {
    p.text(L + 4, y, star, { fs: 6.8 }); cd(L + 8, y, code('zucchetti', r)); p.text(L + 46, y, r.desc, { fs: 7 });
    if (r.testo) p.text(L + 338, y, r.testo, { fs: 6.5 });
    if (r.base !== undefined) p.text(cBase, y, num(r.base, r.sec === 'voce' ? 5 : 2), { fs: 7, al: 'r' });
    if (r.qty !== undefined || r.rate !== undefined) p.text(cRif, y, num(r.qty ?? r.rate, 5), { fs: 7, al: 'r' });
    if (r.qty !== undefined || r.rate !== undefined) p.text(cRif + 4, y, r.qty !== undefined ? unita[r.unit] ?? '' : '%', { fs: 6 });
    if (r.side !== 'info' && r.amount !== undefined) p.text(r.side === 'tratt' ? cTr : cCo, y, num(r.amount), { fs: 7, al: 'r' });
    y += 9.6;
  };
  const inf = (k, desc, base) => riga({ k, desc, base, side: 'info' });
  s.voci.forEach((r) => riga(r, r.inps ? '*' : ''));
  s.contrib.forEach((r) => riga(r));
  (s.dittaRows ?? []).forEach((r) => riga({ ...r, side: 'info' }));
  s.prevRows.forEach((r) => riga(r));
  if (s.tfrAFondo) inf('tfrf', `TFR a ${s.tfrAFondo}`, s.quota);
  inf('imp', 'Imponibile IRPEF', s.fiscale); inf('lorda', 'IRPEF lorda', s.lorda);
  s.detr.forEach((d) => inf(d.k, d.desc, d.amount));
  s.rows.filter((r) => r.sec === 'irpef').forEach((r) => riga(r));
  if (s.annuo) {
    p.text(L + 46, y, 'CONGUAGLIO IRPEF', { fs: 6.5, f: 'B' }); y += 9.6;
    inf('imp', 'Imponibile IRPEF Annuale', s.annuo.imponibile); inf('lorda', 'IRPEF lorda Annuale', s.annuo.lorda);
    inf('detr', 'Detrazioni Annuale', s.annuo.detrazioni); inf('irpef', 'IRPEF pagata nell\'anno', s.annuo.pagata);
    s.rows.filter((r) => r.sec === 'cong').forEach((r) => riga(r));
  }
  s.sost.forEach((r) => riga(r));
  s.addRows.forEach((r) => riga({ ...r, testo: r.residuo ? `Residuo ${num(r.residuo)}` : '' }));
  [...s.credRows, ...s.altreRows, ...s.rows.filter((r) => r.sec === 'arr')].forEach((r) => riga(r));
  if (y > bodyBot + 6) throw new Error(`${s.id}: corpo troppo lungo (${y})`);
  y = bodyBot + 3;
  const g = s.progr;
  p.text(L + 3, y + 7, 'PROGRESSIVI', { fs: 5.5, f: lf });
  y = band(p, L + 60, y, 20, [[122, 'Imp. INPS', num(g.inps)], [122, 'Imp. INAIL', num(g.inps)], [122, 'Imp. IRPEF', num(g.fiscale)], [121, 'IRPEF pagata', num(g.irpef)]], b);
  p.text(L + 3, y + 7, 'T.F.R.', { fs: 5.5, f: lf });
  y = band(p, L + 60, y, 20, [[82, 'F.do 31/12', num(s.tfrFondo)], [81, 'Rivalutaz.', num(s.rival)], [81, 'Imp.rival.', num(s.impRival)], [81, 'Quota anno', num(g.tfr)], [81, 'TFR a fondi', s.tfrAFondo ? num(g.tfr) : ''], [81, 'Anticipi', '']], b);
  p.rect(L, y, W, 14); p.text(L + 60, y + 9, 'Retribuzione utile T.F.R.', { fs: 6, f: lf }); p.text(L + 210, y + 9.5, num(s.utile), { fs: 7.5, al: 'r' });
  p.text(L + 290, y + 9, 'Quota T.F.R.', { fs: 6, f: lf }); p.text(L + 410, y + 9.5, num(s.quota), { fs: 7.5, al: 'r' });
  y += 17; const fy = y;
  p.rect(L, fy, 290, 66); p.rect(L + 293, fy, 254, 66);
  if (s.leave.length) {
    p.text(L + 3, y + 8, 'RATEI', { fs: 5.5, f: lf });
    ['Residuo AP', 'Maturato', 'Goduto', 'Saldo'].forEach((t, i) => p.text(L + 105 + i * 52, y + 8, t, { fs: 5.5, al: 'r', f: lf }));
    s.leave.forEach((l, i) => {
      const yy = y + 20 + i * 11; p.text(L + 3, yy, l.label, { fs: 6.5 });
      [l.prev, l.accrued, l.used, l.balance].forEach((v, j) => v && p.text(L + 105 + j * 52, yy, num(v, 5), { fs: 6.8, al: 'r' }));
      p.text(L + 265, yy, l.unit === 'giorni' ? 'GG.' : 'ORE', { fs: 6 });
    });
  }
  const tl = (t, v, dy, o = {}) => { p.text(L + 297, y + dy, t, { fs: 6.5, f: lf }); if (v) p.text(L + W - 5, y + dy, v, { fs: 8, al: 'r', ...o }); };
  tl('TOTALE COMPETENZE', num(s.comp), 10); tl('TOTALE TRATTENUTE', num(s.tratt), 21); tl('ARROTONDAMENTO', s.arrAtt ? num(s.arrAtt) : '', 32);
  p.line(L + 293, y + 37, L + W, y + 37); tl('NETTO DEL MESE', '', 46); p.text(L + W - 40, y + 60, num(s.netto), { fs: 12, f: 'B', al: 'r' }); p.text(L + W - 34, y + 60, 'EURO', { fs: 7 });
  y = fy + 70;
  calendarioRiga(p, L, y, W, s);
  y += 28; p.rect(L, y, W, 24); p.text(L + 3, y + 7, 'COMUNICAZIONI', { fs: 5, f: lf }); (s.note ?? []).forEach((t, i) => p.text(L + 3, y + 14 + i * 7.5, t, { fs: 6 }));
  p.text(L, y + 33, `BANCA IMMAGINARIA  IBAN IT00X0000000000000000000${P.matricola.slice(-3)}`, { fs: 6 }); p.text(L + W, y + 33, 'Firma del dipendente ______________________', { fs: 6, al: 'r' });
  p.text(16, 560, 'Zucchetti spa - Modulo sintetico di prova - Autorizzazione INAIL n. 000 del 01/01/2000', { fs: 4.5, rot: true, gray: 0.3 });
  const exp = baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo', 'tfr.quotaAnno', 'tfr.rivalutazione', 'tfr.aFondo']);
  if (exp['tfr.aFondo'] !== undefined && s.progr.tfr !== s.quota) exp['tfr.aFondo'] = [s.quota, s.progr.tfr]; // riga del mese o casella dell'anno
  return { pages: [p], exp, absent: [], boxSecs: [], software: 'zucchetti' };
}

/* ------------------------------------------------------------------ Zucchetti HR "Hornet" (2 pagine) */
export function hornet(s) {
  const p = new Page(), L = 20, W = 555, P = s.person, C = s.company;
  let y = band(p, L, 20, 26, [[250, 'DENOMINAZIONE', C.nome, { al: 'l', f: 'B', fs: 8.5 }], [165, 'PERIODO DI RETRIBUZIONE', `${UP(MESI[s.month])} ${s.year}`, { al: 'l', f: 'B', fs: 8.5 }], [140, 'POSIZIONE PREVIDENZIALE', C.inps, { al: 'l' }]]);
  p.text(L + 100, 27, C.indirizzo, { fs: 5 });
  y = band(p, L, y, 24, [[250, 'CODICE DIPENDENTE', `${P.matricola}${P.nome}`, { al: 'l', fs: 8 }], [165, 'CODICE FISCALE', P.cf, { al: 'l' }], [140, 'LIVELLO', P.livello, { al: 'l' }]]);
  y = band(p, L, y, 24, [[70, 'MATRICOLA', P.matricola, { al: 'l' }], [80, 'DATA NASCITA', date(P.nato), { al: 'l' }], [80, 'DATA ASSUNZIONE', date(P.assunto), { al: 'l' }], [85, 'DATA CESSAZIONE', '', { al: 'l' }], [170, 'DESCRIZIONE QUALIFICA', P.qualifica, { al: 'l' }], [70, 'QUA-IN', '2 F I', { al: 'l' }]]);
  y = band(p, L, y, 22, [[79, 'ORE LAV.', num(s.oreLav ?? 160)], [79, 'GG.LAV.', '20'], [79, 'ORE RETR.', num(168)], [79, 'GG.RETR.', '30'], [79, 'ORE STRAORD.', s.oreStr ? num(s.oreStr) : ''], [80, 'GG.INPS', '26'], [80, 'SET.INPS', '4']]) + 4;
  const top = y, bot = 640, col = { q: L + 268, b: L + 338, f: L + 404, c: L + 480, t: L + W - 4 };
  p.rect(L, y, W, 14, { fill: 0.88 }); p.text(L + 3, y + 9.5, 'CODICE', { fs: 5.6, f: 'B' }); p.text(L + 42, y + 9.5, 'DESCRIZIONE VOCE', { fs: 5.6, f: 'B' });
  for (const [x, t] of [[col.q, 'ORE/GIORNI'], [col.b, 'IMPORTO UNITARIO'], [col.f, 'IMPORTI FIGURATI'], [col.c, 'COMPETENZE'], [col.t, 'TRATTENUTE']]) p.text(x, y + 9.5, t, { fs: 5.6, f: 'B', al: 'r' });
  p.rect(L, top, W, bot - top); for (const x of [L + 38, L + 226, L + 272, L + 342, L + 408, L + 484]) p.line(x, top, x, bot - 26 - s.leave.length * 9, 0.25);
  y += 25;
  const T = (x, t, o = {}) => p.text(x, y, t, { fs: 7.2, al: 'r', ...o });
  const riga = (r, pre = '') => {
    T(L + 3, code('hornet', r), { al: 'l', f: 'C' }); T(L + 42, pre + r.desc, { al: 'l' });
    if (r.sec === 'voce') { if (r.qty !== undefined) T(col.q, num(r.qty, 3)); if (r.base !== undefined) T(col.b, num(r.base, 5)); } else { if (r.base !== undefined) T(col.b, num(r.base)); if (r.rate !== undefined) T(col.f, num(r.rate, 3)); }
    if (r.figurativo) T(col.f, `(${num(r.figurativo)})`);
    else if (r.amount !== undefined) T(r.side === 'comp' ? col.c : col.t, num(r.amount));
    y += 10.4;
  };
  s.voci.forEach((r) => riga(r, r.group === 'base' ? '**' : '')); s.contrib.forEach((r) => riga(r)); s.prevRows.forEach((r) => riga(r));
  (s.figurativi ?? []).forEach((r) => riga({ ...r, figurativo: s.quota, sec: 'fig' }));
  s.rows.filter((r) => ['irpef', 'add', 'sost', 'cred', 'altre'].includes(r.sec)).forEach((r) => riga(r));
  y = bot - 14 - s.leave.length * 9;
  for (const l of s.leave) {
    const g = (t, v) => `${t} ${v ? num(v, 3) : ''}`.trim();
    p.text(L + 6, y, `${UP(l.label)} : ${g('Res.AP', l.prev)}  ${g('Matur.', l.accrued)}  ${g(l.kind === 'ferie' ? 'GodPag' : 'Goduto', l.used)}  ${g('Saldo', l.balance)}`, { fs: 7 }); y += 9;
  }
  y = bot + 4; const d1 = s.detr.find((d) => d.k === 'detr')?.amount, d2 = s.detr.find((d) => d.k === 'detr2')?.amount;
  y = band(p, L, y, 23, [[79, 'IMPOSTA LORDA', num(s.lorda)], [79, 'DETR. LAV. DIP.', num(d1)], [79, 'DETR. CONIUGE', ''], [79, 'DETR. FIGLI', ''], [79, 'ULT. DETR. L.207/24', num(d2)], [80, 'TOT DETR', num(s.totDetr)], [80, 'IMPOSTA NETTA', num(s.netta)]]);
  y = band(p, L, y, 23, [[111, 'PROGR. IMPON. FISCALE', num(s.progr.fiscale)], [111, 'PROGR. IMP. LORDA', num(s.progr.irpef + 1204.33)], [111, 'DETR. PROGRESSIVE', num(1204.33)], [111, 'IMPOSTA DOVUTA', num(s.progr.irpef)], [111, 'IMPOSTA PAGATA', num(s.progr.irpef)]]);
  y = band(p, L, y, 23, [[139, 'IMPONIBILE FISCALE MESE', num(s.fiscale)], [139, 'RETRIBUZIONE UTILE TFR', num(s.utile)], [139, 'QUOTA TFR MESE', num(s.quota)], [138, 'F.DO TFR 31/12', num(s.tfrFondo)]]);
  const pf = r2(s.totInps + s.totPrev + s.netta + sum(s.addRows, (a) => a.amount));
  y = band(p, L, y, 25, [[125, 'TOT TRATTENUTE PREV./FISC.', num(pf)], [100, 'ARROT. PRECED.', num(s.arrPrec || undefined)], [100, 'ARROT. ATTUALE', num(s.arrAtt || undefined)], [115, 'TOT COMPETENZE', num(s.comp)], [115, 'TOT TRATTENUTE', num(s.tratt)]]);
  p.rect(L, y + 3, W, 24); p.text(L + 380, y + 18, 'NETTO', { fs: 9, f: 'B' }); p.text(L + W - 8, y + 18, `****${num(s.netto, 2, false)}`, { fs: 11, f: 'B', al: 'r' });
  p.text(L, 832, 'HRZ_MODEL  Pag. 1 / 2', { fs: 5 });
  const q = new Page(); band(q, L, 20, 26, [[250, 'DENOMINAZIONE', C.nome, { al: 'l', f: 'B' }], [165, 'PERIODO DI RETRIBUZIONE', `${UP(MESI[s.month])} ${s.year}`, { al: 'l', f: 'B' }], [140, 'CODICE FISCALE', P.cf, { al: 'l' }]]);
  q.text(L, 62, 'PROSPETTO PRESENZE', { fs: 8, f: 'B' }); y = 78; let to = 0;
  ['GIORNO', 'ORE ORD.', 'ORE STR.', 'CAUSALE'].forEach((t, i) => q.text(L + 10 + i * 90, 72, t, { fs: 6 }));
  for (let d = 1; d <= daysIn(s.year, s.month); d++) { const g = giorno(s, d); y += 11; q.text(L + 10, y, `${g.l} ${String(d).padStart(2, '0')}`, { fs: 7 }); const o = !g.riposo && !g.fest && !g.sigla ? 8 : 0; to += o; if (o) q.text(L + 130, y, num(o), { fs: 7, al: 'r' }); q.text(L + 280, y, g.fest ? 'FS' : g.sigla ?? '', { fs: 7 }); q.line(L, y + 2.5, L + W, y + 2.5, 0.15); }
  q.text(L + 10, y + 16, 'TOTALE ORE', { fs: 7, f: 'B' }); q.text(L + 130, y + 16, num(to), { fs: 7, al: 'r', f: 'B' }); q.text(L, 832, 'HRZ_MODEL  Pag. 2 / 2', { fs: 5 });
  return { pages: [p, q], boxSecs: [], absent: [], software: 'hornet',
    exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrPrec', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo']) };
}

/* ------------------------------------------------------------------ Sistemi JOB */
export function sistemi(s) {
  const p = new Page(), L = 40, W = 522, P = s.person, C = s.company, o = { al: 'l', fs: 7 };
  p.text(L, 24, C.nome, { fs: 9, f: 'B' }); p.text(L, 33, C.indirizzo, { fs: 6.5 });
  let y = band(p, L, 38, 21, [[110, 'CODICE DITTA', C.codice, o], [120, 'POS. INAIL', C.inail, o], [130, 'POS. INPS', C.inps, o], [162, 'MESE DI RETRIBUZIONE', `${UP(MESI[s.month])} ${s.year}`, { al: 'l', f: 'B', fs: 8.5 }]]);
  y = band(p, L, y, 21, [[40, 'COD.DIP.', String(+P.matricola), o], [190, 'COGNOME E NOME', P.nome, { al: 'l', f: 'B', fs: 8 }], [130, 'CODICE FISCALE', P.cf, o], [162, `NATO A FANTASIA (XX) IL`, date(P.nato), o]]);
  y = band(p, L, y, 21, [[60, 'ASSUNZIONE', date(P.assunto), o], [60, 'ANZ. CONV.TFR', date(P.assunto), o], [60, 'ANZ. SERVIZIO', '', o], [60, 'FINE RAPPORTO', '', o], [130, 'CONTRATTO', P.ccnl, { al: 'l', fs: 6 }], [102, 'QUALIFICA', P.qualifica, { al: 'l', fs: 6.5 }], [50, 'LIVELLO', P.livello, o]]);
  y = band(p, L, y, 21, [...s.payElements.map(([l, v]) => [87, l, num(v, 5)]), ...Array(6 - s.payElements.length).fill([87, '', ''])]);
  const leg = { ferie: 'FERIE (ORE)', rol: 'PERMESSI RIDUZIONE ORARIO (ORE)', exfest: "PERMESSI EX FESTIVITA' (ORE)" };
  s.leave.forEach((l, i) => { const x = L + i * 174; p.rect(x, y, 174, 29); p.text(x + 2, y + 6.5, leg[l.kind], { fs: 5, f: 'B' });
    ['RES.ANNI PREC', 'MATURATI', 'GODUTI', 'RESIDUI TOTALI'].forEach((t, j) => p.text(x + 41 + j * 43.5, y + 14, t, { fs: 4.3, al: 'r' }));
    [l.prev, l.accrued, l.used, l.balance].forEach((v, j) => v && p.text(x + 41 + j * 43.5, y + 25, num(v, 3), { fs: 6.8, al: 'r' })); });
  y += 29; const mens = sum(s.payElements, (e) => e[1]);
  y = band(p, L, y, 21, [[60, 'SETT. RETR.', '4'], [70, 'GG. RETRIBUITI', '26'], [70, 'GG. LAVORATI', String(s.ggLav ?? 20)], [70, 'ORE LAVORATE', num(s.oreLav ?? 160)], [80, 'ORARIA', num(mens / 173, 5)], [86, 'GIORNALIERA', num(mens / 26, 5)], [86, 'MENSILE', num(mens)]]) + 3;
  const top = y, bot = 520;
  p.rect(L, top, W, bot - top); p.rect(L, top, W, 17, { fill: 0.92 });
  p.text(46, y + 11, 'VOCE', { fs: 5.5 }); p.text(70, y + 11, 'DESCRIZIONE', { fs: 5.5 }); p.text(250, y + 7, "Unita' di", { fs: 5.5 }); p.text(252, y + 14, 'misura', { fs: 5.5 });
  p.text(336, y + 11, "Quantita'", { fs: 5.5, al: 'r' }); p.text(390, y + 11, 'Base', { fs: 5.5, al: 'r' }); p.text(456, y + 11, 'TRATTENUTE', { fs: 5.5, al: 'r' }); p.text(526, y + 11, 'COMPETENZE', { fs: 5.5, al: 'r' });
  ['C', 'I', 'N'].forEach((t, i) => p.text(537 + i * 11, y + 11, t, { fs: 5.5, al: 'c' }));
  y += 28;
  const riga = (r, fl = '') => {
    p.text(62, y, code('sistemi', r), { fs: 7, al: 'r' }); p.text(68, y, UP(r.desc), { fs: 7 });
    if (r.unit) p.text(252, y, { ore: 'ORE', gg: 'GIORNI' }[r.unit], { fs: 6.5 }); if (r.testoUnita) p.text(252, y, r.testoUnita, { fs: 6.5 });
    if (r.qty !== undefined) p.text(336, y, num(r.qty, 3), { fs: 7, al: 'r' }); if (r.base !== undefined && !r.neutra) p.text(390, y, num(r.base, 5), { fs: 7, al: 'r' });
    if (r.amount !== undefined) p.text(r.side === 'tratt' ? 458 : 526, y, num(r.amount), { fs: 7, al: 'r' });
    [...fl].forEach((c, i) => c === '*' && p.text(537 + i * 11, y + 1, '*', { fs: 8, al: 'c' })); y += 10.5;
  };
  s.voci.forEach((r) => riga(r, r.neutra ? '' : `${r.inps ? '*' : ' '}${r.irpef ? '*' : ' '}*`));
  s.prevRows.forEach((r) => riga(r, ' **')); s.sost.forEach((r) => riga(r, '  *'));
  // Righe informative stampate nella colonna COMPETENZE, senza la N: non fanno parte dei totali.
  (s.infoComp ?? []).forEach((r) => riga({ ...r, side: 'info' }, ''));
  s.addRows.forEach((r) => riga({ ...r, testoUnita: `Residuo ${num(r.residuo)}` }, '  *'));
  [...s.credRows, ...s.altreRows].forEach((r) => riga(r, '  *'));
  if (y > bot) throw new Error('sistemi: corpo');
  calendarioRiga(p, L, bot + 3, W, s, '8'); y = bot + 31;
  y = band(p, L, y, 20, [[131, 'IMPONIBILE CONTRIBUTIVO', num(s.impInpsGrezzo)], [131, 'IMPONIBILE CONTR. ARROT.', num(s.impInps)], [130, 'RETRIBUZIONE UTILE TFR', num(s.utile)], [130, 'CONTRIB. AGG. TFR', num(s.contrTfr)]]);
  p.rect(L, y, 261, 39); p.rect(L + 261, y, 261, 39);
  for (const x of [L, L + 261]) { p.text(x + 3, y + 7, 'DESCRIZIONE CONTRIBUTO', { fs: 4.8 }); p.text(x + 145, y + 7, 'ALIQ.', { fs: 4.8, al: 'r' }); p.text(x + 205, y + 7, 'IMPONIBILE', { fs: 4.8, al: 'r' }); p.text(x + 256, y + 7, 'IMPORTO', { fs: 4.8, al: 'r' }); }
  s.contrib.forEach((c, i) => { const x = L + (i % 2) * 261, yy = y + 17 + Math.floor(i / 2) * 9; p.text(x + 3, yy, UP(c.desc), { fs: 6.5 }); p.text(x + 145, yy, num(c.rate, 3), { fs: 6.8, al: 'r' }); p.text(x + 205, yy, num(c.base), { fs: 6.8, al: 'r' }); p.text(x + 256, yy, num(c.amount), { fs: 6.8, al: 'r' }); });
  p.text(L + 400, y + 36, 'TOTALE CONTRIBUTI', { fs: 5, al: 'r' }); p.text(L + W - 5, y + 36, num(s.totInps), { fs: 7, al: 'r', f: 'B' });
  y += 41;
  const d1 = s.detr.find((d) => d.k === 'detr')?.amount, d2 = s.detr.find((d) => d.k === 'detr2')?.amount, a = s.annuo;
  const irp = (tit, v, extra) => { p.rect(L, y, 10, 40); [...tit].forEach((c, i) => p.text(L + 5, y + 8 + i * 8.6, c, { fs: 6, al: 'c', f: 'B' }));
    band(p, L + 10, y, 20, [[90, 'IMPONIBILE FISCALE', v[0]], [80, 'IRPEF LORDA', v[1]], [100, 'DETR. LAV.DIPENDENTE', v[2]], [32, 'GG', v[3]], [100, 'ULTER. DETRAZIONE', v[4]], [110, extra ? 'IRPEF DOVUTA' : 'IRPEF NETTA', v[5]]]);
    band(p, L + 10, y + 20, 20, [[90, 'DETR. CONIUGE', ''], [80, 'DETR. FIGLI', ''], [100, 'ALTRE DETRAZIONI', ''], [32, '', ''], [100, extra ? 'IRPEF TRATTENUTA' : 'BONUS L.21/2020', v[6]], [110, extra ? 'IRPEF CONGUAGLIO' : 'TOTALE DETRAZIONI', v[7]]]); y += 42; };
  irp('MESE', [num(s.fiscale), num(s.lorda), num(d1), String(s.giorni || ''), num(d2), num(s.netta), '', num(s.totDetr)]);
  if (a) { const da = r2(a.detrazioni - (a.ulteriore)); irp('ANNO', [num(a.imponibile), num(a.lorda), num(da), '365', num(a.ulteriore || undefined), num(a.netta), num(a.pagata), num(a.cong)], true); }
  else { p.rect(L, y, W, 24); p.text(L + 3, y + 7, 'ANNOTAZIONI', { fs: 5 }); (s.note ?? []).forEach((t, i) => p.text(L + 3, y + 15 + i * 7, t, { fs: 6 })); y += 26; }
  band(p, L, y, 26, [[110, 'TOTALE COMPETENZE', num(s.comp)], [110, 'TOTALE TRATTENUTE', num(s.tratt)], [90, 'ARR. PRECEDENTE', num(s.arrPrec || undefined)], [90, 'ARR. ATTUALE', num(s.arrAtt || undefined)], [122, 'NETTO IN BUSTA', num(s.netto), { f: 'B', fs: 11 }]]);
  p.text(L, y + 36, 'JOB - Copyright Sistemi S.p.A. - Modulo sintetico di prova - Autorizzazione INAIL N. 000 DEL 01.01.2000', { fs: 5 });
  const exp = baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrPrec', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.utile']);
  if (s.impInpsGrezzo !== s.impInps) exp['bases.inps'] = [s.impInps, s.impInpsGrezzo];
  return { pages: [p], exp, absent: ['tfr.fondo'], boxSecs: ['inps', 'irpef', 'cong'], software: 'sistemi' };
}

/* ------------------------------------------------------------------ TeamSystem 3a: riquadri, calendario a destra */
export function teamsystemA(s) {
  const p = new Page(), L = 18, W = 559, P = s.person, C = s.company, o = { al: 'l', fs: 7 };
  let y = band(p, L, 18, 22, [[120, 'MESE RETRIBUITO', `${UP(MESI[s.month])} ${s.year}`, { al: 'l', f: 'B', fs: 8.5 }], [55, 'COD. AZI', C.codice, o], [50, 'COD. FIL.', '1', o], [184, 'MATR. INPS AZIENDA', C.inps, o], [150, 'POSIZIONE INAIL', C.inail, o]]);
  p.text(L + 2, y + 9, C.nome, { fs: 8, f: 'B' }); p.text(L + 230, y + 9, C.indirizzo, { fs: 6.5 }); p.rect(L, y, W, 13); y += 13;
  y = band(p, L, y, 21, [[60, 'CODICE', String(+P.matricola), o], [280, 'COGNOME E NOME', P.nome, { al: 'l', f: 'B', fs: 8 }], [80, 'DATA ASSUNZ.', date(P.assunto), o], [70, 'SCAD. DOC.', '', o], [69, 'SCATTI ANZ.', '03/2027', o]]);
  y = band(p, L, y, 21, [[120, 'CODICE FISCALE', P.cf, o], [160, 'COMUNE DI RESIDENZA', 'FANTASIA (XX)', o], [70, 'DATA DI NAS.', date(P.nato), o], [79, 'DATA CESSAZIONE', '', o], [65, 'GG. CONTR.', '26'], [65, 'ORE CONTR.', num(168)]]);
  y = band(p, L, y, 21, [[35, 'QUAL.', '2', o], [130, 'QUALIFICA', P.qualifica, o], [90, 'CENTRO DI COSTO', 'PROD', o], [70, 'REPARTO', '07', o], [60, '% P. TIME', '', o], [60, 'CARTEL.', '118', o], [54, 'LIVELLO', P.livello, o], [60, 'COD. LIV.', '05', o]]);
  p.rect(L, y, W, 31); const mens = sum(s.payElements, (e) => e[1]);
  p.text(L + 3, y + 18, 'ATT.', { fs: 5.5 }); p.text(L + 3, y + 28, 'PREC.', { fs: 5.5 });
  s.payElements.forEach(([l, v, prec], i) => { const x = L + 24 + i * 70; p.line(x, y, x, y + 31, 0.3); p.text(x + 2, y + 7, l, { fs: 5 }); p.text(x + 66, y + 18, num(v), { fs: 7, al: 'r' }); p.text(x + 66, y + 28, num(prec ?? v), { fs: 7, al: 'r' }); });
  [['RETR. ORARIA', mens / 168, 5], ['RETR. GIORN.', mens / 26, 5], ['RETR. FATTO', mens, 2]].forEach(([l, v, d], i) => { const x = L + 352 + i * 69; p.line(x, y, x, y + 31, 0.3); p.text(x + 2, y + 7, l, { fs: 5 }); p.text(x + 66, y + 18, num(v, d), { fs: 7, al: 'r' }); });
  y += 34; const top = y, bot = 562, cw = 84, B = W - cw - 3, cx = L + B + 3;
  const c = { q: L + 232, b: L + 292, c: L + 356, t: L + 418, s: L + B - 4 };
  p.rect(L, y, B, 13, { fill: 0.92 }); p.text(L + 3, y + 9, 'CODICE', { fs: 5.4, f: 'B' }); p.text(L + 34, y + 9, 'DESCRIZIONE', { fs: 5.4, f: 'B' });
  for (const [x, t] of [[c.q, 'ORE/GIORNI'], [c.b, 'BASE'], [c.c, 'COMPETENZE'], [c.t, 'TRATTENUTE'], [c.s, 'STATISTICHE']]) p.text(x, y + 9, t, { fs: 5.4, f: 'B', al: 'r' });
  p.rect(L, top, B, bot - top); for (const x of [L + 31, L + 186, L + 236, L + 296, L + 360, L + 422]) p.line(x, top, x, bot, 0.25);
  y += 24;
  const riga = (r) => { p.text(L + 28, y, code('ts', r), { fs: 7, al: 'r' }); p.text(L + 34, y, UP(r.desc), { fs: 7 });
    if (r.qty !== undefined) p.text(c.q, y, num(r.qty), { fs: 7, al: 'r' }); if (r.base !== undefined) p.text(c.b, y, num(r.base, 5), { fs: 7, al: 'r' });
    if (r.amount !== undefined) p.text(r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { fs: 7, al: 'r' }); if (r.stat !== undefined) p.text(c.s, y, num(r.stat), { fs: 7, al: 'r' }); y += 10.4; };
  s.voci.forEach(riga); (s.statistiche ?? []).forEach(riga); s.credRows.forEach(riga); s.altreRows.filter((r) => r.k !== 'sind').forEach(riga);
  p.rect(cx, top, cw, bot - top); p.text(cx + 14, top + 9, 'GG', { fs: 5.4, al: 'r', f: 'B' }); p.text(cx + 44, top + 9, 'ORE', { fs: 5.4, al: 'r', f: 'B' }); p.text(cx + 54, top + 9, 'SIGLA', { fs: 5.4, f: 'B' });
  const st = (bot - top - 14) / 31;
  for (let d = 1; d <= daysIn(s.year, s.month); d++) { const g = giorno(s, d), yy = top + 12 + d * st - 2; p.text(cx + 14, yy, String(d), { fs: 6.3, al: 'r' }); if (!g.riposo && !g.fest) p.text(cx + 44, yy, '8,00', { fs: 6.3, al: 'r' }); p.text(cx + 56, yy, g.fest ? 'F' : g.riposo ? 'R' : g.sigla ?? '', { fs: 6.3 }); p.line(cx, yy + 2, cx + cw, yy + 2, 0.15); }
  y = bot + 3; const ct = s.contrib.map((k) => k.amount), a = (k) => num(s.addRows.filter((r) => k.includes(r.k)).reduce((t, r) => r2(t + r.amount), 0) || undefined);
  const w8 = W / 8, sind = s.altreRows.find((r) => r.k === 'sind')?.amount;
  y = band(p, L, y, 22, [[w8, 'TOTALE LORDO', num(s.comp)], [w8, 'IMPON. CONTR. SOC.', num(s.impInps)], ...[0, 1, 2, 3, 4].map((i) => [w8, `CONTRIBUTO ${i + 1}`, num(ct[i])]), [w8, 'TOT. CONTR. SOC.', num(s.totInps)]]);
  y = band(p, L, y, 22, [[w8, 'IMP. T.S.', ''], [w8, 'IRPEF T.S.', ''], [w8, 'ALTRI IMPONIB.', ''], [w8, 'ONERI DEDUCIBILI', num(s.totPrev || undefined)], [w8, 'IMP. IRPEF', num(s.fiscale)], [w8, 'IRPEF LORDA', num(s.lorda)], [w8, 'TOT. DETR.', num(s.totDetr)], [w8, 'TOT. TRAT. IRPEF', num(s.netta)]]);
  y = band(p, L, y, 22, [[w8, 'ACCONTO', ''], [w8, 'RATA PRESTITO', ''], [w8, 'RES. PRESTITO', ''], [w8, 'TRATT. SINDAC.', num(sind)], [w8, 'ARR. A.P.', ''], [w8, 'CONGUAGLIO FINE ANNO', ''], [w8, 'ARR. PREC.', num(s.arrPrec || undefined)], [w8, 'TOT. TRATTENUTE', num(s.tratt)]]);
  y = band(p, L, y, 26, [[w8, 'IRPEF ERARIO', num(s.netta)], [w8, 'ADDIZ. REGIONALE', a(['addreg'])], [w8, 'ADDIZ. COMUNALE', a(['addcom', 'addacc'])], [w8, 'BONUS', ''], [w8, 'ARR. ATTUALE', num(s.arrAtt || undefined)], [w8 * 3, 'NETTO BUSTA', num(s.netto), { f: 'B', fs: 12 }]]);
  const lv = { ferie: 'FERIE', permessi: 'PERM.', rol: 'ROL' }, w12 = W / 12;
  y = band(p, L, y, 21, s.leave.flatMap((l) => [[w12, `${lv[l.kind]} A.P.`, num(l.prev || undefined)], [w12, 'MAT.', num(l.accrued || undefined)], [w12, 'GOD.', num(l.used || undefined)], [w12, 'RES.', num(l.balance)]]), { fs: 6.8 });
  y = band(p, L, y, 21, [[79, 'DATI STATISTICI: SETT.', '4'], [80, 'ORE INPS', num(168)], [80, 'GG. INPS', '26'], [80, 'ORE INAIL', num(168)], [80, 'IMPONIBILE INAIL', num(s.impInps)], [80, 'RETR. UTILE TFR', num(s.utile)], [80, 'TFR MESE', num(s.quota)]]);
  const d1 = s.detr.find((d) => d.k === 'detr')?.amount, d2 = s.detr.find((d) => d.k === 'detr2')?.amount;
  band(p, L, y, 21, [[90, 'DETRAZIONI: LAVORO DIP.', num(d1)], [60, 'CONIUGE', ''], [60, 'FIGLI', ''], [90, 'ULT. DETR. L.207/24', num(d2)], [90, 'PROGRES. ANNUI: IMP. INPS', num(s.progr.inps)], [85, 'IMP. IRPEF', num(s.progr.fiscale)], [84, 'IRPEF PAGATA', num(s.progr.irpef)]]);
  p.text(L, 838, 'Mod. Cedolino TS - facsimile sintetico di prova', { fs: 4.5 });
  p.text(13, 500, 'Autorizzazione INAIL n. 000 del 01/01/2000', { fs: 4.5, rot: true });
  return { pages: [p], absent: ['tfr.fondo'], boxSecs: ['inps', 'irpef', 'add', 'prev', ...(sind ? ['altre'] : [])], software: 'teamsystem',
    exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrPrec', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile']) };
}

/* ------------------------------------------------------------------ TeamSystem 3b: INPS e IRPEF nelle voci, colonna statistiche prima */
export function teamsystemB(s) {
  const p = new Page(), L = 26, R = 569, W = R - L, P = s.person, C = s.company;
  p.text(L, 30, `${UP(MESI[s.month])} ${s.year}`, { fs: 10, f: 'B' }); p.text(L + 150, 30, C.nome, { fs: 9, f: 'B' }); p.text(L + 150, 39, C.indirizzo, { fs: 6.5 }); p.text(L + 150, 47, `C.F. ${C.cf}   Matr. INPS ${C.inps}`, { fs: 6.5 });
  p.rect(L, 52, W, 62); const kv = (x, y, k, v, w = 62) => { p.text(x, y, k, { fs: 6 }); p.text(x + w, y, v, { fs: 7.4, f: 'B' }); };
  kv(L + 4, 63, 'Dipendente', `${+P.matricola}  ${P.nome}`); kv(L + 300, 63, 'Codice fiscale', P.cf); kv(L + 4, 75, 'Data nascita', date(P.nato)); kv(L + 160, 75, 'Data assunzione', date(P.assunto), 58); kv(L + 300, 75, 'Qualifica', P.qualifica);
  kv(L + 4, 87, 'C.C.N.L.', P.ccnl); kv(L + 300, 87, 'Livello', P.livello); kv(L + 4, 99, 'Settimane', '4'); kv(L + 160, 99, 'GG. detrazioni', String(s.giorni), 58); kv(L + 300, 99, 'Ore mese', num(s.oreLav ?? 168));
  p.text(L + 4, 127, 'ELEMENTI RETRIBUTIVI', { fs: 5.5 }); const mc = ['MC01', 'MC06', 'MC07']; let tot = 0;
  s.payElements.forEach(([l, v], i) => { p.text(L + 4 + i * 130, 138, `${mc[i]} ${l}`, { fs: 6.5 }); p.text(L + 124 + i * 130, 138, num(v), { fs: 7, al: 'r' }); tot += v; }); p.text(L + 420, 138, 'MCT TOTALE', { fs: 6.5 }); p.text(R - 4, 138, num(tot), { fs: 7, al: 'r', f: 'B' });
  p.rect(L, 118, W, 26);
  const top = 150, bot = 600, c = { q: 232, b: 285, s: 353, c: 421, t: 489 };
  p.rect(L, top, W, bot - top); p.rect(L, top, W, 13, { fill: 0.92 }); p.text(28, top + 9, 'COD.', { fs: 5.6 }); p.text(53, top + 9, 'DESCRIZIONE', { fs: 5.6 });
  for (const [x, t] of [[c.q, 'ORE/GG'], [c.b, 'DATO BASE'], [c.s, 'STATISTICHE'], [c.c, 'COMPETENZE'], [c.t, 'TRATTENUTE']]) p.text(x, top + 9, t, { fs: 5.6, al: 'r' });
  p.text(496, top + 9, 'GG  ORE    CAUS.', { fs: 5.6 });
  for (const x of [51, 190, 236, 289, 357, 425, 493]) p.line(x, top, x, bot, 0.25);
  let y = top + 24;
  const riga = (r) => { p.text(48, y, code('ts', r), { fs: 7, al: 'r' }); p.text(53, y, r.desc, { fs: 7 }); if (r.qty !== undefined || r.rate !== undefined) p.text(c.q, y, num(r.qty ?? r.rate, r.rate ? 4 : 2), { fs: 7, al: 'r' }); if (r.base !== undefined) p.text(c.b, y, num(r.base, r.sec === 'voce' ? 5 : 2), { fs: 7, al: 'r' });
    if (r.stat !== undefined) p.text(c.s, y, num(r.stat), { fs: 7, al: 'r' }); else if (r.amount !== undefined) p.text(r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { fs: 7, al: 'r' }); y += 10.4; };
  s.voci.forEach(riga);
  riga({ code: '39000', desc: 'IMPONIBILE CONTRIBUTIVO', stat: s.impInps }); s.contrib.forEach(riga); s.prevRows.forEach(riga);
  riga({ code: '32000', desc: 'IMPONIBILE FISCALE', stat: s.fiscale }); riga({ code: '32010', desc: 'IRPEF LORDA', stat: s.lorda });
  s.detr.forEach((d) => riga({ code: d.k === 'detr' ? '9401' : '9424', desc: d.desc, stat: d.amount }));
  s.rows.filter((r) => ['irpef', 'add', 'sost', 'cred', 'altre', 'arr'].includes(r.sec)).forEach(riga);
  if (s.arrAtt) riga({ code: '32098', desc: 'ARROTONDAMENTO ATTUALE', stat: s.arrAtt });
  riga({ code: '9190', desc: 'RETRIBUZIONE UTILE TFR', stat: s.utile }); riga({ code: '9191', desc: 'QUOTA TFR DEL MESE', stat: s.quota });
  for (let d = 1; d <= daysIn(s.year, s.month); d++) { const g = giorno(s, d), yy = top + 12 + d * 14; p.text(505, yy, String(d), { fs: 6, al: 'r' }); if (!g.riposo && !g.fest) p.text(527, yy, '8,00', { fs: 6, al: 'r' }); p.text(536, yy, g.fest ? 'FS' : g.riposo ? 'RI' : g.sigla ?? '', { fs: 6 }); }
  y = bot + 14; p.rect(L, bot + 3, W, 42); p.text(L + 4, y, 'TOTALI', { fs: 7, f: 'B' }); p.text(c.c, y, num(s.comp), { fs: 8, al: 'r', f: 'B' }); p.text(c.t, y, num(s.tratt), { fs: 8, al: 'r', f: 'B' });
  p.text(L + 4, y + 23, 'NETTO BUSTA', { fs: 9, f: 'B' }); p.text(c.t, y + 23, `${num(s.netto)}€`, { fs: 13, al: 'r', f: 'B' });
  y = bot + 60; p.rect(L, y - 11, W, 16 + s.leave.length * 11); ['ANNO PREC.', 'MATURATO', 'GODUTO', 'RESIDUO'].forEach((t, i) => p.text(L + 190 + i * 70, y - 2, t, { fs: 5.8, al: 'r' }));
  s.leave.forEach((l, i) => { p.text(L + 4, y + 9 + i * 11, `${UP(l.label)} (${l.unit === 'giorni' ? 'GG' : 'ORE'})`, { fs: 6.8 }); [l.prev, l.accrued, l.used, l.balance].forEach((v, j) => v && p.text(L + 190 + j * 70, y + 9 + i * 11, num(v), { fs: 7, al: 'r' })); });
  y += 18 + s.leave.length * 11; p.rect(L, y, W, 26); p.text(L + 4, y + 9, 'PROGRESSIVI ANNO', { fs: 5.8, f: 'B' }); [['IMP. INPS', s.progr.inps], ['IMP. IRPEF', s.progr.fiscale], ['IRPEF TRATTENUTA', s.progr.irpef], ['TFR ANNO', s.progr.tfr], ['TFR AL 31/12 A.P.', s.tfrFondo]].forEach(([l, v], i) => { p.text(L + 88 + i * 92, y + 9, l, { fs: 5.4 }); p.text(L + 150 + i * 92, y + 21, num(v), { fs: 7, al: 'r' }); });
  y += 32; (s.note ?? []).forEach((t, i) => p.text(L, y + 8 + i * 8, t, { fs: 6.4 }));
  p.text(L, 832, 'Elaborato con TeamSystem - facsimile sintetico di prova', { fs: 5 });
  return { pages: [p], absent: [], boxSecs: [], software: 'teamsystem',
    exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo', 'tfr.quotaAnno']) };
}

/* ------------------------------------------------------------------ ADP storico: due pagine, etichette spaziate, valore a destra */
export function adp(s) {
  const p = new Page(), q = new Page(), P = s.person, C = s.company, F = { f: 'C', fs: 7.4 };
  const T = (g, x, y, t, o = {}) => g.text(x, y, t, { ...F, ...o }), sp = (t) => [...t].join(' ');
  const testa = (g, n) => { g.rect(22, 20, 551, 64); T(g, 28, 32, C.nome, { fs: 8.5 }); T(g, 28, 42, C.indirizzo, { fs: 6.5 }); T(g, 330, 32, `POS.INPS ${C.inps}`); T(g, 330, 42, `POS.INAIL ${C.inail}`); T(g, 540, 32, `Pag. ${n}`, { fs: 6 });
    T(g, 28, 58, sp('PERIODO'), { fs: 6.5 }); T(g, 92, 58, `${UP(MESI[s.month])} ${s.year}`); T(g, 200, 58, '** EURO **'); T(g, 270, 58, `MATRICOLA ${P.matricola}`); T(g, 400, 58, `COD.FISC ${P.cf}`);
    T(g, 28, 72, sp('SESSO') + ' ' + P.sesso, { fs: 6.5 }); T(g, 120, 72, P.nome, { fs: 8.5 }); T(g, 330, 72, `ASSUNZIONE ${date(P.assunto)}`); T(g, 480, 72, `LIVELLO ${P.livello}`); };
  testa(p, 1); testa(q, 2);
  p.rect(22, 90, 551, 30); s.payElements.forEach(([l, v], i) => { T(p, 28 + i * 110, 101, l, { fs: 6 }); T(p, 118 + i * 110, 113, num(v, 5), { al: 'r' }); });
  let y = 134; p.rect(22, 125, 551, 480); T(p, 28, y, 'RF'); const c = { q: 330, b: 400, c: 485, t: 567 };
  T(p, 90, y, sp('DESCRIZIONE'), { fs: 6.2 }); T(p, c.q, y, sp("QUANTITA'"), { al: 'r', fs: 5.6 }); T(p, c.b, y, 'BASE', { al: 'r' }); T(p, c.c, y, sp('COMPETENZE'), { al: 'r', fs: 6 }); T(p, c.t, y, sp('TRATTENUTE'), { al: 'r', fs: 6 }); p.line(22, y + 4, 573, y + 4); y += 17;
  const riga = (r) => { T(p, 28, y, code('adp', r)); if (r.sec === 'voce') T(p, 62, y, '++'); T(p, 90, y, UP(r.desc)); if (r.qty !== undefined || r.rate !== undefined) T(p, c.q, y, num(r.qty ?? r.rate, r.rate ? 3 : 2), { al: 'r' }); if (r.base !== undefined) T(p, c.b, y, num(r.base, r.sec === 'voce' ? 5 : 2), { al: 'r' }); if (r.side !== 'info') T(p, r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { al: 'r' }); y += 11; };
  s.voci.forEach(riga); const f = r2(s.impInps - s.impInpsGrezzo); if (f) { T(p, 28, y, '5001'); T(p, 90, y, `ARR. IMPONIBILE ${num(f)}`); y += 11; }
  s.contrib.forEach(riga); s.prevRows.forEach(riga); s.rows.filter((r) => ['irpef', 'add', 'sost', 'cred', 'altre', 'arr'].includes(r.sec)).forEach(riga);
  T(p, 28, y, '7139'); T(p, 90, y, 'QUOTA TFR'); T(p, c.b, y, `(${num(s.quota)})`, { al: 'r' }); y += 11;
  if (s.arrAtt) { T(p, 28, y, '8853'); T(p, 90, y, 'ARROTONDAMENTO MESE'); T(p, c.b, y, num(s.arrAtt), { al: 'r' }); }
  y = 622; p.rect(22, 610, 551, 40); T(p, 250, y, sp('Totali'), { fs: 7 }); T(p, c.c, y, num(s.comp), { al: 'r' }); T(p, c.t, y, num(s.tratt), { al: 'r' });
  T(p, 250, y + 18, 'Netto a Pagare EURO', { fs: 8.5 }); T(p, c.t, y + 18, num(s.netto), { al: 'r', fs: 10 }); T(p, 28, y + 18, 'VALUTA 27/' + String(s.month).padStart(2, '0') + `/${s.year}`);
  T(p, 28, 664, 'ACCREDITO SU BANCA IMMAGINARIA IBAN IT00X0000000000000000000', { fs: 6.5 }); T(p, 28, 820, 'www.it-adp.com   facsimile sintetico di prova', { fs: 6 }); T(q, 28, 820, 'www.it-adp.com   facsimile sintetico di prova', { fs: 6 });
  const kv = (x, yy, k, v, w = 130, spz = false) => { T(q, x, yy, spz ? sp(k) : k, { fs: spz ? 5.6 : 7 }); T(q, x + w + 60, yy, v, { al: 'r' }); };
  q.rect(22, 90, 551, 96); T(q, 28, 101, 'DATI FISCALI');
  kv(28, 114, 'REDDITO FISC. MESE', num(s.fiscale)); kv(300, 114, 'REDDITO FISC.PROG.', num(s.progr.fiscale)); kv(28, 126, 'IRPEF LORDA MESE', num(s.lorda)); kv(300, 126, 'IRPEF ANNUA DOVUTA', num(s.progr.irpef));
  kv(28, 138, 'TOT.DETRAZ.SPET.', num(s.totDetr)); kv(300, 138, 'IRPEF PAGATA', num(s.progr.irpef)); kv(28, 150, 'IRPEF NETTA MESE', num(s.netta)); kv(300, 150, 'CONGUAGLIO', '');
  s.detr.forEach((d, i) => kv(28, 162 + i * 12, UP(d.desc), num(d.amount), 150));
  q.rect(22, 192, 551, 60); T(q, 28, 203, 'DATI PREVIDENZIALI'); kv(28, 216, 'IMP.PREV.', num(s.impInps)); kv(300, 216, 'IMP.PREV.', num(s.progr.inps)); T(q, 192, 203, 'MESE'); T(q, 455, 203, 'PROGRESSIVO');
  kv(28, 228, 'GIORNI INPS', '26'); kv(300, 228, 'SETTIMANE INPS', '4'); kv(28, 240, 'ORE RETRIBUITE', num(s.oreLav ?? 168));
  q.rect(22, 258, 551, 48); T(q, 28, 269, 'TRATTAMENTO FINE RAPPORTO'); kv(28, 282, 'RETR.UTILE TFR', num(s.utile)); kv(300, 282, 'TFR ANNUO', num(s.progr.tfr)); kv(28, 294, 'QUOTA TFR', num(s.quota)); kv(300, 294, 'FONDO TFR 31/12', num(s.tfrFondo));
  q.rect(22, 312, 551, 20 + s.leave.length * 12); ['Anno Prec.', 'Spettanti', 'Maturati', 'Goduti', 'Saldo Sp.', 'Saldo Mat.'].forEach((t, i) => T(q, 170 + i * 78, 323, t, { al: 'r', fs: 6.5 }));
  s.leave.forEach((l, i) => { const yy = 336 + i * 12; T(q, 28, yy, UP(l.label)); [l.prev, l.spettanti, l.accrued, l.used, r2(l.prev + l.spettanti - l.used), l.balance].forEach((v, j) => v && T(q, 170 + j * 78, yy, num(v), { al: 'r' })); });
  (s.note ?? []).forEach((t, i) => T(q, 28, 400 + i * 10, t, { fs: 6.8 }));
  return { pages: [p, q], absent: [], boxSecs: [], software: 'adp',
    exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo', 'tfr.quotaAnno']) };
}

/* ------------------------------------------------------------------ NoiPA: riepilogo + dettaglio */
export function noipa(s) {
  const p = new Page(), q = new Page(), P = s.person, C = s.company, L = 34, R = 561;
  const testa = (g) => { g.text(L, 36, 'NoiPA', { fs: 15, f: 'B' }); g.text(L, 46, 'Servizi al personale della Pubblica Amministrazione (facsimile sintetico)', { fs: 5.5 }); g.text(R, 34, 'ID cedolino 00000000417', { fs: 7.5, al: 'r' }); g.text(R, 47, `Rata: ${UP(MESI[s.month])} ${s.year}`, { fs: 10, f: 'B', al: 'r' }); g.line(L, 52, R, 52, 1); };
  testa(p); testa(q);
  const sez = (g, y, t) => { g.rect(L, y, R - L, 13, { fill: 0.85, lw: 0 }); g.text(L + 4, y + 9.5, t, { fs: 7.5, f: 'B' }); return y + 24; };
  const kv = (g, x, y, k, v) => { g.text(x, y, k, { fs: 6.8 }); g.text(x + 105, y, v, { fs: 7.4, f: 'B' }); };
  let y = sez(p, 60, 'DATI ANAGRAFICI'); kv(p, L + 4, y, 'Cognome e nome', P.nome); kv(p, 300, y, 'Codice fiscale', P.cf); kv(p, L + 4, y + 11, 'Data di nascita', date(P.nato)); kv(p, 300, y + 11, 'Domicilio fiscale', 'Fantasia (XX)'); kv(p, L + 4, y + 22, 'Partita di spesa fissa', P.matricola);
  y = sez(p, y + 30, 'ENTE DI APPARTENENZA'); kv(p, L + 4, y, 'Amministrazione', C.nome); kv(p, 300, y, 'Codice fiscale ente', C.cf); kv(p, L + 4, y + 11, 'Ufficio responsabile', 'RTS di Fantasia'); kv(p, 300, y + 11, 'Ufficio servizio', C.indirizzo);
  y = sez(p, y + 20, 'POSIZIONE GIURIDICO-ECONOMICA'); kv(p, L + 4, y, 'Qualifica', P.qualifica); kv(p, 300, y, 'Inquadramento', P.livello); kv(p, L + 4, y + 11, 'Tipo contratto', 'Tempo indeterminato'); kv(p, 300, y + 11, 'Decorrenza', date(P.assunto));
  y = sez(p, y + 20, 'DETTAGLIO DETRAZIONI'); s.detr.forEach((d, i) => { p.text(L + 4, y + i * 11, d.desc, { fs: 7 }); p.text(300, y + i * 11, num(d.amount), { fs: 7.4, al: 'r' }); });
  y = sez(p, y + 20, 'ESTREMI DI PAGAMENTO'); kv(p, L + 4, y, "Modalita' di pagamento", 'Accredito su conto corrente'); kv(p, 300, y, 'IBAN', 'IT00X0000000000000000000');
  y = sez(p, y + 14, 'DATI RIEPILOGATIVI DELLA RETRIBUZIONE');
  const acc = sum(s.voci.filter((v) => v.accessoria), (v) => v.amount), fisse = r2(s.comp - acc);
  const rit = [['Previdenziali', s.totInps], ['Fiscali', r2(s.netta + sum(s.addRows, (a) => a.amount))], ['Altre', sum(s.altreRows, (a) => a.amount)]];
  const rg = (t, v, o = {}) => { p.text(L + (o.ind ?? 4), y, t, { fs: 7.8, f: o.f }); p.text(R - 20, y, num(v), { fs: 8.2, al: 'r', f: o.f }); p.line(L, y + 3.5, R, y + 3.5, 0.2); y += 13; };
  p.text(R - 20, y, 'Importi in euro', { fs: 5.5, al: 'r' }); y += 11;
  rg('Competenze fisse', fisse); rg('Competenze accessorie', acc); rg('Totale competenze', s.comp, { f: 'B' }); rit.forEach(([t, v]) => rg(`Ritenute ${t.toLowerCase()}`, v, { ind: 14 })); rg('Totale ritenute', s.tratt, { f: 'B' }); rg('Conguagli fiscali e previdenziali', 0); y += 3; rg('TOTALE NETTO', s.netto, { f: 'B' });
  y = sez(p, y + 4, 'PROGRESSIVI'); ['Imponibile AC', 'IRPEF AC', 'Imponibile AP', 'IRPEF AP', 'Aliquota media', 'Aliquota massima'].forEach((t, i) => { p.text(L + 4 + i * 88, y, t, { fs: 6 }); p.text(L + 78 + i * 88, y + 11, [num(s.progr.fiscale), num(s.progr.irpef), num(0), num(0), '%23,41000', '%35,00000'][i], { fs: 7, al: 'r' }); });
  p.text(L, 828, 'Pag. 1 di 2', { fs: 6 }); q.text(L, 828, 'Pag. 2 di 2', { fs: 6 });
  y = 66; const det = (tit, rows, tot) => { y = sez(q, y, tit); q.text(L + 4, y, 'Codice', { fs: 6 }); q.text(L + 50, y, 'Descrizione', { fs: 6 }); q.text(L + 330, y, "Quantita'/periodo", { fs: 6, al: 'r' }); q.text(L + 420, y, 'Imponibile / aliq.', { fs: 6, al: 'r' }); q.text(R - 20, y, 'Importi', { fs: 6, al: 'r' }); y += 12;
    rows.forEach((r) => { q.text(L + 4, y, r.code ?? '', { fs: 7 }); q.text(L + 50, y, r.desc, { fs: 7.2 }); q.text(L + 330, y, r.periodo ?? `${String(s.month).padStart(2, '0')}/${s.year}`, { fs: 7, al: 'r' }); if (r.rate) q.text(L + 420, y, `${num(r.base)} ${num(r.rate, 2)}%`, { fs: 7, al: 'r' }); q.text(R - 20, y, num(r.amount), { fs: 7.4, al: 'r' }); y += 12; });
    q.text(L + 330, y, `Totale ${tit.toLowerCase()}`, { fs: 7, f: 'B', al: 'r' }); q.text(R - 20, y, num(tot), { fs: 7.4, f: 'B', al: 'r' }); y += 8; };
  q.text(L, y, 'DETTAGLIO DEL CEDOLINO', { fs: 9, f: 'B' }); y += 8;
  det('COMPETENZE FISSE', s.voci.filter((v) => !v.accessoria), fisse); det('COMPETENZE ACCESSORIE', s.voci.filter((v) => v.accessoria), acc); det('RITENUTE PREVIDENZIALI', s.contrib, s.totInps);
  det('RITENUTE FISCALI', [...s.rows.filter((r) => r.sec === 'irpef').map((r) => ({ ...r, code: 'IRP1' })), ...s.addRows], rit[1][1]); det('ALTRE RITENUTE', s.altreRows, rit[2][1]);
  y = sez(q, y + 6, 'CALCOLO IRPEF DEL MESE'); [['Imponibile fiscale', s.fiscale], ['Imposta lorda', s.lorda], ['Totale detrazioni', s.totDetr], ['Imposta netta', s.netta]].forEach(([t, v]) => { q.text(L + 4, y, t, { fs: 7 }); q.text(L + 330, y, num(v), { fs: 7.2, al: 'r' }); y += 11; });
  return { pages: [p, q], absent: ['tfr.quota', 'tfr.fondo', 'leave'], boxSecs: [], software: 'noipa', exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta']) };
}

/* ------------------------------------------------------------------ Colf */
export function colf(s) {
  const p = new Page(), L = 40, R = 555, P = s.person, C = s.company; let y = 40;
  p.text(297, y, 'CEDOLINO PAGA MENSILE', { fs: 13, f: 'B', al: 'c' }); p.text(297, y + 13, 'Lavoro domestico', { fs: 8, al: 'c' });
  p.rect(L, 64, 254, 62); p.rect(L + 261, 64, 254, 62);
  [['DATORE DI LAVORO', C.nome, C.cf, C.indirizzo, L], ['LAVORATRICE', P.nome, P.cf, 'Via delle Prove 3, Fantasia (XX)', L + 261]].forEach(([t, n, cf, ind, x]) => { p.text(x + 4, 73, t, { fs: 6 }); p.text(x + 4, 86, n, { fs: 9, f: 'B' }); p.text(x + 4, 98, `C.F. ${cf}`, { fs: 7.5 }); p.text(x + 4, 109, ind, { fs: 7.5 }); });
  p.text(L + 265, 120, `Assunta il ${date(P.assunto)}   Livello ${P.livello}   Convivente: NO`, { fs: 7 });
  p.text(L, 142, `Periodo di paga: ${MESI[s.month]} ${s.year}`, { fs: 9.5, f: 'B' }); p.text(R, 142, `Paga oraria concordata ${num(s.payElements[0][1])}`, { fs: 8, al: 'r' });
  y = 152; const c = { q: 285, b: 345, f: 410, c: 482, t: 550 };
  p.rect(L, y, R - L, 15, { fill: 0.92 }); p.text(L + 4, y + 10, 'Descrizione', { fs: 7, f: 'B' }); for (const [x, t] of [[c.q, 'Tempo'], [c.b, 'Base'], [c.f, 'Figurativo'], [c.c, 'Competenze'], [c.t, 'Trattenute']]) p.text(x, y + 10, t, { fs: 7, f: 'B', al: 'r' });
  y += 27;
  for (const r of [...s.voci, ...(s.figurativi ?? []), ...s.contrib, ...s.altreRows]) { p.text(L + 4, y, r.desc, { fs: 8 }); if (r.qty !== undefined) p.text(c.q, y, `${num(r.qty)}${r.unit === 'gg' ? 'GG' : 'ORE'}`, { fs: 7.6, al: 'r' }); if (r.base !== undefined && r.qty !== undefined) p.text(c.b, y, num(r.base, r.unit === 'gg' ? 2 : 3), { fs: 7.6, al: 'r' }); if (r.figurativo) p.text(c.f, y, num(r.figurativo), { fs: 7.6, al: 'r' }); else p.text(r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { fs: 7.6, al: 'r' }); p.line(L, y + 4, R, y + 4, 0.2); y += 14; }
  y += 8; p.text(L, y, 'Presenze', { fs: 7, f: 'B' }); calendarioRiga(p, L, y + 4, R - L, s, '4'); y += 44;
  band(p, L, y, 30, [[110, 'TOTALE LORDO', num(s.comp)], [125, 'Ritenute INPS a carico', num(s.contrib[0].amount)], [90, 'CAS.SA.COLF', num(s.contrib[1].amount)], [70, 'Arrotondamento', num(s.arrAtt || undefined)], [120, 'RETRIBUZIONE NETTA', num(s.netto), { f: 'B', fs: 11 }]], { fs: 9, lfs: 6 });
  y += 48; p.text(L, y, 'Ratei maturati nel mese (non corrisposti)', { fs: 7, f: 'B' }); [['Rateo ferie', '2,17 gg'], ['Rateo 13a', num(s.rateo13)], ['Rateo TFR', num(s.quota)]].forEach(([k, v], i) => { p.text(L + i * 170, y + 13, k, { fs: 7.5 }); p.text(L + 130 + i * 170, y + 13, v, { fs: 7.5, al: 'r' }); });
  p.text(L, y + 40, 'Il datore di lavoro domestico non è sostituto d\'imposta: le imposte si versano con la dichiarazione dei redditi.', { fs: 7 });
  p.text(L, y + 80, 'Firma del datore di lavoro ____________________', { fs: 7.5 }); p.text(R, y + 80, 'Firma per ricevuta ____________________', { fs: 7.5, al: 'r' });
  return { pages: [p], absent: ['bases.irpefLorda', 'bases.irpefNetta', 'bases.fiscale'], boxSecs: [], software: null, exp: { ...baseExp(s, ['totals.competenze', 'totals.netto', 'totals.arrAtt', 'tfr.quota']), 'totals.trattenute': s.tratt } };
}

/* ------------------------------------------------------------------ Generico A: colonna unica, trattenute con segno meno finale */
export function genericoUnico(s) {
  const p = new Page(), L = 36, R = 559, P = s.person, C = s.company;
  p.text(L, 34, C.nome, { fs: 11, f: 'B' }); p.text(L, 44, `${C.indirizzo}  P.IVA ${C.cf}`, { fs: 6.8 }); p.text(R, 34, 'PROSPETTO DI PAGA', { fs: 11, f: 'B', al: 'r' }); p.text(R, 46, `Competenza ${String(s.month).padStart(2, '0')}/${s.year}`, { fs: 9, al: 'r' });
  const kv = (x, y, k, v) => { p.text(x, y, `${k}:`, { fs: 7 }); p.text(x + 80, y, v, { fs: 7.6 }); }; p.rect(L, 52, R - L, 52);
  kv(L + 4, 63, 'Lavoratore', P.nome); kv(300, 63, 'Cod. fiscale', P.cf); kv(L + 4, 75, 'Matricola', P.matricola); kv(300, 75, 'Assunto il', date(P.assunto)); kv(L + 4, 87, 'Inquadramento', P.qualifica); kv(300, 87, 'Livello', P.livello); kv(L + 4, 99, 'Contratto', P.ccnl); kv(300, 99, 'Nato il', date(P.nato));
  let y = 122; const c = { b: L + 40, q: L + 118, u: L + 124, a: R - 70, n: R - 4 };
  p.rect(L, y - 10, R - L, 14, { fill: 0.9 });
  p.text(c.b + 12, y, 'Valore', { fs: 6.8, al: 'r' }); p.text(c.q, y, "Q.ta'", { fs: 6.8, al: 'r' }); p.text(c.u, y, 'U.M.', { fs: 6.8 }); p.text(L + 160, y, 'Voce retributiva', { fs: 6.8 }); p.text(c.a, y, 'Importo', { fs: 6.8, al: 'r' }); p.text(c.n, y, 'Imponibile', { fs: 6.8, al: 'r' }); y += 15;
  const riga = (r) => { if (r.base !== undefined && r.sec === 'voce') p.text(c.b + 12, y, num(r.base, 5), { fs: 7.4, al: 'r' }); if (r.qty !== undefined) { p.text(c.q, y, num(r.qty), { fs: 7.4, al: 'r' }); p.text(c.u, y, r.unit ?? '', { fs: 7 }); } if (r.rate !== undefined) { p.text(c.q, y, num(r.rate, 2), { fs: 7.4, al: 'r' }); p.text(c.u, y, '%', { fs: 7 }); }
    p.text(L + 160, y, r.desc, { fs: 7.4 }); if (r.side !== 'info') { p.text(c.a, y, num(r.amount), { fs: 7.4, al: 'r' }); if (r.side === 'tratt') p.text(c.a + 1, y, '-', { fs: 7.4 }); } if (r.base !== undefined && r.sec !== 'voce') p.text(c.n, y, num(r.base), { fs: 7.4, al: 'r' }); y += 11; };
  const sub = (t) => { p.text(L + 160, y, t, { fs: 6.6, f: 'B' }); y += 11; };
  sub('RETRIBUZIONE'); s.voci.forEach(riga); sub('CONTRIBUTI A CARICO DEL LAVORATORE'); [...s.contrib, ...s.prevRows].forEach(riga); sub('IMPOSTE');
  riga({ side: 'info', desc: 'Imponibile fiscale', base: s.fiscale }); riga({ side: 'info', desc: 'Imposta lorda', base: s.lorda }); s.detr.forEach((d) => riga({ side: 'info', desc: d.desc, base: d.amount })); s.rows.filter((r) => ['irpef', 'add', 'sost'].includes(r.sec)).forEach(riga);
  if (s.credRows.length + s.altreRows.length) { sub('ALTRE VOCI'); [...s.credRows, ...s.altreRows].forEach(riga); }
  y = 560; p.line(L, y, R, y, 1); const tt = (t, v, o = {}) => { y += 14; p.text(L + 160, y, t, { fs: 8, ...o }); p.text(c.a, y, v, { fs: 8.5, al: 'r', ...o }); };
  tt('Totale spettanze', num(s.comp)); tt('Totale ritenute', num(s.tratt)); p.text(c.a + 1, y, '-', { fs: 8.5 }); tt('Arrotondamento', num(s.arrAtt)); y += 4; tt('Netto da pagare', `€ ${num(s.netto)}`, { f: 'B', fs: 11 });
  y += 24; p.rect(L, y, R - L, 20 + s.leave.length * 12); ['Matur.', 'Godute', 'Residue', 'Anno prec.'].forEach((t, i) => p.text(L + 200 + i * 75, y + 9, t, { fs: 6.4, al: 'r' }));
  s.leave.forEach((l, i) => { p.text(L + 4, y + 22 + i * 12, `${l.label} (${l.unit})`, { fs: 7 }); [l.accrued, l.used, l.balance, l.prev].forEach((v, j) => v && p.text(L + 200 + j * 75, y + 22 + i * 12, num(v), { fs: 7.4, al: 'r' })); });
  y += 40 + s.leave.length * 12; p.text(L + 4, y, 'T.F.R.', { fs: 7, f: 'B' }); [['retribuzione utile', s.utile], ['accantonamento del mese', s.quota], ['fondo al 31/12 a.p.', s.tfrFondo]].forEach(([k, v], i) => { p.text(L + 50 + i * 165, y, k, { fs: 6.6 }); p.text(L + 190 + i * 165, y, num(v), { fs: 7.4, al: 'r' }); });
  y += 14; p.text(L + 4, y, 'Progressivi anno', { fs: 7, f: 'B' }); [['imponibile INPS', s.progr.inps], ['imponibile fiscale', s.progr.fiscale], ['IRPEF versata', s.progr.irpef]].forEach(([k, v], i) => { p.text(L + 70 + i * 158, y, k, { fs: 6.6 }); p.text(L + 190 + i * 158, y, num(v), { fs: 7.4, al: 'r' }); });
  return { pages: [p], absent: [], boxSecs: [], software: null, exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo']) };
}

/* ------------------------------------------------------------------ Generico B: importi a sinistra (COMPETENZE per prima), pagina ruotata */
export function genericoCompetenzePrima(s) {
  const p = new Page({ rotate: 90 }), L = 30, R = 565, W = R - L, P = s.person, C = s.company;
  p.rect(L, 24, W, 44); p.text(L + 6, 38, C.nome, { fs: 12, f: 'B' }); p.text(L + 6, 49, C.indirizzo, { fs: 6.8 }); p.text(L + 6, 59, `Codice fiscale ${C.cf}`, { fs: 6.8 }); p.text(R - 6, 38, `Mese: ${UP(MESI[s.month]).slice(0, 3)} ${s.year}`, { fs: 11, f: 'B', al: 'r' }); p.text(R - 6, 52, 'Libro unico del lavoro - foglio 0000817', { fs: 6.4, al: 'r' });
  let y = band(p, L, 72, 23, [[70, 'Matricola', P.matricola, { al: 'l' }], [215, 'Nominativo', P.nome, { al: 'l', f: 'B', fs: 9 }], [130, 'Codice fiscale', P.cf, { al: 'l' }], [120, 'Data assunzione', date(P.assunto), { al: 'l' }]], { lfs: 5.6 });
  y = band(p, L, y, 23, [[185, 'Qualifica', P.qualifica, { al: 'l' }], [100, 'Livello', P.livello, { al: 'l' }], [250, 'CCNL applicato', P.ccnl, { al: 'l' }]], { lfs: 5.6 });
  y = band(p, L, y, 23, s.payElements.map(([l, v]) => [W / s.payElements.length, l, num(v)]), { lfs: 5.6 }) + 6;
  const top = y, bot = 560, c = { c: L + 62, t: L + 126, d: L + 134, q: R - 122, b: R - 50, r: R - 6 };
  p.rect(L, top, W, bot - top); p.rect(L, top, W, 14, { fill: 0.88 });
  p.text(c.c, y + 9.5, 'COMPETENZE', { fs: 6, f: 'B', al: 'r' }); p.text(c.t, y + 9.5, 'TRATTENUTE', { fs: 6, f: 'B', al: 'r' }); p.text(c.d, y + 9.5, 'DESCRIZIONE DELLA VOCE', { fs: 6, f: 'B' }); p.text(c.q, y + 9.5, 'ORE/GG', { fs: 6, f: 'B', al: 'r' }); p.text(c.b, y + 9.5, 'IMPONIBILE', { fs: 6, f: 'B', al: 'r' }); p.text(c.r, y + 9.5, 'ALIQ.%', { fs: 6, f: 'B', al: 'r' });
  for (const x of [L + 66, L + 130, R - 160, R - 118, R - 46]) p.line(x, top, x, bot, 0.25);
  y += 26;
  const riga = (r) => { if (r.side !== 'info' && r.amount !== undefined) p.text(r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { fs: 7.4, al: 'r' }); p.text(c.d, y, r.desc, { fs: 7.4 }); if (r.qty !== undefined) p.text(c.q, y, num(r.qty), { fs: 7.4, al: 'r' }); if (r.base !== undefined) p.text(c.b, y, num(r.base), { fs: 7.4, al: 'r' }); if (r.rate !== undefined) p.text(c.r, y, num(r.rate), { fs: 7.4, al: 'r' }); y += 11.4; };
  s.voci.forEach((v) => riga(v.sec === 'voce' && v.side === 'info' ? { ...v, base: v.figurativo } : v)); [...s.contrib, ...s.prevRows].forEach(riga); riga({ side: 'info', desc: 'Reddito imponibile IRPEF', base: s.fiscale }); riga({ side: 'info', desc: 'IRPEF lorda del mese', base: s.lorda }); s.detr.forEach((d) => riga({ side: 'info', desc: d.desc, base: d.amount }));
  s.rows.filter((r) => ['irpef', 'add', 'sost', 'cred', 'altre', 'arr'].includes(r.sec)).forEach(riga);
  y = band(p, L, bot + 5, 28, [[125, 'NETTO A PAGARE', num(s.netto), { f: 'B', fs: 12 }], [100, 'ARROTONDAMENTO', num(s.arrAtt || undefined)], [155, 'TOTALE COMPETENZE', num(s.comp)], [155, 'TOTALE TRATTENUTE', num(s.tratt)]], { fs: 9, lfs: 6 }) + 5;
  y = band(p, L, y, 24, [[134, 'IMPONIBILE PREVIDENZIALE', num(s.impInps)], [134, 'RETRIBUZIONE UTILE TFR', num(s.utile)], [134, 'TFR MATURATO MESE', num(s.quota)], [133, 'FONDO TFR AL 31/12', num(s.tfrFondo)]], { lfs: 5.6 });
  y = band(p, L, y, 24, [[134, 'PROGR. IMPONIBILE IRPEF', num(s.progr.fiscale)], [134, 'PROGR. IRPEF TRATTENUTA', num(s.progr.irpef)], [134, 'PROGR. IMPONIBILE INPS', num(s.progr.inps)], [133, 'PROGR. TFR', num(s.progr.tfr)]], { lfs: 5.6 }) + 6;
  s.leave.forEach((l) => { y = band(p, L, y, 24, [[107, l.label, l.unit === 'giorni' ? 'giorni' : 'ore', { al: 'l' }], [107, 'RESIDUO A.P.', num(l.prev || undefined)], [107, 'SPETTANTI', num(l.accrued || undefined)], [107, 'FRUITO', num(l.used || undefined)], [107, 'SALDO', num(l.balance)]], { lfs: 5.6 }); });
  (s.note ?? []).forEach((t, i) => p.text(L, y + 14 + i * 9, t, { fs: 6.8 }));
  return { pages: [p], absent: [], boxSecs: [], software: null, exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo', 'tfr.quotaAnno']) };
}

/* ------------------------------------------------------------------ LUL a colonna neutra, con sezione VOCI NEUTRE */
export function neutra(s) {
  const p = new Page(), L = 28, R = 567, W = R - L, P = s.person, C = s.company, o = { al: 'l' };
  let y = band(p, L, 22, 24, [[260, 'AZIENDA', C.nome, { al: 'l', f: 'B', fs: 8.5 }], [139, 'CODICE FISCALE AZIENDA', C.cf, o], [140, 'PERIODO DI PAGA', `${MESI[s.month]}/${s.year}`, { al: 'l', f: 'B', fs: 9 }]]);
  y = band(p, L, y, 24, [[60, 'MATRICOLA', P.matricola, o], [200, 'DIPENDENTE', P.nome, { al: 'l', f: 'B', fs: 8.5 }], [139, 'CODICE FISCALE', P.cf, o], [70, 'NASCITA', date(P.nato), o], [70, 'ASSUNZIONE', date(P.assunto), o]]);
  y = band(p, L, y, 24, [[160, 'QUALIFICA', P.qualifica, o], [60, 'LIVELLO', P.livello, o], [179, 'C.C.N.L.', P.ccnl, { al: 'l', fs: 6.6 }], [70, 'GG DETR.', String(s.giorni)], [70, 'ORE LAVORATE', num(s.oreLav ?? 168)]]);
  y = band(p, L, y, 24, s.payElements.map(([l, v]) => [W / s.payElements.length, l, num(v, 5)])) + 4;
  const top = y, bot = 585, c = { q: L + 292, b: L + 372, c: L + 455, t: R - 4 }; p.rect(L, top, W, bot - top); p.rect(L, top, W, 14, { fill: 0.9 });
  p.text(L + 3, y + 9.5, 'VOCE', { fs: 5.8, f: 'B' }); p.text(L + 44, y + 9.5, 'DESCRIZIONE', { fs: 5.8, f: 'B' }); for (const [x, t] of [[c.q, 'ORE/GG./NUM.'], [c.b, 'VAL.UNIT./NEUTRA'], [c.c, 'COMPETENZE'], [c.t, 'TRATTENUTE']]) p.text(x, y + 9.5, t, { fs: 5.8, f: 'B', al: 'r' });
  for (const x of [L + 40, L + 244, L + 296, L + 376, L + 459]) p.line(x, top, x, bot, 0.25);
  y += 25; let k = 100;
  const riga = (r) => { p.text(L + 6, y, String(k).padStart(4, '0'), { fs: 7 }); k += 7; p.text(L + 44, y, r.desc, { fs: 7.2 }); if (r.qty !== undefined || r.rate !== undefined) p.text(c.q, y, r.rate !== undefined ? `${num(r.rate, r.rate % 1 ? 4 : 2)}%` : num(r.qty), { fs: 7.2, al: 'r' }); if (r.base !== undefined) p.text(c.b, y, num(r.base, r.sec === 'voce' ? 5 : 2), { fs: 7.2, al: 'r' }); if (r.side !== 'info') p.text(r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { fs: 7.2, al: 'r' }); y += 10.2; };
  s.voci.forEach(riga); s.contrib.forEach(riga); s.prevRows.forEach(riga); s.rows.filter((r) => ['irpef', 'sost', 'add', 'cred', 'altre', 'arr'].includes(r.sec)).forEach(riga);
  y += 4; p.line(L, y - 7, R, y - 7, 0.4); p.text(L + 44, y + 2, 'VOCI NEUTRE', { fs: 6.4, f: 'B' }); y += 13;
  const n = (desc, base) => riga({ desc, base, side: 'info' });
  n('Imponibile INPS', s.impInps); n('Imponibile IRPEF', s.fiscale); s.sost.forEach((x) => n(`Imponibile sostitutiva ${x.rate}%`, x.base)); n('IRPEF lorda', s.lorda); s.detr.forEach((d) => n(d.desc, d.amount)); n('Totale detrazioni', s.totDetr); n('IRPEF netta', s.netta); n('Retribuzione utile TFR', s.utile); n('Quota TFR mese', s.quota); n('Contributo INPS c/ditta', r2(s.impInps * 0.2881));
  y = band(p, L, bot + 4, 26, [[135, 'TOTALE COMPETENZE', num(s.comp)], [135, 'TOTALE TRATTENUTE', num(s.tratt)], [110, 'ARROTONDAMENTO', num(s.arrAtt || undefined)], [159, 'NETTO IN BUSTA', num(s.netto), { f: 'B', fs: 12 }]], { fs: 8.5 }) + 4;
  p.rect(L, y, W, 14 + s.leave.length * 11); ['RES. ANNI PREC.', 'MATURATE', 'GODUTE', 'SALDO'].forEach((t, i) => p.text(L + 170 + i * 85, y + 8, t, { fs: 5.4, al: 'r' })); s.leave.forEach((l, i) => { p.text(L + 4, y + 20 + i * 11, l.label, { fs: 7 }); p.text(L + 82, y + 20 + i * 11, l.unit === 'giorni' ? 'GG' : 'ORE', { fs: 6 }); [l.prev, l.accrued, l.used, l.balance].forEach((v, j) => v && p.text(L + 170 + j * 85, y + 20 + i * 11, num(v), { fs: 7, al: 'r' })); });
  y += 20 + s.leave.length * 11; y = band(p, L, y, 22, [[135, 'PROGR. IMP. INPS', num(s.progr.inps)], [135, 'PROGR. IMP. IRPEF', num(s.progr.fiscale)], [135, 'PROGR. IRPEF', num(s.progr.irpef)], [134, 'TFR FONDO 31/12', num(s.tfrFondo)]]) + 4;
  calendarioRiga(p, L, y, W, s); (s.note ?? []).forEach((t, i) => p.text(L, y + 36 + i * 8, t, { fs: 6.4 }));
  return { pages: [p], absent: [], boxSecs: [], software: null, exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo']) };
}

/* ------------------------------------------------------------------ "Foglio retribuzione": colonna PERIODO, nessun totale trattenute stampato */
export function foglio(s) {
  const p = new Page(), L = 32, R = 563, W = R - L, P = s.person, C = s.company, m = `${UP(MESI[s.month]).slice(0, 3)} ${s.year}`;
  p.text(L, 34, 'FOGLIO RETRIBUZIONE', { fs: 12, f: 'B' }); p.text(R, 34, `${UP(MESI[s.month])} ${s.year}`, { fs: 11, f: 'B', al: 'r' });
  let y = band(p, L, 42, 24, [[266, 'DITTA', C.nome, { al: 'l', f: 'B', fs: 8.5 }], [265, 'SEDE', C.indirizzo, { al: 'l' }]]); y = band(p, L, y, 24, [[60, 'NUMERO', P.matricola, { al: 'l' }], [206, 'COGNOME E NOME', P.nome, { al: 'l', f: 'B', fs: 8.5 }], [135, 'CODICE FISCALE', P.cf, { al: 'l' }], [130, 'DATA ASSUNZIONE', date(P.assunto), { al: 'l' }]]);
  y = band(p, L, y, 24, [[180, 'QUALIFICA', P.qualifica, { al: 'l' }], [86, 'LIVELLO', P.livello, { al: 'l' }], [175, 'CONTRATTO', P.ccnl, { al: 'l', fs: 6.6 }], [90, 'PART TIME %', P.pt ? num(P.pt) : '']]) + 6;
  const top = y, bot = 520, c = { p: L + 215, b: L + 330, o: L + 380, c: L + 455, t: R - 4 }; p.rect(L, top, W, bot - top); p.rect(L, top, W, 14, { fill: 0.9 });
  p.text(L + 4, y + 9.5, 'DESCRIZIONE', { fs: 6, f: 'B' }); p.text(c.p, y + 9.5, 'PERIODO', { fs: 6, f: 'B' }); for (const [x, t] of [[c.b, 'DATO BASE'], [c.o, 'ORE'], [c.c, 'COMPETENZE'], [c.t, 'TRATTENUTE']]) p.text(x, y + 9.5, t, { fs: 6, f: 'B', al: 'r' }); y += 26;
  const riga = (r) => { p.text(L + 4, y, r.desc, { fs: 7.6 }); p.text(c.p, y, r.testo ?? m, { fs: 7 }); if (r.base !== undefined) p.text(c.b, y, num(r.base, r.sec === 'voce' ? 5 : 2), { fs: 7.4, al: 'r' }); if (r.qty !== undefined || r.rate !== undefined) p.text(c.o, y, r.rate !== undefined ? `${num(r.rate, 3)}` : num(r.qty), { fs: 7.4, al: 'r' }); if (r.side !== 'info') p.text(r.side === 'tratt' ? c.t : c.c, y, num(r.amount), { fs: 7.4, al: 'r' }); y += 11.6; };
  [...s.voci, ...s.contrib, ...s.prevRows].forEach(riga); riga({ side: 'info', desc: 'Imponibile fiscale', base: s.fiscale }); riga({ side: 'info', desc: 'Imposta lorda', base: s.lorda }); s.detr.forEach((d) => riga({ side: 'info', desc: d.desc, base: d.amount })); s.rows.filter((r) => ['irpef', 'sost', 'add', 'cred', 'altre', 'arr'].includes(r.sec)).forEach(riga);
  const fisc = r2(s.netta + sum(s.addRows, (a) => a.amount)), pv = r2(s.totInps + s.totPrev), varie = r2(s.tratt - fisc - pv);
  y = band(p, L, bot + 5, 27, [[89, 'COMPETENZE LORDE', num(s.comp)], [89, 'TRATT. PREVIDENZIALI', num(pv)], [89, 'TRATT. FISCALI NETTE', num(fisc)], [89, 'TRATT. VARIE', num(varie)], [60, 'CONGUAGLIO +/-', ''], [50, 'ARROTOND.', num(s.arrAtt || undefined)], [65, 'NETTO A PAGARE', num(s.netto), { f: 'B', fs: 10 }]], { fs: 8 }) + 6;
  y = band(p, L, y, 24, [[133, 'IMPONIBILE INPS', num(s.impInps)], [133, 'IMPONIBILE TFR', num(s.utile)], [133, 'TFR DEL MESE', num(s.quota)], [132, 'TFR AL 31/12', num(s.tfrFondo)]]) + 6;
  p.rect(L, y, W, 16 + s.leave.length * 12); ['A.P.', 'MATURATE', 'GODUTE', 'RESIDUE'].forEach((t, i) => p.text(L + 180 + i * 85, y + 9, t, { fs: 5.6, al: 'r' })); s.leave.forEach((l, i) => { p.text(L + 4, y + 22 + i * 12, `${UP(l.label)} ORE`, { fs: 7 }); [l.prev, l.accrued, l.used, l.balance].forEach((v, j) => v && p.text(L + 180 + j * 85, y + 22 + i * 12, num(v), { fs: 7.2, al: 'r' })); });
  y += 28 + s.leave.length * 12; (s.note ?? []).forEach((t, i) => p.text(L, y + 8 + i * 9, t, { fs: 6.8 }));
  return { pages: [p], absent: [], boxSecs: [], software: null, exp: baseExp(s, ['totals.competenze', 'totals.trattenute', 'totals.netto', 'totals.arrAtt', 'bases.inps', 'bases.fiscale', 'bases.irpefLorda', 'bases.detrazioni', 'bases.irpefNetta', 'tfr.quota', 'tfr.utile', 'tfr.fondo']) };
}

/* ------------------------------------------------------------------ Documenti che NON sono buste paga */
export function certificazioneUnica(P, C, year) {
  const a = new Page(), b = new Page(), L = 40, W = 515;
  a.text(L, 46, 'CERTIFICAZIONE', { fs: 16, f: 'B' }); a.text(L, 62, `UNICA${year}`, { fs: 16, f: 'B' }); a.text(555, 46, 'agenzia delle entrate (facsimile di prova)', { fs: 7, al: 'r' }); a.text(L, 80, `CERTIFICAZIONE DI CUI ALL'ART. 4, COMMI 6-ter e 6-quater, DEL D.P.R. 22 LUGLIO 1998, n. 322, RELATIVA ALL'ANNO ${year - 1}`, { fs: 6.6 });
  let y = band(a, L, 95, 26, [[150, 'Codice fiscale', C.cf, { al: 'l' }], [365, 'Cognome o Denominazione', C.nome, { al: 'l' }]]); a.text(L, 92, 'DATI ANAGRAFICI  Dati relativi al datore di lavoro, ente pensionistico o altro sostituto d\'imposta', { fs: 6 }); y = band(a, L, y + 14, 26, [[150, 'Codice fiscale', P.cf, { al: 'l' }], [365, 'Cognome e Nome', P.nome, { al: 'l' }]]);
  a.text(L, y + 40, 'FIRMA DEL SOSTITUTO D\'IMPOSTA  ____________________', { fs: 7 });
  b.text(L, 40, 'CERTIFICAZIONE LAVORO DIPENDENTE, ASSIMILATI ED ASSISTENZA FISCALE', { fs: 9, f: 'B' }); b.text(L, 52, 'DATI FISCALI - Redditi di lavoro dipendente e assimilati con contratto a tempo indeterminato', { fs: 7 });
  y = 60; [[['1  Redditi di lavoro dipendente', 26412.38], ['6  Giorni lavoro dipendente', 365], ['8  Data inizio rapporto', '01/03/2018']], [['21  Ritenute Irpef', 3417.62], ['22  Addizionale regionale', 401.47], ['27  Addizionale comunale saldo', 98.31]], [['361  Imposta lorda', 6074.85], ['367  Detrazioni lavoro dipendente', 2055.31], ['374  Totale detrazioni', 2055.31]], [['811  TFR maturato', 2011.33], ['813  TFR destinato al fondo', ''], ['809  TFR erogato', '']]].forEach((r) => { y = band(b, L, y, 26, r.map(([l, v]) => [W / 3, l, typeof v === 'number' && v !== 365 ? num(v) : String(v)])); });
  b.text(L, y + 14, 'DATI PREVIDENZIALI ED ASSISTENZIALI INPS LAVORATORI SUBORDINATI', { fs: 7.5, f: 'B' }); band(b, L, y + 18, 26, [[130, '1 Matricola azienda', C.inps, { al: 'l' }], [130, '4 Imponibile previdenziale', num(29083)], [130, '6 Contributi a carico lavoratore trattenuti', num(2672.73)], [125, 'Mesi', 'T']]);
  return [a, b];
}
export function cedolinoPensione(P, month, year) {
  const p = new Page(), L = 40, R = 555; p.text(L, 44, 'INPS', { fs: 18, f: 'B' }); p.text(L, 56, 'Istituto Nazionale Previdenza Sociale (facsimile di prova)', { fs: 7 }); p.text(R, 44, 'CEDOLINO DELLA PENSIONE', { fs: 13, f: 'B', al: 'r' }); p.text(R, 58, `Rata di ${MESI[month]} ${year}`, { fs: 10, al: 'r' });
  p.text(L, 84, 'Pensionato', { fs: 7 }); p.text(L + 90, 84, P.nome, { fs: 9, f: 'B' }); p.text(L, 97, 'Codice fiscale', { fs: 7 }); p.text(L + 90, 97, P.cf, { fs: 8 }); p.text(L, 110, 'Categoria VO', { fs: 7 }); p.text(L + 90, 110, 'Certificato n. 00000417   Sede 0000', { fs: 8 }); p.text(300, 97, 'Ufficio pagatore: Banca Immaginaria', { fs: 7.5 });
  let y = 140; p.rect(L, y - 12, R - L, 16, { fill: 0.9 }); p.text(L + 4, y, 'Descrizione', { fs: 7.5, f: 'B' }); p.text(430, y, 'Importo a credito', { fs: 7.5, f: 'B', al: 'r' }); p.text(R - 5, y, 'Importo a debito', { fs: 7.5, f: 'B', al: 'r' });
  [['Pensione lorda', 1742.36, 0], ['Ritenuta IRPEF', 0, 231.17], ['Addizionale regionale', 0, 26.84], ['Addizionale comunale', 0, 7.92], ['Acconto addizionale comunale', 0, 3.41]].forEach(([d, c, t]) => { y += 15; p.text(L + 4, y, d, { fs: 8.5 }); if (c) p.text(430, y, num(c), { fs: 8.5, al: 'r' }); if (t) p.text(R - 5, y, num(t), { fs: 8.5, al: 'r' }); p.line(L, y + 4, R, y + 4, 0.2); });
  y += 30; p.text(L + 4, y, 'IMPORTO NETTO DELLA PENSIONE', { fs: 10, f: 'B' }); p.text(R - 5, y, `€ ${num(1473.02)}`, { fs: 12, f: 'B', al: 'r' }); p.text(L + 4, y + 30, 'Le informazioni sulla pensione sono disponibili nell\'area riservata del sito dell\'Istituto.', { fs: 7.5 }); return [p];
}
export function cartellino(P, C, month, year) {
  const p = new Page(), L = 36, R = 559, s = { month, year, cal: { FE: [12, 13] } }; p.text(L, 34, C.nome, { fs: 10, f: 'B' }); p.text(R, 34, 'CARTELLINO PRESENZE', { fs: 12, f: 'B', al: 'r' }); p.text(L, 48, `Dipendente ${P.matricola} ${P.nome}`, { fs: 8 }); p.text(L + 270, 48, P.cf, { fs: 7.5 }); p.text(R, 48, `${MESI[month]} ${year}`, { fs: 9, al: 'r' });
  let y = 66; const xs = [L + 4, 90, 140, 190, 240, 310, 370, 430]; ['Giorno', 'Entrata', 'Uscita', 'Entrata', 'Uscita', 'Ore ord.', 'Straord.', 'Giustificativo'].forEach((t, i) => p.text(xs[i], y, t, { fs: 6.6, f: 'B' })); let o = 0;
  for (let d = 1; d <= daysIn(year, month); d++) { const g = giorno(s, d); y += 16; p.line(L, y + 5, R, y + 5, 0.2); p.text(xs[0], y, `${g.l} ${String(d).padStart(2, '0')}`, { fs: 7.6 }); if (!g.riposo && !g.fest && !g.sigla) { ['08:3' + (d % 5), '12:30', '13:3' + (d % 4), '17:4' + (d % 6)].forEach((t, i) => p.text(xs[i + 1], y, t, { fs: 7.6 })); p.text(340, y, '8,00', { fs: 7.6, al: 'r' }); o += 8; if (d % 9 === 0) p.text(395, y, '1,00', { fs: 7.6, al: 'r' }); } else p.text(xs[7], y, g.sigla ? 'Ferie 8,00' : g.fest ? 'Festività' : 'Riposo', { fs: 7.6 }); }
  p.text(L + 4, y + 22, 'TOTALE ORE', { fs: 8, f: 'B' }); p.text(340, y + 22, num(o), { fs: 8, f: 'B', al: 'r' }); p.text(L + 4, y + 36, 'Saldo ferie 46,00 ore    Saldo ROL 12,50 ore', { fs: 7.5 }); p.text(R, y + 60, 'Firma del responsabile ______________', { fs: 7, al: 'r' }); return [p];
}
export function f24(P, year) {
  const p = new Page(), L = 34, W = 527; p.text(L, 40, 'MODELLO DI PAGAMENTO UNIFICATO', { fs: 11, f: 'B' }); p.text(561, 40, 'F24 (facsimile di prova)', { fs: 11, f: 'B', al: 'r' }); p.text(L, 54, 'DELEGA IRREVOCABILE A: BANCA IMMAGINARIA   AGENZIA FANTASIA   PROV. XX', { fs: 7 });
  let y = 62; p.text(L, y + 8, 'CONTRIBUENTE', { fs: 7.5, f: 'B' }); y = band(p, L, y + 12, 26, [[160, 'CODICE FISCALE', P.cf, { al: 'l' }], [367, 'cognome, denominazione o ragione sociale / nome', P.nome, { al: 'l' }]]);
  const sez = (t, hdr, rows, tot) => { y += 14; p.text(L, y, t, { fs: 7.5, f: 'B' }); y += 3; const w = W / hdr.length; p.rect(L, y, W, 11, { fill: 0.92 }); hdr.forEach((h, i) => p.text(L + (i + 1) * w - 3, y + 8, h, { fs: 5.2, al: 'r' })); y += 11; for (const r of rows) { r.forEach((v, i) => { p.rect(L + i * w, y, w, 13); p.text(L + (i + 1) * w - 3, y + 9.5, v, { fs: 7.6, al: 'r' }); }); y += 13; } p.text(L + 280, y + 11, 'TOTALE', { fs: 6.5 }); p.text(L + W - 90, y + 11, tot, { fs: 8, al: 'r', f: 'B' }); p.text(L + W - 80, y + 11, 'SALDO (A-B)', { fs: 6 }); y += 14; };
  sez('SEZIONE ERARIO', ['codice tributo', 'rateazione/regione/prov./mese rif.', 'anno di riferimento', 'importi a debito versati', 'importi a credito compensati'], [['1001', '0011', String(year), '4.318,77', ''], ['1701', '0011', String(year), '', '298,63'], ['', '', '', '', '']], '4.318,77');
  sez('SEZIONE INPS', ['codice sede', 'causale contributo', 'matricola INPS', 'periodo di riferimento', 'importi a debito versati', 'importi a credito'], [['0000', 'DM10', '0000000000', `11 ${year}`, '9.204,00', '']], '9.204,00'); sez('SEZIONE REGIONI', ['codice regione', 'codice tributo', 'rateazione', 'anno', 'importi a debito versati', 'importi a credito'], [['00', '3802', '0011', String(year), '412,08', '']], '412,08'); sez('SEZIONE IMU E ALTRI TRIBUTI LOCALI', ['codice ente', 'codice tributo', 'rateazione', 'anno', 'importi a debito versati', 'importi a credito'], [['X999', '3848', '0011', String(year), '101,55', '']], '101,55');
  y += 16; p.text(L + 300, y, 'SALDO FINALE   EURO +', { fs: 9, f: 'B' }); p.text(L + W - 5, y, num(4318.77 - 298.63 + 9204 + 412.08 + 101.55), { fs: 11, f: 'B', al: 'r' }); p.text(L, y + 26, 'ESTREMI DEL VERSAMENTO   DATA 16/12/' + year, { fs: 7 }); return [p];
}
