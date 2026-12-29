// Numeri derivati per il report. Puro: ogni risultato calcolato porta la sua formula.
import { eur, eur0, isNum, round2, qty, pct, periodLabel, num2 } from './format.js';

export const val = x => (isNum(x?.v) ? x.v : null);
export const GROUP_LABEL = {
  base: 'Paga ordinaria', straordinari: 'Straordinari', trasferte: 'Trasferte e rimborsi', mensilita: 'Mensilità aggiuntive', assenze: 'Ferie, permessi e assenze',
  premi: 'Premi', indennita: 'Indennità', benefit: 'Benefit', crediti: 'Bonus fiscali e rimborsi', altro: 'Altre competenze',
  contributi: 'Contributi INPS', imposte: 'Imposte', previdenza: 'Fondo pensione', trattenute: 'Altre trattenute', info: 'Stampate ma fuori dai totali',
};
export const COMP_ORDER = ['base', 'straordinari', 'premi', 'mensilita', 'assenze', 'indennita', 'benefit', 'crediti', 'altro', 'trasferte'];
export const TRATT_ORDER = ['contributi', 'previdenza', 'imposte', 'trattenute'];
const COMP_COLOR = { base: 'c-base', straordinari: 'c-straordinari', premi: 'c-premi', trasferte: 'c-trasferte' };

/** Dove va il totale delle competenze. Le trattenute negative (rimborsi) restano fuori dal grafico e sono elencate. */
export function split(p) {
  const gross = val(p.totals.competenze), net = val(p.totals.netto);
  if (!isNum(gross) || !isNum(net) || gross <= 0) return null;
  const t = p.buckets?.tratt ?? {}, back = [], segs = [{ key: 'netto', label: 'Netto a te', value: net, color: 'c-netto' }];
  for (const [g, label, color] of [['contributi', 'Contributi INPS', 'c-contributi'], ['previdenza', 'Fondo pensione', 'c-previdenza'], ['imposte', 'Imposte', 'c-imposte']]) {
    const v = t[g];
    if (!isNum(v) || v === 0) continue;
    if (v < 0) back.push({ key: g, label, value: v }); else segs.push({ key: g, label, value: v, color });
  }
  const known = segs.slice(1).reduce((a, x) => a + x.value, 0) + back.reduce((a, x) => a + x.value, 0);
  // Quel che resta sono le altre trattenute, l'arrotondamento e, se i conti non tornano, una parte non spiegata: mai chiamarla in altro modo.
  const rest = round2(gross - net - known), un = round2(p.buckets?.unexplainedTratt ?? 0), arr = isNum(p.totals.arrotondamento) ? p.totals.arrotondamento : 0;
  const gap = round2(rest - (t.trattenute ?? 0) + arr), odd = Math.abs(gap) >= 1 ? gap : Math.abs(un) >= 1 && Math.abs(gap - un) < 1 ? un : 0, other = round2(rest - odd);
  const its = (p.items ?? []).filter(i => i.side === 'tratt' && i.group === 'trattenute' && i.amount >= 1);
  if (other > 0.02) segs.push({ key: 'altro', label: other < 1 ? 'Arrotondamenti' : its.length === 1 ? its[0].desc : 'Altre trattenute', value: other, color: 'c-altro' });
  if (odd > 0) segs.push({ key: 'ignoto', label: 'Non spiegato', value: odd, color: 'c-altro' });
  const whole = round2(segs.reduce((a, x) => a + x.value, 0));
  return { gross, net, segs: segs.filter(x => x.value > 0), back, whole, rounding: other < -0.02 ? -other : 0, over: odd < 0 ? -odd : 0 };
}

export function composition(p) {
  const c = p.buckets?.comp ?? {}, out = [];
  for (const g of COMP_ORDER) if (isNum(c[g]) && c[g] !== 0) out.push({ key: g, label: GROUP_LABEL[g], value: c[g], color: COMP_COLOR[g] ?? 'c-altro' });
  const un = p.buckets?.unexplainedComp;
  if (isNum(un) && un > 0.02) out.push({ key: 'ignoto', label: 'Non riconosciuto', value: un, color: 'c-altro' });
  return out;
}
export const itemsOf = (p, group, side) => (p.items ?? []).filter(i => i.group === group && (!side || i.side === side));

/** Una o due frasi in parole semplici, sempre costruite dagli stessi dati. */
export function sentence(p) {
  const s = split(p), out = [];
  if (!s) return ['Non ho trovato tutti i totali: correggi i campi mancanti per completare il report.'];
  const get = k => s.segs.find(x => x.key === k)?.value;
  const parts = [];
  if (get('contributi')) parts.push([eur0(get('contributi')), ' sono contributi']);
  if (get('imposte')) parts.push([eur0(get('imposte')), ' imposte']);
  if (get('previdenza')) parts.push([eur0(get('previdenza')), ' fondo pensione']);
  if (get('altro') >= 1) parts.push([eur0(get('altro')), ' altre trattenute']);
  if (get('ignoto')) parts.push([eur0(get('ignoto')), ' non spiegati']);
  out.push('Su ', { n: eur0(s.gross) }, ' di competenze te ne arrivano ', { n: eur0(s.net) }, '.');
  if (parts.length) {
    out.push(' Del resto, ');
    parts.forEach(([n, t], i) => out.push(i === 0 ? '' : i === parts.length - 1 ? ' e ' : ', ', { n }, t));
    out.push('.');
  }
  const b = p.buckets ?? {};
  const extra = [];
  if (b.straordinariEuro > 0) extra.push(['gli straordinari valgono ', { n: eur0(b.straordinariEuro) }]);
  const tr = b.comp?.trasferte;
  if (tr > 0) extra.push(['le trasferte ', { n: eur0(tr) }]);
  if (b.comp?.premi > 0) extra.push(['i premi ', { n: eur0(b.comp.premi) }]);
  if (extra.length) {
    out.push(' Nel lordo ');
    extra.forEach((e, i) => out.push(i === 0 ? '' : i === extra.length - 1 ? ' e ' : ', ', ...e));
    out.push('.');
  }
  return out;
}

export function overtime(p) {
  const items = itemsOf(p, 'straordinari', 'comp'), euro = p.buckets?.straordinariEuro ?? p.buckets?.comp?.straordinari;
  if (!items.length && !(euro > 0)) return null;
  const ore = isNum(p.buckets?.straordinariOre) ? p.buckets.straordinariOre : null;
  const conOre = p.buckets?.straordinariOreEuro ?? euro;
  return { items, euro, ore, parziali: !!p.buckets?.straordinariOreParziali, rate: ore > 0 && conOre > 0 ? round2(conOre / ore) : null };
}
const KM = /\bkm\b|chilom/i;
export function travel(p) {
  const items = itemsOf(p, 'trasferte', 'comp');
  if (!items.length) return null;
  const isKm = i => KM.test(i.desc) || /rimborso_km/.test(i.cat);
  const days = items.filter(i => i.unit === 'giorni' && isNum(i.qty));
  // Parte esente e parte tassata della stessa trasferta riportano gli stessi giorni: si conta il massimo, non la somma.
  // Italia ed estero sono invece giorni diversi e si sommano.
  const top = re => Math.max(0, ...days.filter(i => re.test(i.desc)).map(i => i.qty)), it = top(/ital/i), es = top(/ester/i);
  const giorni = days.length ? Math.max(it + es, ...days.map(i => i.qty)) : null;
  const km = items.filter(i => isKm(i) && isNum(i.qty)).reduce((a, i) => a + i.qty, 0) || null;
  return { items, giorni, piuRighe: days.length > 1, km, esenti: p.buckets?.trasferteEsenti || 0, imponibili: p.buckets?.trasferteImponibili || 0, totale: p.buckets?.comp?.trasferte ?? 0 };
}

const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function timeValue(p) {
  // Un acconto già incassato fa parte del guadagno del mese, anche se è tolto dal netto.
  const acconto = round2((p.items ?? []).filter(i => i.side === 'tratt' && i.cat === 'trattenute.acconto').reduce((a, i) => a + i.amount, 0));
  const printed = val(p.totals.netto), net = isNum(printed) ? round2(printed + acconto) : null, gross = val(p.totals.competenze), b = p.buckets ?? {};
  if (!isNum(net) || !isNum(gross) || gross <= 0) return null;
  const ex = b.trasferteEsenti || 0, out = { };
  const lines = (p.items ?? []).filter(i => i.side === 'comp' && i.unit === 'ore' && isNum(i.qty));
  const ord = lines.filter(i => i.group === 'base').reduce((a, i) => a + i.qty, 0);
  const abs = lines.filter(i => i.group === 'assenze').reduce((a, i) => a + i.qty, 0);
  const str = isNum(b.straordinariOre) ? b.straordinariOre : 0;
  const ore = round2(ord + abs + str);
  if (ord >= 20 && ore <= 320) {
    out.ore = ore;
    out.perHour = round2((net - ex) / ore);
    out.grossHour = round2((gross - ex) / ore);
    out.formula = `(${num2(printed)}${acconto ? ` + ${num2(acconto)} di acconto già ricevuto` : ''}${ex ? ` − ${num2(ex)} di rimborsi esenti` : ''}) ÷ ${qty(ore)} ore pagate = ${eur(out.perHour)}`;
  }
  if (!out.ore) {
    const gg = (p.items ?? []).filter(i => i.side === 'comp' && ['base', 'assenze'].includes(i.group) && i.unit === 'giorni' && isNum(i.qty)).reduce((a, i) => a + i.qty, 0);
    if (gg >= 5 && gg <= 31) Object.assign(out, { giorni: gg, perDay: round2((net - ex) / gg), grossDay: round2((gross - ex) / gg), formula: `(${num2(printed)}${acconto ? ` + ${num2(acconto)} di acconto già ricevuto` : ''}${ex ? ` − ${num2(ex)} di rimborsi esenti` : ''}) ÷ ${qty(gg)} giorni pagati = ${eur(round2((net - ex) / gg))}` });
  }
  const { month, year, kind } = p.period ?? {};
  const inps = Math.max(0, b.tratt?.contributi ?? 0), tax = Math.max(0, b.tratt?.imposte ?? 0);
  if (month && year && kind === 'mensile' && inps + tax > 0 && gross - ex > 0) {
    const n = daysIn(year, month), base = gross - ex;
    out.month = { days: n, first: (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7, inps: inps / base * n, tax: tax / base * n, share: (inps + tax) / base };
    out.month.free = Math.min(n, Math.floor(out.month.inps + out.month.tax) + 1);
    out.month.formula = `(${num2(inps)} contributi + ${num2(tax)} imposte) ÷ ${num2(base)} di competenze${ex ? ' senza rimborsi esenti' : ''} = ${pct(out.month.share)} × ${n} giorni = ${qty(Math.round((out.month.inps + out.month.tax) * 10) / 10)} giorni`;
  }
  return out.ore || out.giorni || out.month ? out : null;
}

const FALLBACK = { 2023: [[15000, .23], [28000, .25], [50000, .35], [Infinity, .43]], 2024: [[28000, .23], [50000, .35], [Infinity, .43]], 2025: [[28000, .23], [50000, .35], [Infinity, .43]], 2026: [[28000, .23], [50000, .33], [Infinity, .43]] };
export function brackets(year, params) {
  const raw = params?.scaglioni ?? params?.brackets ?? params?.irpef;
  if (Array.isArray(raw) && raw.length) {
    const list = raw.map(r => Array.isArray(r) ? [Number(r[0] ?? Infinity), Number(r[1])] : [Number(r.fino ?? r.a ?? r.upTo ?? r.limite ?? r.to ?? Infinity), Number(r.aliquota ?? r.rate)]).map(([a, b]) => [a || Infinity, b > 1 ? b / 100 : b]);
    if (list.every(([a, b]) => a > 0 && b > 0 && b < 1)) return list;
  }
  return FALLBACK[Math.min(2026, Math.max(2023, year ?? 2026))];
}

/** Una riga per mese, in ordine. */
export const yearRows = ps => ps.map(p => ({
  p, label: periodLabel(p), gross: val(p.totals.competenze), net: val(p.totals.netto),
  contributi: p.buckets?.tratt?.contributi ?? null, previdenza: p.buckets?.tratt?.previdenza ?? null, imposte: p.buckets?.tratt?.imposte ?? null, trattenute: p.buckets?.tratt?.trattenute ?? null,
  ore: p.buckets?.straordinariOre ?? null, straordinari: p.buckets?.straordinariEuro ?? null, trasferte: p.buckets?.comp?.trasferte ?? null, premi: p.buckets?.comp?.premi ?? null, tfr: val(p.tfr?.quota), fondo: val(p.tfr?.fondo),
}));

export const simBase = p => {
  const mult = 13, inps = val(p.bases?.inps);
  const elements = (p.payElements ?? []).reduce((a, e) => a + (isNum(e.v) ? e.v : 0), 0);
  // Elementi della paga orari (sotto 100 euro) non danno una retribuzione mensile.
  const monthly = elements > 400 ? elements : p.buckets?.comp?.base > 0 ? p.buckets.comp.base : inps;
  // Solo le voci in percentuale fissa: il contributo aggiuntivo dell'1% lo calcola il simulatore, quelli orari o una tantum no.
  const contr = (p.items ?? []).filter(i => i.side === 'tratt' && /^contributi\.(ivs|cigs|fis|pubblico)$/.test(i.cat)).reduce((a, i) => a + i.amount, 0);
  const rate = isNum(inps) && inps > 0 && contr > 0 ? contr / inps : null, ok = rate > 0.04 && rate < 0.13;
  return { months: mult, monthly: isNum(monthly) ? round2(monthly) : null, inpsRate: ok ? rate : 0.0919, rateLetta: ok, domestico: (p.items ?? []).some(i => i.cat === 'contributi.domestico'), from: elements > 400 ? 'elementi della paga' : p.buckets?.comp?.base > 0 ? 'paga ordinaria del mese' : 'imponibile INPS' };
};
