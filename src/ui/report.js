// Report di un singolo cedolino.
import { h, clear, uid } from './dom.js';
import { eur, eur0, num2, qty, pct, unitLabel, plural, isNum, round2, periodLabel, periodShort } from './format.js';
import { donut, waterfall, ruler, lines, columns, releaseCharts } from './charts.js';
import { split, composition, itemsOf, sentence, overtime, travel, timeValue, brackets, val, GROUP_LABEL, COMP_ORDER, TRATT_ORDER } from './derive.js';
// Sotto 640px Quantità e Base spariscono: i colspan devono contare due colonne in meno.
const narrow = matchMedia('(max-width: 640px)'), span = n => narrow.matches ? n - 2 : n;
narrow.addEventListener('change', () => { for (const c of document.querySelectorAll('[data-span]')) c.colSpan = span(+c.dataset.span); });

export const SECTIONS = [['sintesi', 'Dove va'], ['cascata', 'Lordo e netto'], ['composizione', 'Il lordo'], ['tempo', 'Il tuo tempo'], ['imposte', 'Imposte'], ['contributi', 'Contributi'], ['straordinari', 'Straordinari'], ['trasferte', 'Trasferte'], ['ferie', 'Ferie'], ['tfr', 'TFR'], ['controlli', 'Controlli'], ['voci', 'Tutte le voci']];
const itemVal = i => ({ v: i.amount, how: i.manual ? 'manuale' : 'letto', ref: i.ref, letto: i.letto });
const sec = (id, title, intro, ...body) => h('section.sec', { id, 'aria-labelledby': `t-${id}` }, h('header.sec-head', null, h('h2', { id: `t-${id}`, text: title }), intro ? h('p', null, intro) : null), body);
const sumVal = (items, sign = 1) => ({ v: round2(sign * items.reduce((a, i) => a + i.amount, 0)), how: 'calcolato' });

/** Numero cliccabile: apre il cedolino nel punto letto o mostra la formula. */
export function numButton(ctx, v, label, o = {}) {
  if (!isNum(v?.v)) return h('span.missing', { text: 'non trovato' });
  const text = o.text ?? (o.fmt ?? eur)(v.v);
  return h('button.num', { type: 'button', class: o.class, 'aria-label': `${label}: ${text}. ${v.how === 'calcolato' ? 'Mostra il calcolo' : 'Mostra sul cedolino'}`, onclick: () => ctx.show({ label, val: v, ...o }) }, h('span.sens', { num: text }), v.how === 'manuale' ? h('span.hand', { text: 'corretto a mano' }) : null);
}
const itemButton = (ctx, i, o = {}) => numButton(ctx, itemVal(i), i.desc, { item: i, ...o });
const groupButton = (ctx, items, label, v) => (items.length === 1 && Math.abs(items[0].amount - v) < .005 ? itemButton(ctx, items[0]) : numButton(ctx, { v, how: 'calcolato', formula: items.length ? null : undefined }, label, { why: items.length ? 'Somma delle voci qui sotto. Scegline una per vederla sul cedolino.' : 'Differenza tra il totale e le voci riconosciute.', parts: items.map(i => ({ label: i.desc, val: itemVal(i), item: i })) }));

function ledger(rows) {
  return h('dl.ledger', null, rows.filter(Boolean).map(r => h('div', { class: r.total ? 'total' : r.sub ? 'sub' : '' }, h('dt', null, r.color ? h('i', { class: 'sw ' + r.color }) : null, h('span', null, r.label, r.note ? h('small', { text: r.note }) : null)), h('dd', null, r.op ? h('span.op', { text: r.op }) : null, r.value))));
}

// Avvisi del motore che ripetono un controllo già mostrato: si tiene il controllo.
const flags = (ctx, p) => { const bad = (p.checks ?? []).filter(c => c.level !== 'ok'); return { bad, extra: ctx.insights.filter(i => !bad.some(c => i.body?.startsWith(c.title))) }; };
function hero(ctx, p) {
  const t = p.totals, fl = flags(ctx, p), warns = fl.bad.filter(c => c.level === 'warn').length + fl.extra.filter(i => i.tone === 'warn').length;
  const line = isNum(val(t.competenze)) && isNum(val(t.trattenute)) ? h('p.window-sum', null, numButton(ctx, t.competenze, 'Totale competenze', { path: 'totals.competenze' }), ...(val(t.trattenute) < 0 ? [' di competenze, con trattenute a tuo favore per ', numButton(ctx, t.trattenute, 'Totale trattenute', { path: 'totals.trattenute' })] : [' di competenze meno ', numButton(ctx, t.trattenute, 'Totale trattenute', { path: 'totals.trattenute' }), ' di trattenute'])) : null;
  const who = [p.person?.nome?.v, p.person?.qualifica?.v, p.person?.livello?.v && `livello ${p.person.livello.v}`].filter(Boolean);
  return h('div.hero.wrap', null,
    h('div.window', null,
      h('div.window-head', null, h('p.window-co.sens', { text: p.company?.nome?.v ?? 'Azienda non trovata' }), who.length ? h('p.window-who', null, who.map((w, i) => [i ? ', ' : '', h('span', { class: 'sens', text: w })])) : null),
      h('h1', null, h('span.window-label', { text: `Netto, ${periodLabel(p).toLowerCase()}` }), isNum(val(t.netto)) ? numButton(ctx, t.netto, 'Netto in busta', { path: 'totals.netto', class: 'giant' }) : h('button.giant.num', { type: 'button', onclick: () => ctx.go('correggi') }, 'Da completare')),
      line),
    h('div.say', null, h('p.sentence', null, sentence(p).map(x => (typeof x === 'string' ? x : h('b.sens', { text: x.n })))),
      warns ? h('p', null, h('a.attention', { href: '#controlli' }, warns === 1 ? 'Una cosa da controllare' : `${warns} cose da controllare`)) : h('p.fine', { text: (p.checks ?? []).some(c => c.level === 'ok') ? 'I totali del cedolino tornano.' : '' })));
}

function sintesi(ctx, p) {
  const sp = split(p);
  if (!sp) return null;
  const per100 = v => Math.round(v / sp.whole * 1000) / 10, of = k => k === 'netto' ? null : k === 'ignoto' ? [] : itemsOf(p, k === 'altro' ? 'trattenute' : k, 'tratt');
  // Se le voci superano il totale le percentuali sarebbero false: niente grafico finché non si corregge.
  if (sp.over) return sec('sintesi', 'Dove finisce ogni euro', null, h('p', null, 'Le trattenute riconosciute superano il totale di ', h('b.sens', { text: eur(sp.over) }), ': finché i conti non tornano un grafico mostrerebbe proporzioni sbagliate.'), h('p', null, h('button.btn', { type: 'button', onclick: () => ctx.go('correggi') }, 'Correggi i dati')));
  const rim = sp.back.length > 0;
  return sec('sintesi', 'Dove finisce ogni euro', null,
    h('div.duo.duo-a', null,
      donut({ segs: sp.segs, whole: sp.whole, big: eur0(rim ? sp.whole : sp.gross), small: rim ? 'con i rimborsi' : 'competenze', label: `Dove finiscono ${eur(sp.gross)} di competenze: ${sp.segs.map(x => `${x.label} ${pct(x.value / sp.whole)}`).join(', ')}` }),
      h('div', null, h('table.per100', null, h('caption', { text: rim ? 'Su 100 euro, rimborsi compresi' : 'Su 100 euro di competenze' }),
        h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Dove' }), h('th.r', { scope: 'col', text: 'Su 100 €' }), h('th.r', { scope: 'col', text: 'Nel mese' }))),
        h('tbody', null, sp.segs.map(x => h('tr', null, h('th', { scope: 'row' }, h('i', { class: 'sw ' + x.color }), x.label), h('td.r.strong.sens-n', { num: num2(per100(x.value)).replace(/0$/, '') + '\u00a0€' }), h('td.r', null, x.key === 'netto' ? numButton(ctx, p.totals.netto, 'Netto in busta', { path: 'totals.netto' }) : groupButton(ctx, of(x.key), x.label, x.value)))))),
      sp.back.length ? h('p.note', null, sp.back.map(b => [`${b.label}: questo mese il saldo è a tuo favore, `, h('span.sens', { text: eur(-b.value) }), ' ti sono stati restituiti. Per questo la somma supera le competenze.'])) : null)));
}

function cascata(ctx, p) {
  const sp = split(p);
  if (!sp) return null;
  const rows = [{ label: 'Competenze', value: sp.gross, kind: 'total', color: 'c-lordo' }];
  const t = p.buckets.tratt ?? {};
  for (const x of sp.segs.slice(1)) {
    if (x.key === 'imposte' && isNum(p.buckets.irpef) && isNum(p.buckets.addizionali) && p.buckets.addizionali > 0 && Math.abs(p.buckets.irpef + p.buckets.addizionali + (p.buckets.sostitutiva || 0) - x.value) < .02 && p.buckets.irpef > 0) {
      rows.push({ label: 'IRPEF', value: -p.buckets.irpef, color: 'c-imposte' }, { label: 'Addizionali', value: -p.buckets.addizionali, color: 'c-imposte' });
      if (p.buckets.sostitutiva > 0) rows.push({ label: 'Imposta sostitutiva', value: -p.buckets.sostitutiva, color: 'c-imposte' });
    } else rows.push({ label: x.label, value: -x.value, color: x.color });
  }
  for (const b of sp.back) rows.push({ label: `${b.label} restituite`, value: -b.value, color: 'c-altro' });
  if (sp.over) rows.push({ label: 'Non spiegato', value: sp.over, color: 'c-altro' });
  if (sp.rounding >= .5) rows.push({ label: 'Arrotondamento', value: sp.rounding, color: 'c-altro' });
  rows.push({ label: 'Netto', value: sp.net, kind: 'total', color: 'c-netto' });
  return sec('cascata', 'Dal lordo al netto', `Si parte da tutte le competenze del mese. Ogni gradino è una trattenuta, l'ultima colonna è quello che ricevi.`, waterfall({ rows: rows.map(r => ({ kind: 'delta', ...r })), label: `Cascata da ${eur(sp.gross)} di competenze a ${eur(sp.net)} netti` }));
}

function composizione(ctx, p) {
  const parts = composition(p);
  if (parts.length < 2) return null;
  const pos = parts.filter(x => x.value > 0), tot = pos.reduce((a, x) => a + x.value, 0), segs = [];
  const other = pos.filter(x => x.color === 'c-altro');
  for (const x of pos) if (x.color !== 'c-altro' && x.key !== 'trasferte') segs.push(x);
  if (other.length) segs.push({ key: 'altro', label: other.length === 1 ? other[0].label : 'Altre voci', value: round2(other.reduce((a, x) => a + x.value, 0)), color: 'c-altro' });
  segs.push(...pos.filter(x => x.key === 'trasferte'));
  const max = Math.max(...pos.map(x => x.value)), ranked = [...parts].sort((a, b) => b.value - a.value);
  const text = pos.length > 1 ? `La paga ordinaria pesa ${pct((p.buckets.comp?.base ?? 0) / tot, 0)} del lordo. Il resto dipende dal mese: ore in più, giorni fuori sede, premi.` : null;
  return sec('composizione', 'Da che cosa è fatto il lordo', (p.buckets.comp?.base ?? 0) > 0 ? text : null,
    h('div.duo.duo-b', null,
      h('ul.ranked', null, ranked.map(x => h('li', null, h('div.ranked-row', null, h('span', { text: x.label }), h('span.ranked-n', null, h('span.muted', { text: pct(x.value / tot, 0) }), x.key === 'ignoto' ? h('span.sens', { text: eur(x.value) }) : groupButton(ctx, itemsOf(p, x.key, 'comp'), x.label, x.value))), h('div.track', { 'aria-hidden': 'true' }, h('i', { class: 'fill ' + x.color, style: { width: Math.max(0, x.value / max * 100) + '%' } }))))),
      segs.length > 1 ? donut({ segs, whole: tot, big: eur0(tot), small: Math.abs(tot - (val(p.totals.competenze) ?? tot)) > 1 ? 'voci sommate' : 'competenze', label: `Composizione delle competenze: ${segs.map(x => `${x.label} ${pct(x.value / tot)}`).join(', ')}` }) : null));
}

function tempo(ctx, p) {
  const t = timeValue(p);
  if (!t) return null;
  const m = t.month, day = m ? Array.from({ length: m.days }, (_, i) => {
    const inps = Math.max(0, Math.min(1, m.inps - i)), tax = Math.max(0, Math.min(1, m.inps + m.tax - i)) - inps, a = inps * 100, b = (inps + tax) * 100;
    return h('span.day', { class: i + 1 === m.free ? 'free' : '', style: { color: b > 50 ? '#1a1814' : 'inherit', background: a || b ? `linear-gradient(90deg, var(--inps) ${a}%, var(--tax) ${a}% ${b}%, var(--day) ${b}%)` : 'var(--day)' } }, h('b', { text: i + 1 }));
  }) : [];
  return h('div.field', { id: 'tempo' }, h('section.sec.wrap', { 'aria-labelledby': 't-tempo' }, h('header.sec-head', null, h('h2', { id: 't-tempo', text: 'Quanto vale il tuo tempo' })),
    h('div.time', null,
      t.ore ? h('div', null, h('p.lead-n', null, numButton(ctx, { v: t.perHour, how: 'calcolato', formula: t.formula }, 'Netto per ora pagata')), h('p', null, `netti per ogni ora pagata: ${qty(t.ore)} ore nel mese, ferie e straordinari compresi, senza contare i rimborsi esenti.`), h('p.muted', null, 'Prima delle trattenute sono ', h('span.sens', { text: eur(t.grossHour) }), '.'))
        : t.giorni ? h('div', null, h('p.lead-n', null, numButton(ctx, { v: t.perDay, how: 'calcolato', formula: t.formula }, 'Netto per giorno pagato')), h('p', null, `netti per ogni giorno pagato: ${qty(t.giorni)} giorni nel mese, senza contare i rimborsi esenti. Le ore non sono stampate, quindi non calcolo la paga oraria.`), h('p.muted', null, 'Prima delle trattenute sono ', h('span.sens', { text: eur(t.grossDay) }), '.'))
          : h('p', { text: 'Ore e giorni lavorati non sono presenti nel cedolino, quindi non calcolo quanto vale un\'ora.' }),
      m ? h('div.time-month', null, h('p.lead-n', null, numButton(ctx, { v: m.free, how: 'calcolato', formula: m.formula }, 'Giorno in cui finisci di lavorare per tasse e contributi', { text: `Il ${m.free}`, fmt: v => `Il ${v}` })), h('p', { text: `del mese inizi a lavorare per te. Prima, contributi e imposte si prendono ${pct(m.share)} di quello che guadagni.` })) : null,
      m ? h('figure.cal', null, h('div.cal-grid', { role: 'img', 'aria-label': `Calendario del mese: ${qty(Math.round(m.inps * 10) / 10)} giorni per i contributi, ${qty(Math.round(m.tax * 10) / 10)} per le imposte, gli altri per te` }, ['L', 'M', 'M', 'G', 'V', 'S', 'D'].map(d => h('span.wd', { text: d })), Array.from({ length: m.first }, () => h('span')), day), h('ul.legend', null, h('li', null, h('i.sw.c-contributi'), 'Contributi'), h('li', null, h('i.sw.c-imposte'), 'Imposte'), h('li', null, h('i.sw.c-day'), 'Per te'))) : null)));
}

function imposte(ctx, p) {
  const b = p.bases ?? {}, tr = p.buckets?.tratt?.imposte, its = itemsOf(p, 'imposte', 'tratt');
  if (!isNum(tr) && !isNum(val(b.irpefLorda))) return null;
  const add = its.filter(i => /addizional/.test(i.cat)), sost = its.filter(i => /sostitutiva/.test(i.cat)), irpef = its.filter(i => !add.includes(i) && !sost.includes(i));
  const N = (v, l, path) => numButton(ctx, v, l, { path });
  const rows = [
    isNum(val(b.fiscale)) && { label: 'Imponibile fiscale', note: 'la parte di lordo su cui si calcola l\'IRPEF', value: N(b.fiscale, 'Imponibile fiscale', 'bases.fiscale') },
    isNum(val(b.irpefLorda)) && { label: 'IRPEF lorda', value: N(b.irpefLorda, 'IRPEF lorda', 'bases.irpefLorda') },
    isNum(val(b.detrazioni)) && { label: 'Detrazioni', note: 'sconti sull\'imposta, per esempio per lavoro dipendente', op: '−', value: N(b.detrazioni, 'Detrazioni', 'bases.detrazioni') },
    isNum(val(b.irpefNetta)) ? { label: 'IRPEF netta', total: true, value: N(b.irpefNetta, 'IRPEF netta', 'bases.irpefNetta') } : irpef.length && { label: 'IRPEF trattenuta', total: true, value: groupButton(ctx, irpef, 'IRPEF trattenuta', round2(irpef.reduce((a, i) => a + i.amount, 0))) },
    ...(isNum(val(b.irpefNetta)) ? irpef.filter(i => Math.abs(i.amount - b.irpefNetta.v) > .005) : []).map(i => ({ label: i.desc, op: i.amount < 0 ? '' : '+', value: itemButton(ctx, i) })),
    ...add.map(i => ({ label: i.desc, op: '+', value: itemButton(ctx, i) })), ...sost.map(i => ({ label: i.desc, op: '+', value: itemButton(ctx, i) })),
    isNum(tr) && { label: 'Imposte del mese', total: true, value: groupButton(ctx, its, 'Imposte del mese', tr) }];
  const sost0 = isNum(p.bases?.fiscale?.v) && p.bases.fiscale.v > 0;
  let side = null;
  if (sost0) {
    const holder = h('div'), sel = h('select', { id: uid('mens'), onchange: () => draw() }, [12, 13, 14].map(n => h('option', { value: n, selected: n === ctx.months }, `${n} mensilità`)));
    const more = y => {
      const base = val(p.bases?.inps), c = p.buckets?.tratt?.contributi; let m = null;
      try { m = ctx.api.marginalRate?.({ year: p.period?.year, imponibile: y, inpsRate: base > 0 && c > 0 && c / base < .13 ? c / base : .0919 }); } catch { /* non calcolabile */ }
      return isNum(m?.effettiva) && m.effettiva > 0 && m.effettiva < 1 ? h('p.sens-n', null, 'Di 100 euro lordi in più ne resterebbero circa ', h('strong', { text: `${Math.round((1 - m.effettiva) * 100)} €` }), ', dopo contributi, IRPEF e detrazioni che si riducono. Addizionali escluse.') : '';
    };
    const draw = () => {
      ctx.months = Number(sel.value);
      let par = null; try { par = ctx.api.paramsFor?.(p.period?.year); } catch { /* anno assente */ }
      const br = brackets(p.period?.year, par), y = p.bases.fiscale.v * ctx.months, rate = br.find(([to]) => y <= to)[1], i = br.findIndex(([to]) => y <= to), room = br[i][0] - y;
      clear(holder).append(ruler({ brackets: br, value: y, label: `Scaglioni IRPEF: con circa ${eur0(y)} l'anno sei nello scaglione al ${pct(rate)}` }),
        h('p.sens-n', null, 'L\'ultima fetta del tuo reddito paga il ', h('strong', { text: pct(rate) }), room !== Infinity ? [' e mancano circa ', h('span.sens', { text: eur0(Math.round(room / 100) * 100) }), ' allo scaglione successivo.'] : '.', ' Le fette sotto pagano le aliquote più basse.'), more(y));
    };
    draw();
    side = h('div', null, h('h3', null, 'Il tuo scaglione ', h('span.tagx', { text: 'stima' })), h('p.with-select', null, h('label', { for: sel.id }, 'Imponibile di questo mese per'), sel), holder);
  }
  return sec('imposte', 'Imposte', null, h('div', { class: side ? 'duo' : '' }, ledger(rows), side));
}

function contributi(ctx, p) {
  const its = itemsOf(p, 'contributi', 'tratt'), tot = p.buckets?.tratt?.contributi, base = val(p.bases?.inps);
  const pens = itemsOf(p, 'previdenza', 'tratt');
  // Per colf e dipendenti pubblici le regole del datore sono altre: nessuna stima. I bonus fiscali sono dello Stato, non un costo.
  const has = re => (p.items ?? []).some(i => re.test(i.cat)), special = has(/^contributi\.(domestico|pubblico)$/);
  const apprendista = /apprend/i.test(p.person?.qualifica?.v ?? '') || (p.items ?? []).some(i => /apprend/i.test(i.desc) || (i.cat === 'contributi.ivs' && i.unit === '%' && i.qty === 5.84));
  let cost = null; try { cost = isNum(val(p.totals.competenze)) && !special ? ctx.api.employerCost?.({ competenze: round2(p.totals.competenze.v - (p.buckets?.trasferteEsenti || 0) - (p.buckets?.comp?.crediti || 0)), base, tfr: val(p.tfr?.quota), apprendista }) : null; } catch { /* stima non disponibile */ }
  const costTot = isNum(cost) ? cost : cost?.totale ?? cost?.total ?? cost?.v;
  if (!its.length && !isNum(costTot)) return null;
  const hyp = [cost?.ipotesi ?? cost?.note ?? cost?.assumptions ?? []].flat().filter(x => typeof x === 'string');
  return sec('contributi', 'Contributi', null, h('div.duo.split', null,
    its.length ? h('div', null, h('h3', { text: 'Quelli che paghi tu' }), isNum(base) && tot > 0 ? h('p', null, `Sono il ${pct(tot / base, 2)} dell'imponibile INPS e finanziano soprattutto la tua pensione pubblica.`) : null,
      ledger([isNum(base) && { label: 'Imponibile INPS', value: numButton(ctx, p.bases.inps, 'Imponibile INPS', { path: 'bases.inps' }) }, ...its.map(i => ({ label: i.desc, value: itemButton(ctx, i) })), its.length > 1 && { label: 'Contributi INPS del mese', total: true, value: groupButton(ctx, its, 'Contributi INPS del mese', tot) }, ...pens.map(i => ({ label: i.desc, note: 'previdenza complementare', value: itemButton(ctx, i) }))])) : null,
    isNum(costTot) ? h('div', null, h('h3', null, 'Quanto costi all\'azienda ', h('span.tagx', { text: 'stima' })), h('p.mid-n', null, numButton(ctx, { v: costTot, how: 'calcolato', formula: cost.formula ?? hyp.join('. ') }, 'Costo azienda stimato', { why: 'Il costo per l\'azienda non è stampato sul cedolino. È una stima con queste ipotesi:', text: `circa ${eur0(costTot)}` })), h('p', null, 'Competenze senza rimborsi esenti e bonus fiscali, contributi a carico dell\'azienda e quota TFR del mese.', isNum(cost?.min) && isNum(cost?.max) ? [' Intervallo ragionevole: da ', h('b.sens', { text: eur0(cost.min) }), ' a ', h('b.sens', { text: eur0(cost.max) }), '.'] : null), hyp.length ? h('ul.plain', null, hyp.map(x => h('li', { text: x }))) : null) : null));
}

function extra(ctx, p) {
  const o = overtime(p), t = travel(p), none = x => h('p.muted', { text: `Non presenti nel cedolino di ${periodLabel(p).toLowerCase()}.${x}` });
  const max = o ? Math.max(...o.items.map(i => i.amount), 1) : 1;
  const A = h('section', { id: 'straordinari', 'aria-labelledby': 't-straordinari' }, h('h2', { id: 't-straordinari', text: 'Straordinari' }), !o ? none('') : [
    h('p.mid-n', null, groupButton(ctx, o.items, 'Straordinari', o.euro)),
    h('p.sens-n', null, o.ore !== null ? `${o.parziali ? 'Almeno ' : ''}${plural(o.ore, 'ora', 'ore')} in più${o.rate ? `, pagate in media ${eur(o.rate)} lordi l'una.` : '.'}${o.items.some(i => i.unit === 'ore' && isNum(i.qty)) && round2(o.rate * o.ore) < o.euro - 1 ? ' Il resto sono maggiorazioni su ore già pagate.' : ''}` : 'Il numero di ore non è presente nel cedolino.'),
    h('ul.ranked.tight', null, o.items.map(i => h('li', null, h('div.ranked-row', null, h('span', null, i.desc, h('small', { text: isNum(i.qty) ? unitLabel(i.qty, i.unit) + (isNum(i.base) && i.unit === 'ore' ? ` a ${eur(i.base)}` : '') : '', class: 'sens-n' })), itemButton(ctx, i)), h('div.track', { 'aria-hidden': 'true' }, h('i.fill.c-straordinari', { style: { width: Math.max(0, i.amount / max * 100) + '%' } })))))]);
  const year = ctx.list.map(e => e.p).filter(x => x.period?.kind === 'mensile' && x.period.year === p.period?.year && ctx.api.samePerson(x, p));
  if (o?.ore > 0 && year.length > 2) A.append(h('div.others', null, h('h3', { text: `Le ore nel ${p.period.year}` }), columns({ height: 190, rows: year.map(x => ({ label: periodLabel(x), short: periodShort(x).slice(0, 3), ore: x === p ? null : x.buckets?.straordinariOre ?? null, qui: x === p ? o.ore : null })), series: [{ key: 'ore', label: 'Ore', color: 'c-altro' }, { key: 'qui', label: 'Ore', color: 'c-straordinari' }], format: v => qty(Math.round(v * 10) / 10), unit: v => `${qty(v)} ore`, label: 'Ore di straordinario nei mesi caricati' })));
  const tt = t ? t.esenti + t.imponibili : 0;
  const B = h('section', { id: 'trasferte', 'aria-labelledby': 't-trasferte' }, h('h2', { id: 't-trasferte', text: 'Trasferte' }), !t ? none('') : [
    h('p.mid-n', null, groupButton(ctx, t.items, 'Trasferte e rimborsi', t.totale)),
    h('p', { text: [t.giorni !== null ? `${plural(t.giorni, 'giorno', 'giorni')} fuori sede` : null, t.km ? `${qty(t.km)} km rimborsati` : null].filter(Boolean).join(' e ') + (t.giorni !== null || t.km ? '.' : 'Giorni e chilometri non presenti nel cedolino.') }),
    tt > 0 ? [h('div.splitbar', { role: 'img', 'aria-label': `Esente ${eur(t.esenti)}, tassato ${eur(t.imponibili)}` }, t.esenti > 0 ? h('i.fill.c-trasferte', { style: { flex: t.esenti } }) : null, t.imponibili > 0 ? h('i.fill.c-altro', { style: { flex: t.imponibili } }) : null), h('div.split-l', null, h('p', null, h('i.sw.c-trasferte'), 'Esente ', h('b.sens', { text: eur(t.esenti) })), h('p', null, h('i.sw.c-altro'), 'Tassato ', h('b.sens', { text: eur(t.imponibili) }))), h('p.muted', { text: 'La parte esente arriva intera: niente contributi e niente IRPEF.' })] : null,
    h('ul.ranked.tight', null, t.items.map(i => h('li', null, h('div.ranked-row', null, h('span', null, i.desc, h('small', { text: isNum(i.qty) ? unitLabel(i.qty, i.unit) + (!i.unit && /rimborso_km/.test(i.cat) ? '\u00a0km' : '') + (isNum(i.base) ? ` a ${eur(i.base)}` : '') : '', class: 'sens-n' })), itemButton(ctx, i)))))]);
  return h('div.sec.duo.split.twosec', null, A, B);
}

function ferie(ctx, p) {
  const L = (p.leave ?? []).filter(l => [l.prev, l.accrued, l.used, l.balance].some(x => isNum(val(x))));
  if (!L.length) return sec('ferie', 'Ferie e permessi', 'Non presente nel cedolino.');
  return sec('ferie', 'Ferie e permessi', 'Ogni barra è tutto quello che avevi a disposizione: residuo degli anni prima più maturato. La parte piena è già usata.', h('div.leaves', null, L.map(l => {
    const idx = p.leave.indexOf(l), u = l.unit === 'giorni' ? 'giorni' : l.unit === 'ore' ? 'ore' : '', f = v => (u ? unitLabel(v, l.unit) : qty(v)), N = (k, name) => (isNum(val(l[k])) ? numButton(ctx, l[k], `${l.label}, ${name}`, { path: `leave.${idx}.${k}`, fmt: f, text: qty(l[k].v) }) : h('span.missing', { text: 'non trovato' }));
    const have = (val(l.prev) ?? 0) + (val(l.accrued) ?? 0), used = val(l.used), ok = have > 0 && isNum(used) && used >= 0;
    const bal = val(l.balance);
    return h('div.leave', null, h('h3', { text: l.label }), h('div.leave-main', null,
      h('p.leave-n', null, isNum(bal) ? [numButton(ctx, l.balance, `${l.label}, saldo`, { path: `leave.${idx}.balance`, fmt: f, text: f(bal) }), h('span.muted', { text: bal < 0 ? ' usati in anticipo' : l.unit === 'ore' && bal >= 8 ? ` ancora da usare, circa ${plural(Math.round(bal / 8 * 2) / 2, 'giorno', 'giorni')} da 8 ore` : ' ancora da usare' })] : h('span.muted', { text: 'Saldo non presente nel cedolino' })),
      ok ? h('div.meter', { role: 'img', 'aria-label': `Usati ${f(used)} su ${f(have)}` }, h('i', { style: { width: Math.min(100, used / have * 100) + '%' } })) : null,
      h('p.leave-parts', null, h('span', null, 'Residuo prima ', N('prev', 'residuo')), h('span', null, 'Maturato ', N('accrued', 'maturato')), h('span', null, 'Usato ', N('used', 'usato')))));
  })));
}

function tfr(ctx, p) {
  const t = p.tfr ?? {}, q = val(t.quota), f = val(t.fondo), a = val(t.aFondo);
  if (![q, f, a, val(t.utile), val(t.quotaAnno)].some(isNum)) return null;
  const N = (k, l) => numButton(ctx, t[k], l, { path: `tfr.${k}` });
  const left = ledger([isNum(q) && { label: 'Quota di questo mese', value: N('quota', 'Quota TFR del mese') }, isNum(val(t.quotaAnno)) && { label: 'Maturato quest\'anno', value: N('quotaAnno', 'TFR maturato nell\'anno') }, isNum(f) && { label: 'Fondo al 31 dicembre', note: 'accantonato negli anni prima', value: N('fondo', 'Fondo TFR al 31 dicembre') }, isNum(val(t.rivalutazione)) && t.rivalutazione.v !== val(t.utile) && { label: 'Rivalutazione', value: N('rivalutazione', 'Rivalutazione TFR') }, isNum(val(t.utile)) && { label: 'Retribuzione utile', note: 'la base da cui nasce la quota: divisa per 13,5', value: N('utile', 'Retribuzione utile al TFR') }, isNum(a) && { label: 'Versato al fondo pensione', value: N('aFondo', 'TFR versato al fondo pensione') }]);
  let right = null;
  const gone = a > 0, intro = gone ? `Le nuove quote vanno a un fondo pensione: quanto diventeranno dipende dai suoi rendimenti, quindi non le proietto.${f > 0 ? ' La parte già accantonata in azienda continua a rivalutarsi.' : ''}` : null;
  if ((gone ? f > 0 : isNum(q) && q > 0) && ctx.api.projectTfr) {
    const st = ctx.tfr, box = h('div'), out = h('p.projection');
    const quota = gone ? 0 : round2(q * 13), field = (key, label, min, max, stp, suffix) => { const id = uid('tfr'), r = h('input', { type: 'range', id, min, max, step: stp, value: st[key], oninput: () => { st[key] = Number(r.value); o.textContent = qty(st[key]) + suffix; draw(); } }), o = h('output', { for: id, text: qty(st[key]) + suffix }); return h('div.slider', null, h('label', { for: id }, label), o, r); };
    const draw = () => {
      let rows; try { rows = ctx.api.projectTfr({ fondo: f ?? 0, quotaAnnua: quota, anni: st.anni, inflazione: st.inflazione / 100 }); } catch { rows = null; }
      if (!rows?.length) { clear(box); return; }
      const y0 = p.period?.year ?? 0, from = rows[0].anno === 0 || rows[0].anno > 1000 ? 0 : 1;
      const data = rows.map((r, i) => ({ label: `Tra ${i + from} ${i + from === 1 ? 'anno' : 'anni'}`, short: String(r.anno > 1000 ? r.anno : y0 + (r.anno ?? i)), saldo: r.saldo }));
      if (from) data.unshift({ label: 'Oggi', short: String(y0), saldo: f ?? 0 }); else data[0].label = 'Oggi';
      releaseCharts(box); clear(box).append(lines({ rows: data, series: [{ key: 'saldo', label: 'TFR lordo', color: 'c-netto', area: true }], zero: true, height: 230, label: `Proiezione del TFR lordo in ${st.anni} anni` }));
      clear(out).append('Tra ', String(st.anni), st.anni === 1 ? ' anno' : ' anni', ' sarebbero circa ', h('b.sens', { text: eur0(data.at(-1).saldo) }), ' lordi.');
    };
    draw();
    right = h('div', null, h('h3', null, gone ? 'La parte rimasta in azienda ' : 'Come può crescere ', h('span.tagx', { text: 'stima' })), out, box, h('div.sliders', null, field('anni', 'Anni', 1, 40, 1, ''), field('inflazione', 'Inflazione annua', 0, 8, .5, '%')), h('p.muted', { text: `Ipotesi: ${gone ? 'nessuna nuova quota, somma attuale rivalutata' : '13 quote l\'anno come questa, sempre uguali, rivalutate'} ogni anno dell'1,5% più il 75% dell'inflazione, meno il 17% di imposta sulla rivalutazione. La tassazione alla liquidazione non è compresa.${isNum(f) || gone ? '' : ' Il fondo accumulato non è nel cedolino, quindi parto da zero.'}` }));
  }
  return sec('tfr', 'TFR, la tua liquidazione', intro, h('div', { class: right ? 'duo' : '' }, left, right));
}

function controlli(ctx, p) {
  const warnFirst = x => ({ warn: 0, info: 1, good: 2, ok: 2 }[x] ?? 1);
  const ck = [...(p.checks ?? [])], { bad, extra: ins } = flags(ctx, p), ok = ck.filter(c => c.level === 'ok');
  const all = [...bad.map(c => ({ tone: c.level, title: c.title, body: c.detail })), ...ins.filter(i => i.tone !== 'good')].sort((a, b) => warnFirst(a.tone) - warnFirst(b.tone));
  ok.push(...ctx.insights.filter(i => i.tone === 'good').map(i => ({ title: i.title, detail: i.body, ref: i.ref })));
  const cut = Math.max(5, all.filter(i => i.tone === 'warn').length), flag = i => h('li', { class: i.tone === 'warn' ? 'warn' : '' }, h('h3', null, i.tone === 'warn' ? h('span.mark-warn', { text: 'Attenzione ' }) : null, h('span', { class: /\d/.test(i.title) ? 'sens-n' : '', text: i.title })), h('div', null, h('p.sens-n', { text: i.body }), i.rule ? h('p.muted', { text: i.rule }) : null, i.ref ? h('button.quiet', { type: 'button', onclick: () => ctx.show({ label: i.title, val: { how: 'letto', ref: i.ref }, text: '' }) }, 'Fammelo vedere') : null));
  return sec('controlli', 'Cose da controllare', all.length ? null : 'Nessuna segnalazione per questo mese.',
    h('ul.flags', null, all.slice(0, cut).map(flag)),
    all.length > cut ? h('details.passed', null, h('summary', { text: `Altre ${all.length - cut} osservazioni` }), h('ul.flags', null, all.slice(cut).map(flag))) : null,
    ok.length ? h('details.passed', null, h('summary', { text: `${ok.length === 1 ? 'Un controllo superato' : `${ok.length} controlli superati`}` }), h('ul', null, ok.map(c => h('li', null, h('b', { class: /\d/.test(c.title) ? 'sens-n' : '', text: c.title }), ' ', h('span.sens-n', { text: c.detail }))))) : null);
}

function voci(ctx, p) {
  const q = h('input', { type: 'search', id: 'cerca-voci', placeholder: 'Per esempio: IRPEF', autocomplete: 'off' }), wrap = h('div'), count = h('p.muted', { role: 'status' });
  const groups = [...COMP_ORDER.map(g => ['comp', g]), ...TRATT_ORDER.map(g => ['tratt', g]), ['tratt', 'altro']], done = new Set(), body = [];
  const cell = raw => {
    const same = v => (isNum(v) && Math.abs(v - raw.amount) < .005 && !raw.unit ? null : v), i = { ...raw, unit: raw.unit ?? (/rimborso_km/.test(raw.cat) ? 'km' : null), qty: same(raw.qty), base: same(raw.base) };
    const id = uid('spiega'), ex = ctx.api.explain?.(i), info = ex ?? { term: i.desc, short: 'Voce non presente nel dizionario.', long: 'Chiedi al tuo ufficio paghe che cosa indica questa descrizione.' };
    const det = h('tr.explain', { id, hidden: true }, h('td', { colspan: span(5), 'data-span': 5 }, h('div', null, h('p', null, h('strong', { text: info.term }), '. ', info.short), info.long && info.long !== info.short ? h('p', { text: info.long }) : null, h('div.row-actions', null, i.ref ? h('button.quiet', { type: 'button', onclick: () => ctx.show({ label: i.desc, val: itemVal(i), item: i }) }, 'Fammelo vedere sul cedolino') : null, h('button.quiet', { type: 'button', onclick: () => ctx.go('correggi') }, 'Correggi')))));
    const btn = h('button.desc', { type: 'button', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => { const o = det.hidden; det.hidden = !o; btn.setAttribute('aria-expanded', o); } }, h('span', { text: i.desc }));
    const meta = [isNum(i.qty) ? unitLabel(i.qty, i.unit) : null, isNum(i.base) ? `base ${num2(i.base)}` : null].filter(Boolean).join(', ');
    const amt = () => itemButton(ctx, i, { text: num2(i.amount) });
    return { i, text: `${i.code ?? ''} ${i.desc} ${info.term} ${GROUP_LABEL[i.group] ?? ''}`.toLowerCase(), rows: [h('tr', null, h('th', { scope: 'row' }, btn, meta ? h('small.only-s.sens-n', { text: meta }) : null), h('td.r.hide-s', { num: isNum(i.qty) ? unitLabel(i.qty, i.unit) : '' }), h('td.r.hide-s.sens', { num: isNum(i.base) ? num2(i.base) : '' }), h('td.r', null, i.side === 'comp' ? amt() : i.side === 'info' ? h('span.info-n', null, amt()) : ''), h('td.r', null, i.side === 'tratt' ? amt() : '')), det] };
  };
  const push = (label, items, side) => {
    if (!items.length) return;
    items.forEach(i => done.add(i));
    const cells = items.map(cell), tot = side === 'info' ? null : items.reduce((a, i) => a + i.amount, 0), head = h('tr.grp', null, h('th', { scope: 'rowgroup', colspan: span(3), 'data-span': 3, text: label }), h('td.r.sens', { num: side === 'comp' && items.length > 1 ? num2(tot) : '' }), h('td.r.sens', { num: side === 'tratt' && items.length > 1 ? num2(tot) : '' }));
    body.push({ tb: h('tbody', null, head, cells.flatMap(c => c.rows)), cells });
  };
  for (const [side, g] of groups) push(GROUP_LABEL[g], itemsOf(p, g, side), side);
  push('Altre voci', (p.items ?? []).filter(i => i.side !== 'info' && !done.has(i)), 'comp');
  push(GROUP_LABEL.info, (p.items ?? []).filter(i => i.side === 'info'), 'info');
  if (!body.length) return sec('voci', 'Tutte le voci', 'Non ho riconosciuto singole voci in questo cedolino. Puoi aggiungerle a mano.', h('button.btn', { type: 'button', onclick: () => ctx.go('correggi') }, 'Aggiungi le voci'));
  const tot = k => (isNum(val(p.totals[k])) ? numButton(ctx, p.totals[k], `Totale ${k}`, { path: `totals.${k}`, text: num2(p.totals[k].v) }) : h('span.missing', { text: 'non trovato' }));
  wrap.append(h('table.items', null, h('caption.sr', { text: 'Voci del cedolino per gruppo' }), h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Voce' }), h('th.r.hide-s', { scope: 'col', text: 'Quantità' }), h('th.r.hide-s', { scope: 'col', text: 'Base' }), h('th.r', { scope: 'col', text: 'Competenze' }), h('th.r', { scope: 'col', text: 'Trattenute' }))), body.map(b => b.tb), h('tfoot', null, h('tr', null, h('th', { scope: 'row', text: 'Totali' }), h('td.hide-s'), h('td.hide-s'), h('td.r', null, tot('competenze')), h('td.r', null, tot('trattenute'))))));
  q.addEventListener('input', () => {
    const t = q.value.trim().toLowerCase(); let n = 0;
    for (const b of body) { let any = false; for (const c of b.cells) { const on = !t || c.text.includes(t); c.rows[0].hidden = !on; if (!on) { c.rows[1].hidden = true; c.rows[0].querySelector('.desc').setAttribute('aria-expanded', 'false'); } if (on) { n++; any = true; } } b.tb.hidden = !any; }
    wrap.querySelector('tfoot').hidden = Boolean(t);
    count.textContent = t ? (n ? `${n === 1 ? 'Una voce trovata' : `${n} voci trovate`}` : 'Nessuna voce trovata. Prova con una parola più corta.') : '';
  });
  return sec('voci', 'Tutte le voci', 'Tocca una voce per leggere che cosa significa, un importo per vederlo sul cedolino.', h('div.search', null, h('label', { for: 'cerca-voci' }, 'Cerca una voce'), q, count), wrap);
}

function notice(ctx, p) {
  const miss = [['competenze', 'totale competenze'], ['trattenute', 'totale trattenute'], ['netto', 'netto']].filter(([k]) => !isNum(val(p.totals?.[k]))).map(x => x[1]), low = isNum(p.confidence) && p.confidence < .7;
  const un = [p.buckets?.unexplainedComp, p.buckets?.unexplainedTratt].some(v => Math.abs(v ?? 0) > 1);
  if (!miss.length && !low && !(p.warnings ?? []).length && !un) return null;
  return h('div.notice.wrap', { role: 'note' }, h('div', null, h('strong', { text: miss.length ? `Non ho trovato: ${miss.join(', ')}.` : p.corrected ? 'I conti non tornano con le correzioni fatte.' : 'La lettura può essere incompleta.' }), ' ', [...new Set(p.warnings ?? [])].slice(0, 3).join(' ') || (un ? 'Alcuni importi non sono collegati a una voce. ' : '') + 'Controlla i numeri e correggi quelli sbagliati.'), h('button.btn', { type: 'button', onclick: () => ctx.go('correggi') }, 'Correggi i dati'));
}

export function monthTabs(ctx, view) {
  if (ctx.list.length < 2) return null;
  const people = ctx.api.groupPeople(ctx.list.map(e => e.p)), first = e => { const n = people.findIndex(g => g.list.includes(e.p)), w = (e.p.person?.nome?.v ?? '').split(/\s+/).filter(Boolean); return w.length ? w.at(-1) : `Persona ${n + 1}`; };
  const sameYear = new Set(ctx.list.map(e => e.p.period?.year)).size === 1;
  return h('nav.months', { 'aria-label': 'Cedolini aperti' }, h('ul', null, ctx.list.map(e => h('li', null, h('button', { type: 'button', 'aria-current': e.id === ctx.cur.id ? 'true' : null, onclick: () => ctx.select(e.id), 'aria-label': periodLabel(e.p) }, sameYear ? periodShort(e.p).replace(/ \d{4}$/, '') : periodShort(e.p), people.length > 1 ? h('small.sens-n', { text: first(e) }) : null)))));
}

export function renderReport(ctx, root) {
  releaseCharts(root);
  const p = ctx.cur.p, made = [sintesi, cascata, composizione, tempo, imposte, contributi, extra, ferie, tfr, controlli, voci].map(f => { try { return f(ctx, p); } catch (e) { console.error('sezione', f.name, e); return null; } }).filter(Boolean);
  const holder = h('div.sections', null, made.map(el => (el.classList.contains('field') ? el : h('div.wrap', null, el))));
  const have = SECTIONS.filter(([id]) => holder.querySelector('#' + id));
  clear(root).append(
    h('div.band', null, h('div.wrap.tabs-row', null, monthTabs(ctx)), hero(ctx, p)),
    h('nav.jump', { 'aria-label': 'Sezioni del report' }, h('ul.wrap', null, have.map(([id, t]) => h('li', null, h('a', { href: '#' + id }, t))))), notice(ctx, p) ?? '',
    h('div.wrap.tools', null, h('p.muted', { text: (ctx.cur.demo ? 'Questo è un esempio inventato. ' : '') + 'I numeri sottolineati si aprono sul cedolino, nel punto in cui li ho letti.' }), h('div', null, h('button.quiet', { type: 'button', onclick: () => ctx.go('correggi') }, 'Correggi i dati'), h('button.quiet', { type: 'button', onclick: ctx.exportAll }, 'Esporta'), h('button.quiet.print-btn', { type: 'button', onclick: () => print() }, 'Stampa'), h('button.quiet', { type: 'button', onclick: ctx.addFile }, 'Aggiungi una busta'))),
    holder);
}
