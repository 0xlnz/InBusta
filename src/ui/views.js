// Anno, confronto, simulatore, dizionario, correzione.
import { h, clear, uid } from './dom.js';
import { eur, eur0, num2, signed, qty, pct, isNum, round2, parseNum, MESI, periodLabel, periodShort } from './format.js';
import { lines, columns, waterfall, legend, releaseCharts } from './charts.js';
import { yearRows, simBase, val, GROUP_LABEL } from './derive.js';
import { numButton, monthTabs } from './report.js';
import { setField, setItem, addItem, getPath, countOverrides, balance, emptyOverrides } from './edit.js';

const band = (title, lead, ...more) => h('div.band.band-low', null, h('div.wrap', null, h('h1', null, title), lead ? h('p.lead', null, lead) : null, more));
const sumOf = (rows, k) => { const v = rows.map(r => r[k]).filter(isNum); return v.length ? round2(v.reduce((a, b) => a + b, 0)) : null; };

export function renderYear(ctx, root) {
  releaseCharts(root);
  // Mai sommare persone diverse: una vista per persona.
  const people = ctx.api.groupPeople(ctx.list.map(e => e.p));
  if (!people[ctx.who]) ctx.who = Math.max(0, people.findIndex(g => g.list.includes(ctx.cur.p)));
  const who = people[ctx.who], whoName = (g, i) => g.nome ?? `Persona ${i + 1}`;
  const all = yearRows(who.list), years = [...new Set(all.map(r => r.p.period?.year ?? null))];
  if (!years.includes(ctx.year)) ctx.year = years.at(-1);
  const rows = all.filter(r => (r.p.period?.year ?? null) === ctx.year).map(r => ({ ...r, short: periodShort(r.p).replace(/ \d{4}$/, '') }));
  let tot = 0, seen = false; for (const r of rows) { if (isNum(r.tfr)) { tot = round2(tot + r.tfr); seen = true; } r.tfrCum = seen ? tot : null; }
  const net = sumOf(rows, 'net'), gross = sumOf(rows, 'gross'), ore = sumOf(rows, 'ore'), names = `${rows.length} ${rows.length === 1 ? 'cedolino' : 'cedolini'}`;
  let yv = null; try { yv = ctx.api.yearView?.(rows.map(r => r.p)); } catch (e) { console.error(e); }
  const avg = rows.length > 2 ? yv?.average?.netto : null, gaps = (yv?.missing ?? []).map(m => MESI[m.month - 1].toLowerCase());
  const ded = [['contributi', 'Contributi INPS', 'c-contributi'], ['previdenza', 'Fondo pensione', 'c-previdenza'], ['imposte', 'Imposte', 'c-imposte'], ['trattenute', 'Altre trattenute', 'c-altro']].filter(([k]) => rows.some(r => r[k] > 1)).map(([key, label, color]) => ({ key, label, color }));
  const box = (title, text, el) => h('section.panel', null, h('h2.h3', { text: title }), text ? h('p.muted', { text }) : null, el);
  const cols = [['net', 'Netto'], ['gross', 'Competenze'], ['contributi', 'Contributi'], ['imposte', 'Imposte'], ['previdenza', 'Fondo'], ['trattenute', 'Altre tratt.'], ['ore', 'Ore straord.'], ['trasferte', 'Trasferte'], ['tfr', 'TFR']].filter(([k]) => rows.some(r => isNum(r[k])));
  const f = (k, v) => (isNum(v) ? h('span', { class: k === 'ore' ? '' : 'sens', num: k === 'ore' ? qty(v) : num2(v) }) : h('span.missing', { text: '\u2013', 'aria-label': 'non trovato' }));
  clear(root).append(
    band(people.length > 1 ? [ctx.year ? `Il ${ctx.year} di ` : 'Tutti i mesi di ', h('span.sens-n', { text: whoName(who, ctx.who) })] : ctx.year ? `Il tuo ${ctx.year}` : 'Tutti i mesi', isNum(net) ? ['Con ', names, people.length > 1 ? ' risultano ' : ' hai ricevuto ', h('b.sens', { text: eur0(net) }), ' netti su ', h('b.sens', { text: eur0(gross ?? 0) }), ' di competenze.', isNum(avg) ? [' In media ', h('b.sens', { text: eur0(avg) }), ' netti nei mesi ordinari.'] : '', gaps.length ? ` Mancano: ${gaps.join(', ')}.` : ''] : 'Mancano i totali di qualche mese.', people.length > 1 ? h('label.pick', null, 'Persona ', h('select.sens-n', { onchange: e => { ctx.who = Number(e.target.value); ctx.year = undefined; renderYear(ctx, root); } }, people.map((g, i) => h('option', { value: i, selected: i === ctx.who }, whoName(g, i))))) : null, years.length > 1 ? h('label.pick', null, 'Anno ', h('select', { onchange: e => { ctx.year = e.target.value === '' ? null : Number(e.target.value); renderYear(ctx, root); } }, years.map(y => h('option', { value: y ?? '', selected: y === ctx.year }, y ?? 'Senza data')))) : null),
    h('div.wrap.sections', null,
      rows.length > 1 ? h('div.year-grid', { class: 'n' + [ded.length, ore > 0, rows.some(r => isNum(r.tfrCum))].filter(Boolean).length },
        h('div.y-main', null, box('Lordo e netto, mese per mese', null, lines({ rows, series: [{ key: 'gross', label: 'Competenze', color: 'c-lordo' }, { key: 'net', label: 'Netto', color: 'c-netto' }], label: 'Competenze e netto per mese', height: 300, zero: true })), legend([{ label: 'Competenze', color: 'c-lordo' }, { label: 'Netto', color: 'c-netto' }])),
        ded.length ? h('div', null, box('Che cosa è stato trattenuto', null, columns({ rows, series: ded, label: 'Trattenute per mese' })), legend(ded)) : null,
        ore > 0 ? box('Ore di straordinario', `${qty(ore)} ore in tutto`, columns({ rows, series: [{ key: 'ore', label: 'Ore', color: 'c-straordinari' }], format: v => qty(Math.round(v * 10) / 10), unit: v => `${qty(v)} ore`, label: 'Ore di straordinario per mese' })) : null,
        rows.some(r => isNum(r.tfrCum)) ? box('TFR maturato', `Somma delle quote dei mesi caricati`, lines({ rows, series: [{ key: 'tfrCum', label: 'TFR maturato', color: 'c-netto', area: true }], zero: true, height: 230, label: 'TFR maturato, cumulato' })) : null) : h('p', { text: 'Per quest\'anno c\'è un solo cedolino: i grafici compaiono da due mesi in su.' }),
      h('section.sec', null, h('header.sec-head', null, h('h2', { text: 'Mese per mese' })), h('div.scroll-x', { tabindex: 0, role: 'region', 'aria-label': 'Tabella dei mesi' }, h('table.grid', null, h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Mese' }), cols.map(([, t]) => h('th.r', { scope: 'col', text: t })))), h('tbody', null, rows.map(r => h('tr', null, h('th', { scope: 'row' }, h('button.link', { type: 'button', onclick: () => { ctx.select(ctx.list.find(e => e.p === r.p).id); ctx.go('busta'); } }, r.label)), cols.map(([k]) => h('td.r', null, f(k, r[k])))))), h('tfoot', null, h('tr', null, h('th', { scope: 'row', text: 'Totale' }), cols.map(([k]) => h('td.r', null, f(k, sumOf(rows, k)))))))))));
}

export function renderCompare(ctx, root) {
  releaseCharts(root);
  const L = ctx.list, ids = L.map(e => e.id);
  if (!ids.includes(ctx.cmp?.[0]) || !ids.includes(ctx.cmp?.[1])) { const i = Math.max(1, L.indexOf(ctx.cur)); const same = L.slice(0, i).reverse().find(e => ctx.api.samePerson(e.p, L[i].p)); ctx.cmp = [(same ?? L[i - 1]).id, L[i].id]; }
  const [a, b] = ctx.cmp.map(id => L.find(e => e.id === id)), sel = i => h('select' + (ctx.api.groupPeople(L.map(e => e.p)).length > 1 ? '.sens-n' : ''), { 'aria-label': i ? 'Secondo mese' : 'Primo mese', onchange: e => { ctx.cmp[i] = e.target.value; renderCompare(ctx, root); root.querySelectorAll('.pickers select')[i].focus(); } }, L.map(x => h('option', { value: x.id, selected: x.id === ctx.cmp[i] }, periodLabel(x.p) + (many && x.p.person?.nome?.v ? `, ${x.p.person.nome.v}` : ''))));
  let r = null; if (a !== b) try { r = ctx.api.compare(a.p, b.p); } catch (e) { console.error(e); }
  const body = [], many = ctx.api.groupPeople(L.map(e => e.p)).length > 1, firm = x => (x.p.company?.nome?.v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (a !== b && !ctx.api.samePerson(a.p, b.p)) body.push(h('p.note-cmp', null, h('strong', { text: 'Sono due persone diverse. ' }), 'Il confronto mette accanto due stipendi, non spiega come è cambiato il tuo.'));
  else if (a !== b && firm(a) && firm(b) && firm(a) !== firm(b)) body.push(h('p.note-cmp', null, h('strong', { text: 'I due cedolini hanno datori diversi. ' }), 'Voci e nomi possono cambiare anche a parità di paga.'));
  if (a === b) body.push(h('p', { text: 'Scegli due mesi diversi.' }));
  else if (!r || !isNum(r.deltaNetto) || !isNum(val(a.p.totals.netto)) || !isNum(val(b.p.totals.netto))) body.push(h('p', { text: 'Per il confronto serve il netto di entrambi i mesi. Correggi quello mancante e riprova.' }));
  else {
    const st = [...r.steps].filter(s => Math.abs(s.delta) >= .005).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
    const top = st.slice(0, 9), rest = round2(st.slice(9).reduce((x, y) => x + y.delta, 0)); if (rest) top.push({ label: 'Tutte le altre differenze', delta: rest });
    const big = st[0];
    body.push(h('section.sec', null, h('header.sec-head', null, h('h2', null, r.deltaNetto === 0 ? 'Il netto è uguale' : [periodLabel(b.p), ', ', h('span.sens', { text: eur(Math.abs(r.deltaNetto)) }), r.deltaNetto > 0 ? ' netti in più' : ' netti in meno']), big ? h('p', null, 'Il netto passa da ', h('span.sens', { text: eur(a.p.totals.netto.v) }), ' a ', h('span.sens', { text: eur(b.p.totals.netto.v) }), '. La differenza più grande: ', big.label.toLowerCase().replace(/inps|irpef|tfr/g, m => m.toUpperCase()), ', ', h('span.sens', { text: signed(big.delta) }), ' sul netto.') : null),
      waterfall({ horizontal: true, format: eur, label: `Differenze tra ${periodLabel(a.p)} e ${periodLabel(b.p)}`, rows: [...top.map(s => ({ label: s.label, note: s.detail, value: s.delta, kind: 'delta', color: s.delta > 0 ? 'c-up' : 'c-down' })), { label: 'Differenza sul netto', value: r.deltaNetto, kind: 'total', color: 'c-lordo' }] }), legend([{ label: 'Aumenta il netto', color: 'c-up' }, { label: 'Riduce il netto', color: 'c-down' }])));
  }
  clear(root).append(band('Perché è diverso?', 'Due mesi a confronto: ogni riga dice quanto una voce ha spostato il netto.', h('div.pickers', null, sel(0), h('span', { text: 'e' }), sel(1))), h('div.wrap.sections', null, body));
}

export function renderSim(ctx, root) {
  releaseCharts(root);
  const p = ctx.cur.p, base = simBase(p), key = ctx.cur.id;
  if (base.domestico) { clear(root).append(band('E se…?', 'Nel lavoro domestico questa stima non vale.'), h('div.wrap.sections', null, h('p', { text: 'I contributi di colf e badanti si pagano a ore e la famiglia non trattiene l\'IRPEF: il conto dei lavoratori dipendenti darebbe numeri sbagliati.' }))); return; }
  if (ctx.sim?.id !== key) {
    const o = p.buckets, tar = o?.straordinariOre > 0 && (o.straordinariOreEuro ?? o.straordinariEuro) > 0 ? round2((o.straordinariOreEuro ?? o.straordinariEuro) / o.straordinariOre) : base.monthly ? round2(base.monthly / 173 * 1.25) : 0;
    ctx.sim = { id: key, ral: base.monthly ? Math.round(base.monthly * 13 / 100) * 100 : 28000, aumento: 1000, ore: 0, tariffa: tar, fondo: 0 };
  }
  const S = ctx.sim, out = h('div.sim-out', { 'aria-live': 'polite' }), steps = h('div');
  const add = p.buckets?.addizionali, fisc = val(p.bases?.fiscale), addRate = add > 0 && fisc > 0 && add / fisc < .05 ? add / fisc : 0;
  const err = h('p.err', { role: 'alert' });
  const check = (n, v) => { const ok = v !== null && v >= 0; if (ok) n.removeAttribute('aria-invalid'); else n.setAttribute('aria-invalid', 'true'); err.textContent = ok ? '' : 'Scrivi un numero da 0 in su, per esempio 1.500. Finché non è valido uso il valore di prima.'; return ok; };
  const field = (k, label, max, st, suffix, note) => {
    const id = uid('sim'), r = h('input', { type: 'range', min: 0, max, step: st, value: S[k], 'aria-label': `${label}, cursore`, tabindex: 0 }), n = h('input', { type: 'text', inputmode: 'decimal', id, value: qty(S[k]), autocomplete: 'off' });
    r.addEventListener('input', () => { S[k] = Number(r.value); n.value = qty(S[k]); draw(); });
    n.addEventListener('input', () => { const v = parseNum(n.value); if (check(n, v)) { S[k] = v; r.value = v; draw(); } });
    n.addEventListener('blur', () => { n.value = qty(S[k]); });
    return h('div.slider', null, h('label', { for: id }, label, note ? h('small', { text: note }) : null), h('span.with-unit', null, n, suffix), r);
  };
  const mini = (k, label, suffix) => { const id = uid('sim'), n = h('input', { type: 'text', inputmode: 'decimal', id, value: num2(S[k]).replace(/,00$/, ''), autocomplete: 'off', class: 'sens' }); n.addEventListener('input', () => { const v = parseNum(n.value); if (check(n, v)) { S[k] = v; draw(); } }); n.addEventListener('blur', () => { n.value = num2(S[k]).replace(/,00$/, ''); }); return h('div.mini', null, h('label', { for: id, text: label }), h('span.with-unit', null, n, suffix)); };
  const draw = () => {
    let r = null;
    try { r = ctx.api.simulate({ year: p.period?.year ?? 2026, monthlyInps: val(p.bases?.inps) ?? base.monthly, inpsRate: base.inpsRate, months: 13, ral: S.ral, addizionaliRate: addRate }, { ralDelta: S.aumento, straordinari: { ore: S.ore * 12, tariffaOraria: S.tariffa }, fondoPensione: { percent: S.fondo } }); } catch (e) { console.error(e); }
    releaseCharts(steps); clear(steps);
    const pick = x => (isNum(x) ? x : x?.netto ?? x?.nettoAnno ?? x?.nettoAnnuo), a = pick(r?.before), b = pick(r?.after);
    if (!r || !isNum(a) || !isNum(b)) { clear(out).append(h('p', { text: 'Con questi dati la simulazione non è possibile: controlla la retribuzione annua.' })); return; }
    const d = r.deltaNettoAnno, still = Math.abs(d) < .005 && !r.steps?.length;
    clear(out).append(h('p.sim-l', { text: still ? 'Muovi un cursore per vedere l\'effetto sul netto' : 'Netto in media al mese' }), h('p.sim-n', null, h('span.sens', { text: still ? eur(0) : signed(r.deltaNettoMese) })), h('dl.sim-ab', null, h('div', null, h('dt', { text: 'Netto annuo ora' }), h('dd.sens', { num: eur0(a) })), h('div', null, h('dt', { text: 'Dopo' }), h('dd.sens', { num: eur0(b) })), h('div', null, h('dt', { text: 'Differenza' }), h('dd.sens', { num: still ? eur0(0) : (d > 0 ? '+' : '') + eur0(d) }))));
    const st = (r.steps ?? []).filter(x => isNum(x.value) && Math.abs(x.value) >= .005);
    if (st.length) steps.append(h('section.sec', null, h('header.sec-head', null, h('h2', { text: 'Come ci si arriva' }), h('p', { text: 'Differenze in un anno, passo per passo.' })), h('div.duo', null, waterfall({ horizontal: true, format: eur0, label: 'Passaggi della simulazione', rows: [...st.map(x => ({ label: x.label, value: x.value, kind: 'delta', color: x.value > 0 ? 'c-up' : 'c-down' })), { label: 'Netto in più o in meno', value: d, kind: 'total', color: 'c-netto' }] }), h('div', null, st.some(x => x.formula) ? h('dl.formulas', null, st.filter(x => x.formula).map(x => h('div', null, h('dt', { text: x.label }), h('dd.sens', { text: x.formula })))) : null))));
    const hyp = r.assumptions ?? r.ipotesi ?? []; if (hyp.length) steps.append(h('details.passed', null, h('summary', { text: 'Ipotesi della simulazione' }), h('ul', null, hyp.map(t => h('li', { text: !base.rateLetta && /aliquota letta sul cedolino/.test(t) ? t.replace('usano l\'aliquota letta sul cedolino', 'usano il 9,19%, perché sul cedolino non ho trovato un\'aliquota valida') : t })))));
  };
  draw();
  clear(root).append(band('E se…?', `Parto dai dati di ${periodLabel(p).toLowerCase()} e stimo un anno intero con le regole IRPEF in vigore. È una stima, non un preventivo.`),
    h('div.wrap.sections', null, h('div.sim', null,
      h('form.sim-in', { onsubmit: e => e.preventDefault() }, h('div.minis', null, mini('ral', 'Lordo annuo di partenza', '€'), mini('tariffa', 'Un\'ora di straordinario', '€')), err, h('p.muted', { text: base.monthly ? `Lordo annuo: ${base.from} × 13. Se conosci la tua RAL, scrivila.` : 'Non ho trovato la paga mensile: scrivi la tua RAL.' }),
        field('aumento', 'Aumento del lordo annuo', 10000, 100, '€'), field('ore', 'Straordinari in più', 40, 1, 'ore al mese'), field('fondo', 'Versamento al fondo pensione in più', 20, .5, '%', 'percentuale del lordo')),
      out), steps));
}

const plain = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function renderGlossary(ctx, root) {
  const G = [...(ctx.api.GLOSSARY ?? [])].sort((a, b) => a.term.localeCompare(b.term, 'it')), list = h('dl.terms'), count = h('p', { role: 'status' });
  const q = h('input', { type: 'search', id: 'cerca-termine', placeholder: 'Per esempio: addizionale', autocomplete: 'off', value: ctx.q ?? '', oninput: () => { ctx.q = q.value; draw(); } });
  const draw = () => {
    const t = plain(q.value.trim()), hit = !t ? G : G.filter(g => plain(`${g.term} ${g.short} ${g.long}`).includes(t)).sort((a, b) => plain(b.term).includes(t) - plain(a.term).includes(t));
    clear(list).append(...hit.map(g => h('div', null, h('dt', { text: g.term }), h('dd', null, h('p.short', { text: g.short }), g.long && g.long !== g.short ? h('p', { text: g.long }) : null))));
    count.textContent = t ? (hit.length ? `${hit.length} ${hit.length === 1 ? 'voce' : 'voci'}` : 'Nessuna voce trovata. Prova con una parola più corta.') : `${G.length} voci in ordine alfabetico`;
  };
  draw();
  clear(root).append(band('Dizionario', 'Le parole del cedolino, spiegate in modo semplice.', h('div.search.on-band', null, h('label', { for: 'cerca-termine' }, 'Cerca una parola'), q, count)), h('div.wrap.sections', null, list));
}

const FIELDS = [['Totali', [['totals.competenze', 'Totale competenze'], ['totals.trattenute', 'Totale trattenute'], ['totals.arrPrec', 'Arrotondamento precedente'], ['totals.arrAtt', 'Arrotondamento attuale'], ['totals.netto', 'Netto']]],
  ['Imposte e contributi', [['bases.inps', 'Imponibile INPS'], ['bases.fiscale', 'Imponibile fiscale'], ['bases.irpefLorda', 'IRPEF lorda'], ['bases.detrazioni', 'Detrazioni'], ['bases.irpefNetta', 'IRPEF netta']]],
  ['TFR', [['tfr.quota', 'Quota del mese'], ['tfr.quotaAnno', 'Maturato quest\'anno'], ['tfr.fondo', 'Fondo al 31 dicembre'], ['tfr.utile', 'Retribuzione utile']]]];
export function renderEdit(ctx, root) {
  const e = ctx.cur, raw = e.raw, p = e.p, cats = Object.entries(ctx.api.CATEGORIES ?? {});
  const status = h('p.edit-status', { role: 'status' }), tb = h('tbody');
  const refresh = () => {
    const now = ctx.cur.p, bal = balance(now), n = countOverrides(ctx.cur.ov), odd = [['competenze', now.buckets?.unexplainedComp], ['trattenute', now.buckets?.unexplainedTratt]].find(([, v]) => Math.abs(v ?? 0) > .02 && now.items?.length);
    clear(status).append(bal ? (bal.ok ? (odd ? h('strong', null, `Le voci in ${odd[0]} non fanno il totale: la differenza è `, h('span.sens', { text: eur(Math.abs(odd[1])) }), '. ') : 'I totali tornano. ') : h('strong', null, 'Non torna: tra competenze meno trattenute e netto ci sono ', h('span.sens', { text: eur(Math.abs(bal.scarto)) }), '. ')) : 'Completa competenze, trattenute e netto. ', n ? `${n} ${n === 1 ? 'correzione' : 'correzioni'} a mano.` : 'Nessuna correzione.');
    reset.hidden = !n;
  };
  const numInput = (value, label, commit) => {
    const i = h('input', { type: 'text', inputmode: 'decimal', class: 'sens r', 'aria-label': label, value: isNum(value) ? num2(value).replace('\u2212', '-') : '', placeholder: 'non trovato', autocomplete: 'off' });
    i.addEventListener('change', () => { const v = parseNum(i.value); if (i.value.trim() && v === null) { i.setAttribute('aria-invalid', 'true'); i.title = 'Scrivi un numero, per esempio 1.234,56'; return; } i.removeAttribute('aria-invalid'); i.removeAttribute('title'); commit(v); if (v !== null) i.value = num2(v).replace('\u2212', '-'); refresh(); });
    return i;
  };
  const fieldRow = ([path, label]) => {
    const old = getPath(raw, path), id = uid('campo'), inp = numInput(getPath(p, path)?.v, label, v => { ctx.edit(setField(ctx.cur.ov, path, v, old?.v)); if (v === null && isNum(old?.v)) inp.value = num2(old.v); mark(); });
    inp.id = id; inp.removeAttribute('aria-label');
    const hand = h('span.hand'), mark = () => { const m = path in ctx.cur.ov.fields; hand.textContent = m ? 'corretto a mano' : ''; }; mark();
    return h('div.f', null, h('label', { for: id }, label, ' ', hand), inp, old?.ref ? h('button.quiet', { type: 'button', 'aria-label': `Fammelo vedere: ${label}`, onclick: () => ctx.show({ label, val: old }) }, 'Vedi') : h('span'));
  };
  const leave = (raw.leave ?? []).flatMap((l, i) => [['prev', 'residuo'], ['accrued', 'maturato'], ['used', 'usato'], ['balance', 'saldo']].filter(([k]) => l[k]).map(([k, t]) => [`leave.${i}.${k}`, `${l.label}, ${t}`]));
  const row = it => {
    const cur = { ...it, ...(ctx.cur.ov.items[it.id] ?? {}) }, orig = raw.items?.find(x => x.id === it.id), save = patch => { ctx.edit(setItem(ctx.cur.ov, it.id, patch, orig)); refresh(); };
    const side = h('select', { 'aria-label': `Colonna di ${cur.desc}`, onchange: () => save({ side: side.value }) }, [['comp', 'Competenza'], ['tratt', 'Trattenuta'], ['info', 'Fuori dai totali']].map(([v, t]) => h('option', { value: v, selected: cur.side === v }, t)));
    const known = cats.filter(([, c]) => c.side !== 'info' || true), cat = h('select', { 'aria-label': `Tipo di ${cur.desc}`, onchange: () => { const c = ctx.api.CATEGORIES?.[cat.value]; save({ cat: cat.value, group: c?.group === 'info' ? cur.group : c?.group ?? cat.value }); } }, known.length ? known.map(([k, c]) => h('option', { value: k, selected: k === cur.cat }, `${c.label}`)) : Object.entries(GROUP_LABEL).map(([k, t]) => h('option', { value: k, selected: k === cur.group }, t)));
    const desc = orig ? h('span', { text: cur.desc }) : h('input', { type: 'text', value: cur.desc, 'aria-label': 'Descrizione', onchange: ev => save({ desc: ev.target.value.trim() || 'Voce aggiunta' }) });
    const tr = h('tr', null, h('th', { scope: 'row', 'data-l': 'Voce' }, desc), h('td', { 'data-l': 'Colonna' }, side), h('td', { 'data-l': 'Tipo' }, cat), h('td.r', { 'data-l': 'Importo' }, numInput(cur.amount, `Importo di ${cur.desc}`, v => v !== null && save({ amount: v }))), h('td.r', null, h('button.quiet', { type: 'button', 'aria-label': `Togli ${cur.desc}`, onclick: () => { save({ removed: true }); tr.remove(); const t = tb.querySelector('button'); (t ?? addBtn).focus(); } }, 'Togli')));
    return tr;
  };
  const reset = h('button.quiet', { type: 'button', onclick: () => { ctx.edit(emptyOverrides()); renderEdit(ctx, root); } }, 'Annulla tutte le correzioni');
  const addBtn = h('button.btn.ghost', { type: 'button', onclick: () => {
    const it = { id: `mano-${Date.now().toString(36)}`, code: '', desc: 'Voce aggiunta', qty: null, unit: null, base: null, amount: 0, side: 'comp', cat: 'competenze.varie', group: 'altro' };
    ctx.edit(addItem(ctx.cur.ov, it)); const r = row(it); tb.append(r); r.querySelector('input').focus(); r.querySelector('input').select(); refresh();
  } }, 'Aggiungi una voce');
  for (const it of p.items ?? []) tb.append(row(it));
  refresh();
  clear(root).append(band('Correggi i dati', `${periodLabel(p)}. Quello che cambi qui aggiorna subito il report e resta segnato come corretto a mano.`), h('div.edit-bar', null, h('div.wrap', null, status, h('div', null, reset, h('button.btn', { type: 'button', onclick: () => ctx.go('busta') }, 'Torna al report')))),
    h('div.wrap.sections', null, h('div.fields', null, [...FIELDS, ...(leave.length ? [['Ferie e permessi', leave]] : [])].map(([t, fs]) => h('fieldset', null, h('legend', { text: t }), fs.map(fieldRow)))),
      h('section.sec', null, h('header.sec-head', null, h('h2', { text: 'Le voci' }), h('p', { text: 'Cambia importo, colonna o tipo di una voce letta male. Per una trattenuta scrivi l\'importo positivo.' })), h('table.edit-items', null, h('thead', null, h('tr', null, ['Voce', 'Colonna', 'Tipo', 'Importo', ''].map((t, i) => h('th', { scope: 'col', class: i > 2 ? 'r' : '', text: t || undefined }, t ? null : h('span.sr', { text: 'Azioni' }))))), tb), addBtn)));
}
