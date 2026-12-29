// Stato, apertura dei file, navigazione. Niente viene salvato: tutto vive in questa pagina finché è aperta.
import { h, $, clear, announce } from './dom.js';
import { periodKey, periodLabel, isNum } from './format.js';
import { applyOverrides, emptyOverrides, setField, setItem } from './edit.js';
import { openSheet } from './viewer.js';
import { renderReport, SECTIONS } from './report.js';
import { renderYear, renderCompare, renderSim, renderGlossary, renderEdit } from './views.js';

const FRAMED = (() => { try { return window.self !== window.top; } catch { return true; } })();
document.documentElement.classList.toggle('framed', FRAMED);

const api = {};
async function load() {
  const parts = [['analyze', '../core/analyze.js'], ['lexicon', '../core/lexicon.js'], ['tax', '../core/tax.js'], ['insights', '../core/insights.js'], ['glossary', '../core/glossary.js'], ['export', '../core/export.js']];
  const got = await Promise.allSettled(parts.map(([, u]) => import(u)));
  got.forEach((r, i) => { if (r.status === 'fulfilled') Object.assign(api, r.value); else console.warn('modulo assente:', parts[i][0], r.reason?.message); });
  if (got.some(r => r.status === 'rejected')) throw new Error('moduli mancanti');
}
let broken = false;
const ready = load().catch(e => { console.error(e); broken = true; });

// ---- stato
const st = { list: [], cur: null, n: 0 };
const ctx = {
  api, months: 13, tfr: { anni: 20, inflazione: 2 }, insights: [],
  get list() { return st.list; }, get cur() { return st.cur; },
  select(id) { st.cur = st.list.find(e => e.id === id) ?? st.cur; const y = scrollY; route(true); scrollTo(0, Math.min(y, 0)); announce(`Aperto ${periodLabel(st.cur.p)}`); const m = $('.months [aria-current]'); if (m) m.focus({ preventScroll: true }); },
  go(name) { if (location.hash === '#' + name) route(); else location.hash = name; },
  edit(ov) { st.cur.ov = ov; refresh(st.cur); },
  show(o) {
    const e = st.cur, cor = v => ({ ...o, src: e.src, onCorrect: v ? async n => { v(n); await route(true); [...document.querySelectorAll('.num')].find(b => b.offsetParent && b.getAttribute('aria-label')?.startsWith(o.label + ':'))?.focus({ preventScroll: true }); announce('Valore corretto. Il report è aggiornato.'); } : null });
    if (o.item) openSheet({ ...cor(n => ctx.edit(setItem(e.ov, o.item.id, { amount: n }, e.raw.items.find(i => i.id === o.item.id)))), onReset: () => { const items = { ...e.ov.items }; delete items[o.item.id]; ctx.edit({ ...e.ov, items }); route(true); } });
    else if (o.path) { const read = o.path.split('.').reduce((x, k) => x?.[k], e.raw)?.v; openSheet({ ...cor(n => ctx.edit(setField(e.ov, o.path, n, read))), onReset: () => { ctx.edit(setField(e.ov, o.path, null, read)); route(true); } }); }
    else openSheet({ ...o, src: e.src });
  },
  addFile: () => $('#file').click(), exportAll: () => openExport(),
};
const safeRecompute = d => api.recompute(d);
function refresh(e) { try { e.p = applyOverrides(e.raw, e.ov, api.recompute ? safeRecompute : undefined); } catch (err) { console.error(err); e.p = applyOverrides(e.raw, e.ov); } }
const insightsFor = e => { try { return api.insights?.(e.p, st.list.filter(x => x !== e).map(x => x.p)) ?? []; } catch (err) { console.error(err); return []; } };

// ---- navigazione
const VIEWS = ['inizio', 'busta', 'anno', 'confronto', 'simulatore', 'dizionario', 'correggi'], TITLES = { busta: 'Report', anno: 'Anno', confronto: 'Confronto', simulatore: 'E se…?', dizionario: 'Dizionario', correggi: 'Correggi' };
let shown = null;
async function route(keep = false) {
  await ready;
  const name = decodeURIComponent(location.hash.slice(1)) || 'inizio', section = SECTIONS.some(([id]) => id === name) ? name : null;
  let view = section ? 'busta' : VIEWS.includes(name) ? name : shown ?? 'inizio';
  if (!st.list.length && !['inizio', 'dizionario'].includes(view)) view = 'inizio';
  if (st.list.length < 2 && ['anno', 'confronto'].includes(view)) view = 'busta';
  const was = shown, fresh = view !== shown || keep === true; shown = view;
  document.body.dataset.view = view; document.body.classList.toggle('loaded', st.list.length > 0); document.body.classList.toggle('many', st.list.length > 1);
  for (const v of VIEWS) $('#vista-' + v).hidden = v !== view;
  for (const a of document.querySelectorAll('[data-nav]')) { if (a.dataset.nav === view || (a.dataset.nav === 'busta' && view === 'correggi')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  if (fresh && view !== 'inizio') {
    const root = $('#vista-' + view);
    if (st.cur) ctx.insights = insightsFor(st.cur);
    ({ busta: renderReport, anno: renderYear, confronto: renderCompare, simulatore: renderSim, dizionario: renderGlossary, correggi: renderEdit })[view](ctx, root);
  }
  if (view === 'busta') { spy(); const m = $('.months [aria-current]'), ul = m?.closest('ul'); if (ul) ul.scrollLeft = m.offsetLeft - ul.offsetLeft - ul.clientWidth / 2 + m.offsetWidth / 2; }
  document.title = view === 'inizio' ? 'In busta' : `${TITLES[view]}, In busta`;
  if (section) requestAnimationFrame(() => requestAnimationFrame(() => { const el = document.getElementById(section); el?.scrollIntoView({ block: 'start' }); }));
  else if (was && was !== view) { scrollTo(0, 0); const t = $('#vista-' + view + ' h1'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
}
addEventListener('hashchange', () => route());
let watcher;
function spy() {
  watcher?.disconnect();
  const links = new Map([...document.querySelectorAll('.jump a')].map(a => [a.hash.slice(1), a])), on = new Set(), order = [...links.keys()];
  watcher = new IntersectionObserver(es => {
    for (const e of es) on[e.isIntersecting ? 'add' : 'delete'](e.target.id);
    const cur = order.find(id => on.has(id));
    for (const [id, a] of links) if (id === cur) { if (!a.hasAttribute('aria-current')) { a.setAttribute('aria-current', 'true'); const ul = a.closest('ul'); ul.scrollTo({ left: a.offsetLeft - ul.clientWidth / 2 + a.offsetWidth / 2 }); } } else a.removeAttribute('aria-current');
  }, { rootMargin: '-90px 0px -55% 0px' });
  for (const id of order) { const el = document.getElementById(id); if (el) watcher.observe(el); }
}

// ---- apertura dei file
const statusBox = $('#lavoro'), errBox = $('#errori'), env = $('#busta-disegno');
const statusHome = statusBox.parentElement, statusNext = statusBox.nextElementSibling;
let busy = false, jobs = null, stopper = null;
function progress(text, frac) {
  statusBox.hidden = !text; if (!text) return;
  $('#lavoro-testo').textContent = text; const b = $('#lavoro-barra'); if (isNum(frac)) b.value = Math.max(0, Math.min(1, frac)); else b.removeAttribute('value');
}
function onProgress(name) {
  return (a, b) => {
    const o = typeof a === 'object' && a ? a : isNum(a) ? { progress: isNum(b) ? a / b : a } : { stage: a, progress: b };
    const page = o.page ?? o.n, pages = o.pages ?? o.total ?? o.of, ocr = /ocr|recogn|tesser|foto|scans/i.test(`${o.stage ?? o.phase ?? o.status ?? ''}`) || o.ocr;
    const f = o.ratio ?? o.progress ?? o.frac ?? o.value ?? (page && pages ? page / pages : undefined);
    progress(o.message ?? (ocr ? `Riconosco il testo della foto${page ? `, pagina ${page}${pages ? ` di ${pages}` : ''}` : ''}. Può servire qualche decina di secondi.` : `Leggo ${name}${page && pages ? `, pagina ${page} di ${pages}` : ''}`), f);
  };
}
function askPassword(name, wrong) {
  const d = $('#dlg-password'), inp = $('#password'); inp.value = ''; $('#password-file').textContent = name; $('#password-err').textContent = wrong ? 'La password non è corretta. Riprova.' : '';
  return new Promise(res => {
    let value = null;
    $('form', d).onsubmit = e => { e.preventDefault(); value = inp.value; d.close(); };
    d.onclose = () => { d.onclose = null; inp.value = ''; res(value); };
    d.showModal(); inp.focus();
  });
}
class Known extends Error { constructor(msg, hint) { super(msg); this.hint = hint; } }
const HINTS = { rotto: 'Scaricalo di nuovo dal portale paghe e riprova.', vuoto: 'Scaricalo di nuovo dal portale paghe e riprova.', pagine: 'Estrai solo le pagine del cedolino e riprova.' };
const wantsPassword = e => /password/i.test(`${e?.name} ${e?.code} ${e?.message}`);
async function openOne(file, signal) {
  let openFile; try { ({ openFile } = await import('../io/pdf.js')); } catch (e) { console.error(e); throw new Known('Il lettore di PDF non si è caricato.', 'Ricarica la pagina e riprova.'); }
  let password, src, tries = 0;
  for (;;) {
    try { src = await openFile(file, { password, signal, onProgress: onProgress(file.name) }); } catch (e) { if (signal.aborted) throw e; if (e?.constructor?.name === 'FileError' || (e?.code && !wantsPassword(e))) throw new Known(e.message, HINTS[e.code]); if (!wantsPassword(e)) throw e; src = { needsPassword: true }; }
    if (!src.needsPassword) break;
    progress('In attesa della password');
    password = await askPassword(file.name, tries++ > 0);
    if (password === null) throw new Known('Il PDF è protetto e non è stato aperto.', 'Riprova quando hai la password: spesso è il codice fiscale o quella del portale paghe.');
  }
  return { src, pages: src.pages };
}
function addDocs(pages, src, name) {
  const { docs, rejected } = api.analyze(pages);
  if (rejected || !docs?.length) throw new Known(rejected?.message ?? 'Non sembra una busta paga.', rejected?.kind === 'cu' || rejected?.message ? null : 'Controlla di aver scelto il cedolino e non un altro documento.');
  if (st.list.some(e => e.demo)) { st.list = []; st.cur = null; ctx.sim = null; ctx.cmp = null; }
  let added = 0; const dup = [];
  for (const raw of docs) {
    const same = st.list.find(e => periodKey(e.raw) === periodKey(raw) && raw.period?.month && e.raw.totals.netto?.v === raw.totals.netto?.v && e.raw.totals.competenze?.v === raw.totals.competenze?.v && api.samePerson(e.raw, raw));
    if (same) { dup.push(periodLabel(raw)); continue; }
    const e = { id: `c${++st.n}`, raw, ov: emptyOverrides(), src, name, demo: Boolean(src.demo) }; e.p = raw; st.list.push(e); added++; st.last = e;
  }
  return { added, dup };
}
// Che cosa aprire per primo: l'unico appena aggiunto, altrimenti l'ultimo mese ordinario. Nell'esempio, il mese con più voci diverse.
function first(list, demo, last, added) {
  if (added === 1) return last;
  const months = list.filter(e => e.raw.period?.kind === 'mensile'), pool = months.length ? months : list;
  if (!demo) return pool.at(-1);
  const rich = e => Object.keys(e.raw.buckets?.comp ?? {}).length + (e.raw.buckets?.tratt?.imposte > 0 ? 1 : 0);
  return pool.reduce((a, b) => (rich(b) >= rich(a) ? b : a));
}
async function openFiles(files, demo) {
  if (busy) { if (files?.length && jobs) { jobs.push(...files); announce(files.length === 1 ? 'File messo in coda' : `${files.length} file messi in coda`); } return; }
  busy = true; jobs = demo ? [null] : [...files]; stopper = new AbortController();
  await ready;
  if (broken) { clear(errBox); errBox.hidden = false; errBox.append(h('div.wrap', null, h('p', { text: 'L\'app non si è caricata del tutto. Ricarica la pagina e riprova.' }))); busy = false; jobs = null; return; }
  // dal report la pagina iniziale è nascosta: l'avanzamento va in una barra fissa in basso
  const afar = $('#vista-inizio').hidden; statusBox.classList.toggle('afar', afar);
  if (afar) document.body.append(statusBox); else statusHome.insertBefore(statusBox, statusNext);
  clear(errBox); errBox.hidden = true; clear($('#avvisi')); $('#avvisi').hidden = true; env.classList.add('working'); document.body.classList.add('busy');
  const errors = []; let added = 0;
  const signal = stopper.signal;
  // la coda può crescere mentre si legge: chi trascina altri file non deve aspettare
  for (const [i, file] of jobs.entries()) {
    const name = file?.name ?? 'Esempio', pre = jobs.length > 1 ? `File ${i + 1} di ${jobs.length}. ` : '';
    let opened = null;
    if (signal.aborted) break;
    progress(`${pre}Leggo ${name}`);
    try {
      let r;
      if (!file) {
        let data = null;
        try { const res = await fetch('samples/demo.json'); if (res.ok) data = await res.json(); } catch { /* sotto */ }
        if (data?.pages) { const pages = data.pages.map(p => ({ ...p, source: 'demo', tokens: p.tokens.map(t => (Array.isArray(t) ? { text: t[0], x: t[1], y: t[2], w: t[3], h: t[4], base: t[5], fs: t[6], ang: 0 } : t)) })); r = addDocs(pages, { pages, demo: true }, name); }
        else throw new Known('L\'esempio non si è caricato.', 'Ricarica la pagina e riprova.');
      } else { opened = (await openOne(file, signal)).src; r = addDocs(opened.pages, opened, name); if (!r.added) opened.close(); }
      added += r.added; if (r.dup.length) errors.push({ name, msg: `Già aperto: ${r.dup.join(', ')}.` });
    } catch (e) {
      try { opened?.close(); } catch { /* già chiuso */ }
      if (signal.aborted) { errors.push({ name, msg: 'Lettura annullata.' }); break; }
      if (!(e instanceof Known)) console.error(e);
      errors.push({ name, msg: e instanceof Known ? e.message : 'Non sono riuscito a leggere questo file.', hint: e instanceof Known ? e.hint : 'Se è una scansione, prova con una foto dritta e nitida. Se è un PDF, scaricalo di nuovo.' });
    }
  }
  progress(null); env.classList.remove('working'); document.body.classList.remove('busy'); busy = false; jobs = stopper = null;
  st.list.sort((a, b) => periodKey(a.raw) - periodKey(b.raw));
  if (added) { st.cur = first(st.list, demo, st.last, added); shown = shown === 'busta' ? null : shown; if (['#busta', ''].includes(location.hash) && location.hash) await route(true); else location.hash = 'busta'; announce(added === 1 ? 'Report pronto' : `${added} cedolini pronti`); }
  if (errors.length) {
    const el = $('#vista-inizio').hidden || added ? $('#avvisi') : errBox; clear(el); el.hidden = false;
    el.append(h('div.wrap', null, h('ul', null, errors.map(e => h('li', null, h('strong', { text: e.name }), ' ', e.msg, e.hint ? ' ' + e.hint : ''))), h('button.quiet', { type: 'button', onclick: () => { el.hidden = true; } }, 'Chiudi')));
    if (el === errBox) { errBox.tabIndex = -1; errBox.focus(); }
  }
}
$('#annulla').addEventListener('click', () => stopper?.abort(new Error('annullato')));
const input = $('#file');
input.addEventListener('change', () => { if (input.files.length) openFiles([...input.files]); input.value = ''; });
$('#scegli').addEventListener('click', () => input.click());
$('#esempio').addEventListener('click', () => openFiles(null, true));
let depth = 0; const isFile = e => [...(e.dataTransfer?.types ?? [])].includes('Files');
addEventListener('dragenter', e => { if (!isFile(e)) return; e.preventDefault(); depth++; document.body.classList.add('dragging'); });
addEventListener('dragover', e => { if (isFile(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
addEventListener('dragleave', e => { if (isFile(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
addEventListener('drop', e => { if (!isFile(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('dragging'); if (e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); });

// ---- modalità discreta, finestre, esportazione
const disc = $('#discreta');
// Chi stampa con gli importi nascosti non deve ritrovarli nel PDF, nemmeno nelle descrizioni per lettori di schermo.
let labels = [];
addEventListener('beforeprint', () => { if (document.body.classList.contains('discreta')) labels = [...document.querySelectorAll('main [aria-label], main [title]')].map(el => { const a = el.getAttribute('aria-label'), t = el.getAttribute('title'); el.removeAttribute('aria-label'); el.removeAttribute('title'); return [el, a, t]; }); });
addEventListener('afterprint', () => { for (const [el, a, t] of labels) { if (a !== null) el.setAttribute('aria-label', a); if (t !== null) el.setAttribute('title', t); } labels = []; });
disc.addEventListener('click', () => { const on = document.body.classList.toggle('discreta'); disc.setAttribute('aria-pressed', on); announce(on ? 'Nomi e importi nascosti' : 'Nomi e importi visibili'); });
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  for (const b of d.querySelectorAll('[data-close]')) b.addEventListener('click', () => d.close());
}
let downloads = null;
if (FRAMED) Promise.resolve(window.claude?.use?.('downloads')).then(d => { downloads = d ?? null; $('#scarica').hidden = !d; }).catch(() => {});
function openExport() {
  const d = $('#dlg-esporta'), area = $('#esporta-testo'), msg = $('#esporta-msg'), ps = st.list.map(e => e.p), one = $('#solo-questo');
  $('#riga-solo').hidden = ps.length < 2;
  let text = '';
  const make = () => { msg.textContent = ''; const csv = $('input[name=formato]:checked').value === 'csv', set = one.checked && ps.length > 1 ? [st.cur.p] : ps; try { const f = csv ? api.toCSV : api.toJSON; if (!f) throw new Error('modulo assente'); const r = f(set); text = typeof r === 'string' ? r : JSON.stringify(r, null, 2); area.value = text.replace(/^\ufeff/, ''); } catch (e) { console.error(e); text = area.value = ''; msg.textContent = 'L\'esportazione non è disponibile in questo momento.'; } return csv ? 'csv' : 'json'; };
  let ext = make(); for (const i of d.querySelectorAll('input')) i.onchange = () => { ext = make(); };
  $('#scarica').hidden = FRAMED && !downloads;
  $('#scarica').onclick = async () => {
    const name = `in-busta.${ext}`, data = text;
    try {
      if (downloads) await downloads.save({ filename: name, data });
      else { const url = URL.createObjectURL(new Blob([data], { type: ext === 'csv' ? 'text/csv' : 'application/json' })), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
      msg.textContent = `File ${name} pronto.`;
    } catch { msg.textContent = 'Il download è stato bloccato. Usa Copia e incolla il testo in un file.'; }
  };
  $('#copia').onclick = async () => { try { await navigator.clipboard.writeText(area.value); msg.textContent = 'Copiato.'; } catch { area.focus(); area.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* non disponibile */ } msg.textContent = ok ? 'Copiato.' : 'Il testo è selezionato: premi Ctrl+C o Cmd+C.'; } };
  d.showModal();
}
addEventListener('beforeunload', e => { if (st.list.some(x => Object.keys(x.ov.fields).length + Object.keys(x.ov.items).length + x.ov.added.length)) e.preventDefault(); });
route();
