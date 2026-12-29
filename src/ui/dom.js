// Costruttori DOM. Tutto il testo passa da textContent: il contenuto dei cedolini non diventa mai markup.
const SVG = 'http://www.w3.org/2000/svg';
// Cifre tabellari, ma con punti e virgole di larghezza normale: quelli tabellari di questo font sono troppo larghi.
export const figures = t => String(t).split(/([.,])/).filter(Boolean).map(x => { if (!/^[.,]$/.test(x)) return x; const e = document.createElement('span'); e.className = 'sep'; e.textContent = x; return e; });
function fill(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'num') el.append(...figures(v));
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value' && 'value' in el) el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}
export const h = (tag, attrs, ...kids) => {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (attrs && 'class' in attrs) { el.className = [el.className, attrs.class].filter(Boolean).join(' '); attrs = { ...attrs, class: null }; }
  return fill(el, attrs, kids);
};
export const s = (tag, attrs, ...kids) => fill(document.createElementNS(SVG, tag), attrs, kids);
export const $ = (sel, root = document) => root.querySelector(sel);
export const clear = el => { el.replaceChildren(); return el; };
let n = 0;
export const uid = p => `${p}-${++n}`;
export const announce = msg => { const el = $('#annunci'); if (el) { el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); } };
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
