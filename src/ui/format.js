// Formati italiani. Nessuna dipendenza dal DOM.
const nf = (min, max) => new Intl.NumberFormat('it-IT', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' });
const two = nf(2, 2), zero = nf(0, 0), upTo2 = nf(0, 2), upTo1 = nf(0, 1);
const minus = s => s.replace(/^-/, '\u2212');
const NB = '\u00a0';

export const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
export const isNum = v => typeof v === 'number' && Number.isFinite(v);
export const round2 = v => { const r = Math.round((Math.abs(v) + 1e-9) * 100) / 100; return v < 0 ? -r || 0 : r; };

export const num2 = v => minus(two.format(v));
export const eur = v => minus(two.format(v)) + NB + '€';
export const eur0 = v => minus(zero.format(Math.round(v))) + NB + '€';
export const signed = v => (v > 0 ? '+' : '') + eur(v);
export const qty = v => minus(upTo2.format(v));
export const dec1 = v => minus(upTo1.format(v));
export const pct = (v, d = 1) => minus(nf(0, d).format(v * 100)) + '%';
export const plural = (n, one, many) => `${qty(n)}${NB}${n === 1 ? one : many}`;
export const unitLabel = (n, unit) => unit === 'ore' ? plural(n, 'ora', 'ore') : unit === 'giorni' ? plural(n, 'giorno', 'giorni') : unit === 'km' ? qty(n) + ' km' : unit === '%' ? qty(n) + '%' : qty(n);

/** "1.234,56" "1234.56" "€ 12" "12,50-" -> numero, null se non è un numero. */
export function parseNum(s) {
  let t = String(s ?? '').replace(/[€\s\u00a0]/g, '').replace(/[\u2212–]/g, '-');
  if (!t) return null;
  let neg = false;
  if (/-$/.test(t) || /^-/.test(t)) { neg = true; t = t.replace(/^-|-$/g, ''); }
  if (/^\+/.test(t)) t = t.slice(1);
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(t) || /^\d*(,\d*)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (!/^\d*\.\d+$/.test(t)) return null;
  if (t === '' || t === '.') return null;
  const v = Number(t);
  return Number.isFinite(v) ? (neg ? -v || 0 : v) : null;
}

const KIND = { tredicesima: 'Tredicesima', quattordicesima: 'Quattordicesima', aggiuntivo: 'Cedolino aggiuntivo' };
// Un cedolino fatto solo di tredicesima (o quattordicesima) si chiama così anche se il gestionale non lo dichiara.
export function kindOf(p) {
  const k = p?.period?.kind;
  if (k && k !== 'aggiuntivo') return k;
  const comp = (p?.items ?? []).filter(i => i.side === 'comp' && i.amount > 0);
  for (const m of ['tredicesima', 'quattordicesima']) if (k && comp.length && comp.every(i => i.cat === `mensilita.${m}`)) return m;
  return k ?? 'mensile';
}
export const periodLabel = p => baseLabel(p, kindOf(p));
const baseLabel = (p, kind) => (/^(tredic|quattordic)/.test(kind) ? `${KIND[kind]} ${p.period?.year ?? ''}`.trim() : kind === 'aggiuntivo' ? `${plainLabel(p)}, aggiuntivo` : plainLabel(p));
const plainLabel = p => p?.period?.label || (p?.period?.month ? `${MESI[p.period.month - 1]} ${p.period.year ?? ''}`.trim() : 'Mese non trovato');
export const periodShort = p => {
  const { month, year } = p?.period ?? {}, kind = kindOf(p);
  if (KIND[kind]) return `${kind === 'aggiuntivo' ? 'Agg.' : kind === 'tredicesima' ? '13ª' : '14ª'} ${year ?? ''}`.trim();
  return month ? `${MESI[month - 1].slice(0, 3)} ${year ?? ''}`.trim() : '?';
};
export const periodKey = p => (p?.period?.year ?? 9999) * 100 + (p?.period?.month ?? 99) + (p?.period?.kind && p.period.kind !== 'mensile' ? 0.5 : 0);
