// Esportazione locale in CSV e JSON. Nessuna data di creazione: stesso input, stesso file.

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const SEP = ';';

/** Numero con virgola decimale e senza separatore delle migliaia, leggibile da Excel e LibreOffice in italiano. */
const numero = (n, decimali = 2) => (isNum(n) ? (Object.is(n, -0) ? 0 : n).toFixed(decimali).replace('.', ',') : '');
const quantita = (n) => (isNum(n) ? String(Math.round(n * 1e5) / 1e5).replace('.', ',') : '');

/**
 * Cella di testo sicura: un foglio di calcolo esegue come formula ciò che inizia con = + - @ (anche a tutta larghezza),
 * tabulazione o a capo, pure dopo spazi. Un apostrofo iniziale la rende testo.
 */
export function cellaTesto(v) {
  if (v === null || v === undefined) return '';
  // eslint-disable-next-line no-control-regex
  let t = String(v).replace(/\u0000/g, '');
  if (/^[\s\u200b\ufeff]*[=+\-@\u2212\uff1d\uff0b\uff0d\uff20]/.test(t) || /^[\t\r\n]/.test(t)) t = `'${t}`;
  return /[;"\r\n\t,]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

const LATO = { comp: 'Competenza', tratt: 'Trattenuta', info: 'Informativa' };
const COME = { letto: 'letto', calcolato: 'calcolato', manuale: 'corretto a mano' };
export const CSV_COLUMNS = ['Periodo', 'Anno', 'Mese', 'Tipo', 'Sezione', 'Codice', 'Descrizione', 'Categoria', 'Quantità', 'Unità', 'Base', 'Importo', 'Origine', 'Pagina'];

const RIEPILOGO = [
  ['totals', 'competenze', 'Totale competenze'], ['totals', 'trattenute', 'Totale trattenute'], ['totals', 'arrPrec', 'Arrotondamento precedente'], ['totals', 'arrAtt', 'Arrotondamento attuale'], ['totals', 'netto', 'Netto'],
  ['bases', 'inps', 'Imponibile INPS'], ['bases', 'fiscale', 'Imponibile fiscale'], ['bases', 'irpefLorda', 'IRPEF lorda'], ['bases', 'detrazioni', 'Detrazioni'], ['bases', 'irpefNetta', 'IRPEF netta'],
  ['tfr', 'quota', 'Quota TFR'], ['tfr', 'utile', 'Retribuzione utile TFR'], ['tfr', 'quotaAnno', 'Quota TFR dell\'anno'], ['tfr', 'rivalutazione', 'Rivalutazione TFR'], ['tfr', 'fondo', 'Fondo TFR'], ['tfr', 'aFondo', 'TFR a fondo pensione'],
];
const SEZIONE = { totals: 'Totali', bases: 'Imponibili e imposte', tfr: 'TFR' };
const FERIE = [['prev', 'residuo precedente'], ['accrued', 'maturato'], ['used', 'goduto'], ['balance', 'saldo']];

/**
 * CSV con una riga per voce, poi totali, imponibili, TFR e ferie. BOM UTF-8, separatore «;», virgola decimale, righe CRLF.
 * I dati mancanti restano celle vuote o righe assenti, mai zero. Nome e codice fiscale non vengono esportati.
 */
export function toCSV(payslips) {
  const righe = [CSV_COLUMNS.map(cellaTesto).join(SEP)];
  for (const p of payslips ?? []) {
    if (!p) continue;
    const t = p.period ?? {};
    const testa = [cellaTesto(t.label), isNum(t.year) ? String(t.year) : '', isNum(t.month) ? String(t.month) : '', cellaTesto(t.kind)];
    const riga = ({ sezione, codice, desc, cat, qty, unit, base, amount, come, pagina }) => righe.push([
      ...testa, cellaTesto(sezione), cellaTesto(codice), cellaTesto(desc), cellaTesto(cat), quantita(qty), cellaTesto(unit), quantita(base), numero(amount), cellaTesto(come), isNum(pagina) ? String(pagina) : '',
    ].join(SEP));
    for (const i of p.items ?? []) riga({ sezione: LATO[i.side] ?? i.side, codice: i.code, desc: i.desc, cat: i.cat, qty: i.qty, unit: i.unit, base: i.base, amount: i.amount, come: i.synthetic ? 'letto da un riquadro' : 'letto', pagina: i.ref?.page });
    for (const [gruppo, campo, nome] of RIEPILOGO) {
      const v = p[gruppo]?.[campo];
      if (isNum(v?.v)) riga({ sezione: SEZIONE[gruppo], desc: nome, amount: v.v, come: COME[v.how] ?? v.how, pagina: v.ref?.page });
    }
    for (const l of p.leave ?? []) for (const [campo, nome] of FERIE) {
      const v = l?.[campo];
      if (isNum(v?.v)) riga({ sezione: 'Ferie e permessi', desc: `${l.label ?? l.kind}, ${nome}`, qty: v.v, unit: l.unit, come: COME[v.how] ?? v.how, pagina: v.ref?.page });
    }
  }
  return `\ufeff${righe.join('\r\n')}\r\n`;
}

/**
 * JSON con il modello completo. Per prudenza toglie i dati della persona e il codice fiscale dell'azienda;
 * con { personali: true } li include.
 */
export function toJSON(payslips, { personali = false } = {}) {
  const cedolini = (payslips ?? []).filter(Boolean).map((p) => {
    if (personali) return p;
    const { nome, cf, matricola, ...person } = p.person ?? {};
    const { cf: cfAzienda, ...company } = p.company ?? {};
    return { ...p, person, company };
  });
  return JSON.stringify({ formato: 'in-busta', versione: 1, datiPersonali: personali, cedolini }, null, 2);
}
