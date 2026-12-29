// «Fammelo vedere»: foglio laterale con la pagina originale e il punto esatto della lettura, oppure la formula.
import { h, s, $, clear } from './dom.js';
import { eur, num2, parseNum, isNum } from './format.js';

const dlg = () => $('#foglio');
let token = 0;

function svgPage(page, z) {
  return s('svg', { viewBox: `0 0 ${page.width} ${page.height}`, width: page.width * z, height: page.height * z, 'aria-hidden': 'true', class: 'page-svg' },
    s('rect', { width: page.width, height: page.height, fill: '#fff' }),
    (page.lines ?? []).map(l => { const [x1, y1, x2, y2] = Array.isArray(l) ? l : [l.x1, l.y1, l.x2, l.y2]; return s('line', { x1, y1, x2, y2, stroke: '#bbb', 'stroke-width': .6 }); }),
    page.tokens.map(t => s('text', { x: t.x, y: t.base, 'font-size': t.fs, textLength: Math.max(1, t.w), lengthAdjust: 'spacingAndGlyphs', fill: '#1a1814', text: t.text })));
}

async function draw(stage, src, ref, zoomed) {
  const my = ++token, page = src?.pages?.find(p => p.n === ref.page) ?? src?.pages?.[ref.page - 1];
  if (!page) { clear(stage).append(h('p.pad', { text: 'La pagina originale non è più disponibile.' })); return; }
  const fit = (stage.clientWidth - 2) / page.width, z = zoomed ? Math.max(fit * 1.9, 1.5) : fit;
  const mat = h('div.mat.sens', { style: { width: page.width * z + 'px', height: page.height * z + 'px' } });
  const pad = 4, box = h('div.spot', { style: { left: (ref.x - pad) * z + 'px', top: (ref.y - pad * .7) * z + 'px', width: (ref.w + 2 * pad) * z + 'px', height: (ref.h + 1.6 * pad) * z + 'px' } });
  const center = () => { stage.scrollTo({ left: (ref.x + ref.w / 2) * z - stage.clientWidth / 2, top: (ref.y + ref.h / 2) * z - stage.clientHeight / 2 }); };
  if (src.renderPage && page.source !== 'demo') {
    const c = h('canvas', { 'aria-hidden': 'true' });
    mat.append(c, box); clear(stage).append(mat); center();
    try {
      await src.renderPage(ref.page, c, z * Math.min(2, devicePixelRatio || 1));
      if (my !== token) return;
      c.style.width = page.width * z + 'px'; c.style.height = page.height * z + 'px';
    } catch { if (my === token) c.replaceWith(svgPage(page, z)); }
  } else { mat.append(svgPage(page, z), box); clear(stage).append(mat); }
  center();
}

/** o = { label, val:{v,how,ref,formula,letto}, src, parts?:[{label,val}], text?, onCorrect?(v), onReset?() , fmt? } */
export function openSheet(o, back) {
  const d = dlg(), body = clear($('.sheet-body', d)), fmt = o.fmt ?? eur, v = o.val;
  $('#foglio-titolo').textContent = o.label;
  if (back) body.append(h('button.quiet', { type: 'button', onclick: () => openSheet(back) }, `Torna a ${back.label}`));
  if (o.text !== '') body.append(h('p.sheet-value', null, h('span.sens', { text: o.text ?? (isNum(v?.v) ? fmt(v.v) : 'Non trovato') })));
  let stage = null, zoomed = true;
  if (v?.how === 'manuale') body.append(h('p.note', null, h('span.hand', { text: 'corretto a mano' }), isNum(v.letto) ? [' Nel cedolino avevo letto ', h('span.sens', { text: fmt(v.letto) }), '.'] : ' Nel cedolino questo valore non era stato letto.'));
  if (v?.how === 'calcolato' || (v?.formula && !v?.ref)) {
    body.append(h('p', { text: o.why ?? 'Questo numero non è stampato così sul cedolino: è calcolato dai valori letti.' }));
    if (v.formula) body.append(h('p.formula.sens', { text: v.formula }));
  }
  if (o.parts?.length) {
    body.append(h('ul.parts', null, o.parts.map(p => h('li', null, p.val?.ref
      ? h('button.part', { type: 'button', onclick: () => openSheet({ ...p, src: o.src }, o) }, h('span', { text: p.label }), h('span.sens.tab', { num: fmt(p.val.v) }))
      : h('div.part', null, h('span', { text: p.label }), h('span.sens.tab', { num: fmt(p.val.v) }))))));
  }
  if (v?.ref) {
    const zoom = h('button.quiet', { type: 'button', onclick: () => { zoomed = !zoomed; zoom.textContent = zoomed ? 'Pagina intera' : 'Ingrandisci'; draw(stage, o.src, v.ref, zoomed); } }, 'Pagina intera');
    body.append(h('div.stage-bar', null, h('p', { text: `Letto qui, a pagina ${v.ref.page}.` }), zoom));
    stage = h('div.stage', { tabindex: 0, role: 'img', 'aria-label': `Pagina ${v.ref.page} del cedolino con evidenziato: ${o.label}` });
    body.append(stage);
  } else if (v?.how === 'letto') body.append(h('p', { text: 'La posizione sulla pagina non è disponibile per questo valore.' }));
  if (o.onCorrect) {
    const inp = h('input', { type: 'text', inputmode: 'decimal', id: 'correzione', value: isNum(v?.v) ? num2(v.v).replace('\u2212', '-') : '', autocomplete: 'off', class: 'sens' }), err = h('p.err', { role: 'alert' });
    body.append(h('form.fix', { onsubmit: e => {
      e.preventDefault(); const n = parseNum(inp.value);
      if (n === null) { err.textContent = 'Scrivi un numero, per esempio 1.234,56'; inp.focus(); return; }
      if (n < 0 && o.path?.startsWith('totals.')) { err.textContent = 'Netto e totali non possono essere negativi.'; inp.focus(); return; }
      d.close(); o.onCorrect(n);
    } }, h('label', { for: 'correzione' }, v?.v === undefined || v?.v === null ? 'Scrivi il valore che leggi sul cedolino' : 'Il numero è sbagliato? Correggilo'), h('div.fix-row', null, inp, h('button.btn', { type: 'submit' }, 'Salva')), err,
    v?.how === 'manuale' && o.onReset ? h('button.quiet', { type: 'button', onclick: () => { d.close(); o.onReset(); } }, 'Annulla la correzione') : null));
  }
  if (!d.open) d.showModal();
  d.scrollTop = 0; $('.sheet-body', d).scrollTop = 0;
  if (stage) draw(stage, o.src, v.ref, true);
}
