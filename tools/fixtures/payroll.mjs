// Calcolo di una busta paga sintetica che quadra al centesimo.
// Non e' un motore paghe: serve a produrre numeri coerenti per i test. Parametri: note di ricerca tax.md.
export const r2 = (x) => { const s = x < 0 ? -1 : 1; return (s * Math.round(Math.abs(x) * 100 + 1e-6)) / 100 || 0; };
export const r5 = (x) => Math.round(x * 1e5 + 1e-6) / 1e5;
export const sum = (a, f = (x) => x) => r2(a.reduce((t, x) => t + f(x), 0));
export const MESI = ['', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
export const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const SCAGLIONI = {
  2024: [[28000, 0.23], [50000, 0.35], [Infinity, 0.43]],
  2025: [[28000, 0.23], [50000, 0.35], [Infinity, 0.43]],
  2026: [[28000, 0.23], [50000, 0.33], [Infinity, 0.43]],
};
export function irpefLorda(year, imp, frac = 1) { // frac = 1/12 per il mese
  let t = 0, lo = 0;
  for (const [hi, a] of SCAGLIONI[year]) { const top = hi * frac; if (imp > lo) t += (Math.min(imp, top) - lo) * a; lo = top; }
  return r2(Math.max(0, t));
}
export function detrLavoro(R, giorni) {
  let d = R <= 15000 ? 1955 : R <= 28000 ? 1910 + (1190 * (28000 - R)) / 13000 : R <= 50000 ? (1910 * (50000 - R)) / 22000 : 0;
  if (R > 25000 && R <= 35000) d += 65;
  return r2((d * giorni) / 365);
}
export function ulterioreDetr(R, giorni) {
  const d = R > 20000 && R <= 32000 ? 1000 : R > 32000 && R < 40000 ? (1000 * (40000 - R)) / 8000 : 0;
  return r2((d * giorni) / 365);
}

// Codice fiscale dal formato valido e carattere di controllo corretto, ma comune X9xx inesistente.
const DISP = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
export function finto(cognome, nome, g, m, a, donna, comune) {
  const cons = (s) => [...s.toUpperCase()].filter((c) => /[B-DF-HJ-NP-TV-Z]/.test(c)), voc = (s) => [...s.toUpperCase()].filter((c) => /[AEIOU]/.test(c));
  const tre = (s) => [...cons(s), ...voc(s), 'X', 'X', 'X'].slice(0, 3).join('');
  const cn = cons(nome), n = cn.length > 3 ? cn[0] + cn[2] + cn[3] : tre(nome);
  const c = tre(cognome) + n + String(a % 100).padStart(2, '0') + 'ABCDEHLMPRST'[m - 1] + String(g + (donna ? 40 : 0)).padStart(2, '0') + comune;
  let t = 0;
  [...c].forEach((ch, i) => { const v = /\d/.test(ch) ? +ch : ch.charCodeAt(0) - 65; t += i % 2 === 0 ? DISP[v] : v; });
  return c + String.fromCharCode(65 + (t % 26));
}

/* input: {
  year, month, kind, R (reddito annuo stimato), giorni (di detrazione),
  voci: [{ k, desc, qty, unit, base, amount?, side='comp', inps, irpef, tfr (default true), sost:5|15|1, group, ore, esente }],
  inps: [{ k, desc, rate }], agg1 (aliquota aggiuntiva 1%), prev: [{ k, desc, rate, ditta? }], add: [{ k, desc, amount, residuo }],
  altre: [{ k, desc, amount, group }], crediti: [{ k, desc, amount }], ti, somma (percentuale),
  arr: 'voce'|'dentro'|'box'|null, arrPrec, leave, tfrFondo, tfrAFondo, prog, conguaglio, noIrpef, inpsFlat
} */
export function compute(input) {
  const inp = { kind: 'mensile', arr: 'voce', arrPrec: 0, prev: [], add: [], altre: [], crediti: [], leave: [], inps: [], ...input };
  const giorni = inp.giorni ?? (inp.kind === 'mensile' ? daysIn(inp.year, inp.month) : 0);
  const rows = inp.voci.map((v) => ({
    side: 'comp', sec: 'voce', inps: true, irpef: true, tfr: true, group: 'base', ...v,
    ...(v.neutra ? { side: 'info', amount: undefined } : { amount: v.amount ?? r2(v.qty * v.base * (v.perc ? v.perc / 100 : 1)) }),
  }));
  const paid = rows.filter((v) => v.amount !== undefined);
  // Le voci in trattenuta (assenze a storno, recuperi) riducono le basi.
  const sg = (v) => (v.side === 'tratt' ? -v.amount : v.amount);
  const impInpsGrezzo = sum(paid.filter((v) => v.inps && !v.fuoriBase), sg);
  const impInps = inp.inpsNoRound ? impInpsGrezzo : Math.round(impInpsGrezzo);
  const contrib = inp.inps.map((c) => ({ sec: 'inps', side: 'tratt', group: 'contributi', base: c.base ?? (c.baseShare ? r2(impInps * c.baseShare) : impInps), ...c,
    amount: c.amount ?? r2(((c.base ?? (c.baseShare ? r2(impInps * c.baseShare) : impInps)) * c.rate) / 100) }));
  const soglia = { 2025: 4621, 2026: 4685 }[inp.year];
  if (inp.agg1 && impInps > soglia) contrib.push({ sec: 'inps', side: 'tratt', group: 'contributi', k: 'agg1', desc: inp.agg1, base: impInps - soglia, rate: 1, amount: r2((impInps - soglia) * 0.01) });
  const totInps = sum(contrib, (c) => c.amount);
  const rateInps = sum(inp.inps, (c) => c.rate ?? 0);
  const utile = sum(paid.filter((v) => v.tfr), sg);
  const prev = inp.prev.map((c) => ({ sec: 'prev', side: 'tratt', group: 'previdenza', base: c.base ?? utile, ...c, amount: r2(((c.base ?? utile) * c.rate) / 100) }));
  const totPrev = sum(prev, (c) => c.amount);
  // Imposte sostitutive 2026: base = importo al netto dei contributi a carico del lavoratore.
  const sost = [];
  for (const al of [1, 5, 15]) {
    const lordo = sum(paid.filter((v) => v.sost === al), (v) => v.amount);
    if (!lordo) continue;
    const base = r2(lordo - r2((lordo * rateInps) / 100));
    sost.push({ sec: 'sost', side: 'tratt', group: 'imposte', k: `sost${al}`, base, rate: al, amount: r2((base * al) / 100),
      desc: { 1: 'Imposta sostitutiva premi 1%', 5: 'Imp. sost. 5% rinnovi L.199/25', 15: 'Imp. sost. 15% nott./fest. L.199/25' }[al] });
  }
  const baseSost = sum(sost, (s) => s.base);
  const fiscale = r2(sum(paid.filter((v) => v.irpef), sg) - totInps - totPrev - baseSost);
  const imposte = [];
  let lorda, detr = [], totDetr, netta, cong, annuo;
  if (!inp.noIrpef) {
    lorda = irpefLorda(inp.year, fiscale, 1 / 12);
    if (giorni) {
      const d1 = detrLavoro(inp.R, giorni), d2 = ulterioreDetr(inp.R, giorni);
      if (d1) detr.push({ k: 'detr', desc: 'Detrazioni lav. dipendente', amount: d1 });
      if (d2) detr.push({ k: 'detr2', desc: 'Ulteriore detr. L.207/24', amount: d2 });
    }
    totDetr = sum(detr, (d) => d.amount);
    netta = r2(Math.max(0, lorda - totDetr));
    if (netta) imposte.push({ sec: 'irpef', side: 'tratt', group: 'imposte', k: 'irpef', desc: 'Ritenute IRPEF', amount: netta });
    if (inp.conguaglio) {
      const p = inp.prog, imp = r2(p.fiscale + fiscale), l = irpefLorda(inp.year, imp), d = r2(detrLavoro(imp, 365) + ulterioreDetr(imp, 365));
      const dovuta = r2(Math.max(0, l - d)), pagata = r2(p.irpef + netta);
      cong = r2(dovuta - pagata);
      annuo = { imponibile: imp, lorda: l, detrazioni: d, ulteriore: ulterioreDetr(imp, 365), netta: dovuta, pagata, cong };
      if (cong) imposte.push({ sec: 'cong', side: cong > 0 ? 'tratt' : 'comp', group: cong > 0 ? 'imposte' : 'crediti', k: 'cong',
        desc: cong > 0 ? 'Conguaglio IRPEF a debito' : 'Conguaglio IRPEF a credito', amount: Math.abs(cong) });
    }
  }
  const add = inp.add.map((a) => ({ sec: 'add', side: 'tratt', group: 'imposte', ...a }));
  const altre = inp.altre.map((a) => ({ sec: 'altre', side: 'tratt', group: 'trattenute', ...a }));
  const cred = inp.crediti.map((a) => ({ sec: 'cred', side: 'comp', group: 'crediti', ...a }));
  if (inp.ti) cred.push({ sec: 'cred', side: 'comp', group: 'crediti', k: 'ti', desc: 'Trattamento integr. L.21/2020', qty: giorni, unit: 'gg', amount: r2((1200 * giorni) / 365) });
  if (inp.somma) cred.push({ sec: 'cred', side: 'comp', group: 'crediti', k: 'somma', desc: 'Somma art.1 c.4 L.207/24', base: fiscale, rate: inp.somma, amount: r2((fiscale * inp.somma) / 100) });
  const arrRow = inp.arr === 'voce' && inp.arrPrec ? [{ sec: 'arr', side: 'tratt', group: 'arr', k: 'arrprec', desc: 'Arrotondamento mese prec.', amount: inp.arrPrec }] : [];
  const all = [...rows, ...contrib, ...prev, ...imposte, ...sost, ...add, ...cred, ...altre, ...arrRow];
  const tot = (s) => sum(all.filter((x) => x.side === s && x.amount !== undefined), (x) => x.amount);
  let comp = tot('comp'), tratt = tot('tratt');
  let netto = r2(comp - tratt), arrAtt = 0;
  const pr = inp.arr === 'voce' ? 0 : inp.arrPrec;
  if (inp.arr) { const x = r2(comp - tratt - pr); netto = Math.ceil(x - 1e-9); arrAtt = r2(netto - x); }
  if (inp.arr === 'dentro') { comp = r2(comp + arrAtt); tratt = r2(tratt + pr); }
  const contrTfr = r2(impInps * 0.005), quota = r2(r2(utile / 13.5) - contrTfr);
  const p = inp.prog ?? { inps: 0, fiscale: 0, irpef: 0, tfr: 0 };
  const res = {
    ...inp, giorni, rows: all, voci: rows, contrib, prevRows: prev, sost, addRows: add, altreRows: altre, credRows: cred, detr,
    impInpsGrezzo, impInps, totInps, totPrev, fiscale, lorda, totDetr, netta, cong, annuo, comp, tratt, netto, arrAtt,
    utile, contrTfr, quota, rateInps,
    progr: { inps: r2(p.inps + impInps), fiscale: r2(p.fiscale + fiscale), irpef: r2(p.irpef + (netta ?? 0) + (cong ?? 0)), tfr: r2(p.tfr + quota) },
    leave: inp.leave.map((l) => ({ prev: 0, accrued: 0, used: 0, unit: 'ore', ...l, balance: r5((l.prev ?? 0) + (l.accrued ?? 0) - (l.used ?? 0)) })),
  };
  selfCheck(res);
  return res;
}

function selfCheck(s) {
  const ok = (a, b, m) => { if (Math.abs(a - b) > 0.0051) throw new Error(`${s.id ?? ''} ${m}: ${a} != ${b}`); };
  const S = (side) => sum(s.rows.filter((r) => r.side === side && r.amount !== undefined), (r) => r.amount);
  const din = s.arr === 'dentro';
  ok(S('comp') + (din ? s.arrAtt : 0), s.comp, 'somma competenze');
  ok(S('tratt') + (din ? s.arrPrec : 0), s.tratt, 'somma trattenute');
  ok(din ? s.comp - s.tratt : s.comp - s.tratt + s.arrAtt - (s.arr === 'box' ? s.arrPrec : 0), s.netto, 'netto');
  if (!s.noIrpef) ok(Math.max(0, s.lorda - s.totDetr), s.netta, 'irpef netta');
  if (s.arr) ok(s.netto, Math.round(s.netto), 'netto intero');
  if (s.arrAtt < 0 || s.arrAtt >= 1) throw new Error('arrotondamento');
}

// Addizionali: saldo regionale e comunale in 11 rate (gen-nov), acconto comunale in 9 (mar-nov).
export function addizionali({ redditoPrec, reg, com, month, nomi = {} }) {
  const out = [], q = (tot, n, i, k, desc) => { const a = r2(tot / n); out.push({ k, desc, amount: a, residuo: r2(Math.max(0, a * (n - i))) }); };
  if (month <= 11) {
    q((redditoPrec * reg) / 100, 11, month, 'addreg', nomi.reg ?? 'Addizionale regionale a.p.');
    q((redditoPrec * com * 0.7) / 100, 11, month, 'addcom', nomi.com ?? 'Addizionale comunale a.p.');
    if (month >= 3) q((redditoPrec * com * 0.3) / 100, 9, month - 2, 'addacc', nomi.acc ?? 'Acconto addiz. comunale');
  }
  return out;
}

// Progressivi coerenti: ricalcola i mesi precedenti con la sola retribuzione ordinaria.
export function withYear(input) {
  let prog = { inps: 0, fiscale: 0, irpef: 0, tfr: 0 };
  const base = input.voci.filter((v) => v.group === undefined && !v.sost && !v.neutra);
  for (let m = 1; m < input.month; m++) prog = compute({ ...input, giorni: undefined, kind: 'mensile', month: m, conguaglio: false, prog, voci: input.vociAnno ?? base, arrPrec: 0 }).progr;
  if (input.prog13) prog = compute({ ...input, kind: 'tredicesima', giorni: 0, conguaglio: false, prog, voci: input.vociAnno ?? base, arrPrec: 0 }).progr;
  return compute({ ...input, prog });
}
