// Numeri all'italiana: 1.234,56 · 1.234,56- · -12,00 · (12,00) · ****1.675,00 · 67,66808
export const round2 = v => { const r = Math.round((Math.abs(v) + 1e-9) * 100) / 100; return v < 0 ? -r || 0 : r; };
export const cents = v => Math.round(v * 100);
export const near = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;

const BODY = '(?:\\d{1,3}(?:\\.\\d{3})+|\\d+)';
const DEC = new RegExp(`^[€*%]*\\(?([-+]?)[€*%]*(${BODY}|),(\\d{1,6})([-+]?)\\)?[€%]?([-+]?)(ORE|GG|G|H|GIORNI)?\\.?$`, 'i');

/** Numero con parte decimale. null se il testo non è un numero di questo tipo. */
export function parseDec(text) {
  let t = String(text).replace(/[−–]/g, '-').replace(/\s/g, '');
  if (/\d['’]\d{3}/.test(t)) t = t.replace(/(\d)['’](?=\d{3}(?:\D|$))/g, '$1.'); // 2'500,00
  const m = DEC.exec(t);
  if (!m) return null;
  const [, s1, int, dec, s2, s3, unit] = m;
  const abs = Number(`${int.replace(/\./g, '') || 0}.${dec}`);
  const neg = s1 === '-' || s2 === '-' || s3 === '-';
  return { v: neg ? -abs || 0 : abs, dec: dec.length, paren: /^[€*]*\(.*\)/.test(t), pct: t.includes('%'), unit: unit?.toUpperCase() ?? null };
}

/** Intero isolato, senza decimali (ore, giorni). */
export function parseInt_(text) {
  const m = /^(\d{1,3})(ORE|GG|G|H|GIORNI)?\.?$/i.exec(String(text).trim());
  return m ? { v: Number(m[1]), dec: 0, paren: false, pct: false, unit: m[2]?.toUpperCase() ?? null } : null;
}
export const isDec = text => parseDec(text) !== null;
