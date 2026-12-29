// Confronto fra il risultato di analyze() e i valori attesi. Usato da test/fixtures.test.mjs e da score.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), FX = ROOT + 'test/fixtures/';
const TOL = 0.0101;

export const loadExpected = () => readdirSync(FX + 'expected').filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(FX + 'expected/' + f, 'utf8')));

let pdfjs;
export async function openPages(source) {
  if (source.endsWith('.json')) {
    return JSON.parse(readFileSync(FX + source, 'utf8')).pages.map((p) => ({ ...p, tokens: p.tokens.map(([text, x, y, w, h, base, fs]) => ({ text, x, y, w, h, base, fs, ang: 0 })) }));
  }
  const { pageTokens } = await import('../../src/io/tokens.js');
  if (!pdfjs) {
    pdfjs = await import('../../vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(ROOT + 'vendor/pdfjs/pdf.worker.min.mjs').href;
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(FX + source)), standardFontDataUrl: ROOT + 'vendor/pdfjs/standard_fonts/', isEvalSupported: false, verbosity: 0 });
  const doc = await task.promise, pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push(await pageTokens(await doc.getPage(n), n));
  await task.destroy();
  return pages;
}

const fmt = (v) => (v === undefined || v === null ? 'non trovato' : Array.isArray(v) ? v.map(fmt).join(' oppure ') : typeof v === 'number' ? v.toFixed(2).replace('.', ',') : String(v));
const val = (x) => (x && typeof x === 'object' && 'v' in x ? x.v : x);
const near = (exp, got) => (Array.isArray(exp) ? exp.some((e) => near(e, got)) : typeof got === 'number' && Math.abs(exp - got) <= TOL);
const key = (s) => String(s ?? '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);

// -> [{ field, ok, exp, got }]: exp e got sono testo leggibile.
export function compareDoc(exp, got) {
  const out = [], put = (field, ok, e, g) => out.push({ field, ok: !!ok, exp: fmt(e), got: fmt(g) });
  if (!got) return [{ field: 'cedolino', ok: false, exp: `${exp.period.month}/${exp.period.year} ${exp.period.kind}`, got: 'non trovato' }];
  for (const k of ['month', 'year', 'kind']) put(`period.${k}`, got.period?.[k] === exp.period[k], String(exp.period[k]), got.period?.[k] == null ? null : String(got.period[k]));
  put('person.nome', key(val(got.person?.nome)) === key(exp.person.nome), exp.person.nome, val(got.person?.nome));
  put('person.cf', key(val(got.person?.cf)) === exp.person.cf, exp.person.cf, val(got.person?.cf));
  put('company.nome', key(val(got.company?.nome)) === key(exp.company.nome), exp.company.nome, val(got.company?.nome));
  if (val(got.person?.matricola) != null) put('person.matricola', +val(got.person.matricola) === exp.person.matricola, String(exp.person.matricola), val(got.person.matricola));
  for (const [f, e] of Object.entries(exp.fields)) put(f, near(e, val(get(got, f))), e, val(get(got, f)));
  for (const f of exp.absent) { const g = f === 'leave' ? (got.leave?.length || null) : val(get(got, f)); put(`${f} assente`, g == null, null, g); }
  // Ratei: una cella vuota e' attesa come 0 e puo' mancare.
  for (const l of exp.leave) {
    const g = got.leave?.find((x) => x.kind === l.kind);
    const show = (x) => (x ? `${x.unit} ap ${fmt(val(x.prev))} mat ${fmt(val(x.accrued))} god ${fmt(val(x.used))} saldo ${fmt(val(x.balance))}` : null);
    const same = (e, v) => (v == null ? e === 0 : near(e, v));
    put(`leave.${l.kind}`, g && (g.unit == null || g.unit === l.unit) && same(l.prev, val(g.prev)) && same(l.accrued, val(g.accrued)) && same(l.used, val(g.used)) && near(l.balance, val(g.balance)), show(l), show(g));
  }
  const b = got.buckets ?? {};
  for (const side of ['comp', 'tratt']) for (const g of new Set([...Object.keys(exp.buckets[side]), ...Object.keys(b[side] ?? {})])) { const e = exp.buckets[side][g] ?? 0, v = b[side]?.[g] ?? 0; if (e || v) put(`buckets.${side}.${g}`, near(e, v), e, v); }
  for (const k of ['irpef', 'addizionali', 'sostitutiva', 'inps', 'straordinariOre', 'straordinariEuro', 'trasferteEsenti', 'trasferteImponibili', 'unexplainedComp', 'unexplainedTratt']) put(`buckets.${k}`, near(exp.buckets[k] ?? 0, b[k] ?? 0), exp.buckets[k] ?? 0, b[k] ?? 0);
  // Voci: corrispondenza per importo e colonna. Le righe sintetiche (dai riquadri) non contano.
  const rest = (got.items ?? []).filter((i) => i.side !== 'info' && !i.synthetic && i.amount && i.cat !== 'tecnico.arrotondamento').map((i) => ({ ...i }));
  const arr = (got.items ?? []).filter((i) => !i.synthetic && i.cat === 'tecnico.arrotondamento'), missing = [];
  for (const e of exp.items) {
    const pool = rest.findIndex((i) => i.side === e.side && near(e.amount, i.amount)), a = arr.findIndex((i) => near(e.amount, i.amount));
    if (pool >= 0) rest.splice(pool, 1); else if (a >= 0) arr.splice(a, 1); else missing.push(e);
  }
  const show = (l) => l.map((i) => `${i.side} ${fmt(i.amount)} «${i.desc}»`).join('; ') || 'nessuna';
  put('items mancanti', !missing.length, 'nessuna', show(missing));
  put('items in eccesso', !rest.length, 'nessuna', show(rest));
  return out;
}

const KIND = { cu: /cu|certificazione/i, pensione: /pension/i, presenze: /presenz|cartellin|timesheet/i, f24: /f24/i };
export function compareFile(exp, res) {
  if (exp.rejected) return [{ label: '', checks: [
    { field: 'nessun cedolino', ok: (res.docs ?? []).length === 0, exp: '0', got: String(res.docs?.length ?? 0) },
    { field: 'rejected.kind', ok: KIND[exp.rejected.kind].test(res.rejected?.kind ?? ''), exp: exp.rejected.kind, got: fmt(res.rejected?.kind) },
    { field: 'rejected.message', ok: !!res.rejected?.message, exp: 'un messaggio', got: fmt(res.rejected?.message) }] }];
  const docs = res.docs ?? [], used = new Set();
  const out = exp.docs.map((e, i) => {
    let j = docs.findIndex((d, x) => !used.has(x) && d.period?.month === e.period.month && d.period?.year === e.period.year && d.period?.kind === e.period.kind);
    if (j < 0 && docs.length === exp.docs.length && !used.has(i)) j = i;
    if (j >= 0) used.add(j);
    return { label: `${String(e.period.month).padStart(2, '0')}/${e.period.year}${e.period.kind === 'mensile' ? '' : ' ' + e.period.kind}`, checks: compareDoc(e, docs[j]) };
  });
  out[0].checks.unshift({ field: 'numero cedolini', ok: docs.length === exp.docs.length, exp: String(exp.docs.length), got: String(docs.length) });
  return out;
}
export async function runFixture(exp) {
  const { analyze } = await import('../../src/core/analyze.js');
  return compareFile(exp, analyze(await openPages(exp.source)));
}
