// Grafici SVG disegnati alla larghezza reale del contenitore. Ogni grafico ha accanto una tabella o un elenco equivalente.
import { s, h, clear } from './dom.js';
import { eur, eur0, signed, pct, dec1, isNum } from './format.js';

// ---- suggerimento unico per tutti i grafici
let tip;
const tipEl = () => (tip ??= document.body.appendChild(h('div.tip', { 'aria-hidden': 'true' })));
export function showTip(rows, x, y) {
  const el = clear(tipEl());
  for (const r of rows) el.append(h('div.tip-row', null, r.color ? h('i', { class: 'key ' + r.color }) : null, h('strong', { class: r.sens === false ? '' : 'sens', text: r.value }), h('span', { text: r.label })));
  el.classList.add('on');
  const b = el.getBoundingClientRect(), pad = 10;
  el.style.left = Math.max(pad, Math.min(innerWidth - b.width - pad, x - b.width / 2)) + 'px';
  el.style.top = (y - b.height - 14 < pad ? y + 18 : y - b.height - 14) + 'px';
}
export const hideTip = () => tip?.classList.remove('on');
addEventListener('scroll', hideTip, { passive: true });
function hot(el, label, rows) {
  el.setAttribute('tabindex', '0'); el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); el.classList.add('hot');
  el.addEventListener('pointermove', e => showTip(rows, e.clientX, e.clientY));
  el.addEventListener('pointerleave', hideTip);
  el.addEventListener('focus', () => { const b = el.getBoundingClientRect(); showTip(rows, b.x + b.width / 2, b.y); });
  el.addEventListener('blur', hideTip);
  return el;
}

/** Ridisegna quando cambia la larghezza. draw(larghezza) -> SVGElement */
const watched = new Map();
const ro = new ResizeObserver(es => { for (const e of es) watched.get(e.target)?.(); });
export function chart(cls, draw) {
  const box = h('div.chart', { class: cls });
  let last = 0;
  const run = () => {
    const w = Math.floor(box.clientWidth);
    if (!w || Math.abs(w - last) < 1) return;
    last = w; clear(box).append(draw(w));
  };
  watched.set(box, run); ro.observe(box);
  return box;
}
export function releaseCharts(root) { for (const el of [...watched.keys()]) if (root.contains(el)) { ro.unobserve(el); watched.delete(el); } }
const svg = (w, hh, label, ...kids) => s('svg', { viewBox: `0 0 ${w} ${hh}`, width: w, height: hh, role: 'group', 'aria-label': label }, ...kids);
const T = (x, y, text, attrs) => s('text', { x, y, text, ...attrs });
const step = (max, n = 4) => { const r = max / n || 1, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= r) ?? 10 * p; };

// barra con l'estremità del dato arrotondata e la base squadrata
function bar(x, y, w, hh, dir, attrs) {
  const r = Math.min(4, w / 2, hh / 2);
  const d = dir === 'up' ? `M${x},${y + hh}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh}Z`
    : dir === 'down' ? `M${x},${y}V${y + hh - r}Q${x},${y + hh} ${x + r},${y + hh}H${x + w - r}Q${x + w},${y + hh} ${x + w},${y + hh - r}V${y}Z`
      : dir === 'left' ? `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + hh - r}Q${x},${y + hh} ${x + r},${y + hh}H${x + w}Z`
        : `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh - r}Q${x + w},${y + hh} ${x + w - r},${y + hh}H${x}Z`;
  return s('path', { d, ...attrs });
}

/** Ciambella con etichette dirette. segs: [{label,value,color}], whole = totale. */
export function donut({ segs, whole, big, small, label }) {
  return chart('donut', w => {
    const outside = w >= 470, R = outside ? Math.min(150, (w - 300) / 2) : Math.min(150, w / 2 - 4), r = R * .66;
    const padY = outside ? 26 : 4, H = 2 * R + 2 * padY, cx = w / 2, cy = H / 2;
    const root = svg(w, H, label);
    let a = -Math.PI / 2;
    const marks = [];
    for (const g of segs) {
      const da = Math.min(.99999, g.value / whole) * 2 * Math.PI, a1 = a + da, big = da > Math.PI ? 1 : 0;
      const P = (rad, t) => `${cx + rad * Math.cos(t)},${cy + rad * Math.sin(t)}`;
      const path = s('path', { d: `M${P(R, a)}A${R},${R} 0 ${big} 1 ${P(R, a1)}L${P(r, a1)}A${r},${r} 0 ${big} 0 ${P(r, a)}Z`, class: 'mark ring ' + g.color });
      hot(path, `${g.label}: ${eur(g.value)}, ${pct(g.value / whole)}`, [{ label: `${g.label}, ${pct(g.value / whole)}`, value: eur(g.value), color: g.color }]);
      root.append(path);
      const m = a + da / 2;
      marks.push({ g, m, x: Math.cos(m), y: cy + (R + 14) * Math.sin(m), right: Math.cos(m) >= 0 });
      a = a1;
    }
    if (outside) for (const side of [true, false]) {
      const list = marks.filter(k => k.right === side).sort((p, q) => p.y - q.y), gap = 42;
      list.forEach((k, i) => { k.ly = Math.max(k.y, i ? list[i - 1].ly + gap : 18); });
      let over = list.length ? list.at(-1).ly - (H - 24) : 0;
      for (let i = list.length - 1; i >= 0 && over > 0; i--) { list[i].ly = Math.min(list[i].ly, i === list.length - 1 ? H - 24 : list[i + 1].ly - gap); }
      for (const k of list) {
        const d = side ? 1 : -1, x0 = cx + (R + 3) * Math.cos(k.m), y0 = cy + (R + 3) * Math.sin(k.m), x2 = cx + d * (R + 26), tx = x2 + d * 6;
        root.append(s('polyline', { points: `${x0},${y0} ${x2 - d * 8},${k.ly} ${x2},${k.ly}`, class: 'leader' }));
        const anchor = side ? 'start' : 'end';
        root.append(T(tx, k.ly - 1, k.g.label, { class: 't-label', 'text-anchor': anchor }), T(tx, k.ly + 17, pct(k.g.value / whole), { class: 't-value', 'text-anchor': anchor }));
      }
    }
    root.append(T(cx, cy + 6, big, { class: 't-centre sens', 'text-anchor': 'middle' }), T(cx, cy + 28, small, { class: 't-sub', 'text-anchor': 'middle' }));
    return root;
  });
}

/** Cascata: rows [{label, value, kind:'total'|'delta', color}] . Colonne se c'è spazio, altrimenti righe. */
export function waterfall({ rows, label, horizontal = false, format = eur0 }) {
  return chart('waterfall', w => {
    let run = 0;
    const bars = rows.map(r => {
      if (r.kind === 'total') { run = r.value; return { ...r, from: r.base ?? 0, to: r.value }; }
      const from = run; run += r.value; return { ...r, from, to: run };
    });
    const vals = bars.flatMap(b => [b.from, b.to]);
    const lowest = Math.min(...vals), highest = Math.max(...vals);
    const zoom = rows.some(r => r.base !== undefined);
    const lo = zoom ? lowest : Math.min(0, lowest), hi = highest;
    const rowTip = b => [{ label: b.note ? `${b.label}, ${b.note}` : b.label, value: b.kind === 'total' ? eur(b.value) : signed(b.value), color: b.color }];
    if (!horizontal && w >= 640) {
      const H = 340, top = 30, bot = 54, n = bars.length, slot = w / n, bw = Math.min(64, slot * .56);
      const y = v => top + (hi - v) / (hi - lo || 1) * (H - top - bot);
      const root = svg(w, H, label, s('line', { x1: 0, x2: w, y1: y(Math.max(lo, 0)), y2: y(Math.max(lo, 0)), class: 'axis' }));
      bars.forEach((b, i) => {
        const x = i * slot + (slot - bw) / 2, y0 = y(Math.max(b.from, b.to)), hh = Math.max(2, Math.abs(y(b.from) - y(b.to)));
        if (i < n - 1) root.append(s('line', { x1: x + bw + 2, x2: (i + 1) * slot + (slot - bw) / 2 - 2, y1: y(b.to), y2: y(b.to), class: 'joint' }));
        root.append(hot(bar(x, y0, bw, hh, b.to >= b.from ? 'up' : 'down', { class: 'mark ' + b.color }), `${b.label}: ${rowTip(b)[0].value}`, rowTip(b)));
        root.append(T(x + bw / 2, y0 - 9, b.kind === 'total' ? format(b.value) : (b.value > 0 ? '+' : '') + format(b.value), { class: 't-value sens', 'text-anchor': 'middle' }));
        const words = b.label.split(' '), lines = ['']; const max = Math.max(9, slot / 7.6);
        for (const wd of words) { if ((lines.at(-1) + ' ' + wd).trim().length > max && lines.at(-1)) lines.push(wd); else lines[lines.length - 1] = (lines.at(-1) + ' ' + wd).trim(); }
        lines.slice(0, 2).forEach((l, k) => root.append(T(x + bw / 2, H - bot + 22 + k * 17, l, { class: 't-label', 'text-anchor': 'middle' })));
      });
      return root;
    }
    const wide = w >= 560, rowH = wide ? (rows.some(r => r.note) ? 46 : 40) : 56, H = bars.length * rowH + 4, lx = wide ? Math.min(240, w * .36) : 0, vx = 104;
    const x = v => lx + (v - lo) / (hi - lo || 1) * (w - lx - vx);
    const root = svg(w, H, label);
    bars.forEach((b, i) => {
      const y0 = i * rowH, by = wide ? y0 + 10 : y0 + 26, x0 = x(Math.min(b.from, b.to)), bw = Math.max(2, x(Math.max(b.from, b.to)) - x0);
      if (wide && i < bars.length - 1) root.append(s('line', { x1: x(b.to), x2: x(b.to), y1: by + 22, y2: by + rowH - 2, class: 'joint' }));
      const hit = s('g', null, s('rect', { x: 0, y: y0, width: w, height: rowH, class: 'hit' }), bar(x0, by, bw, 20, b.to >= b.from ? 'right' : 'left', { class: 'mark ' + b.color }));
      root.append(hot(hit, `${b.label}: ${rowTip(b)[0].value}`, rowTip(b)));
      const cap = Math.floor((wide ? lx - 14 : w) / 7.4), name = b.label.length > cap ? b.label.slice(0, cap - 1).trimEnd() + '…' : b.label;
      root.append(T(0, wide ? by + (b.note ? 8 : 15) : y0 + 17, name, { class: b.kind === 'total' ? 't-label t-strong' : 't-label' }));
      if (b.note && wide) root.append(T(0, by + 25, b.note, { class: 't-tick' }));
      root.append(T(wide ? w : w, wide ? by + 15 : by + 15, b.kind === 'total' ? format(b.value) : (b.value > 0 ? '+' : '') + format(b.value), { class: 't-value t-num sens', 'text-anchor': 'end' }));
    });
    return root;
  });
}

/** Colonne (anche impilate) per mese. series: [{key,label,color}], rows: [{label, short, [key]}] */
export function columns({ rows, series, label, format = eur0, unit = eur, height = 230 }) {
  return chart('cols', w => {
    const top = 24, bot = 28, left = 52, H = height, tot = rows.map(r => series.reduce((a, k) => a + Math.max(0, r[k.key] ?? 0), 0));
    const max = Math.max(...tot, 1), st = step(max, 3), hi = Math.ceil(max / st) * st, slot = (w - left) / rows.length, bw = Math.min(24, slot * .6);
    const y = v => top + (hi - v) / hi * (H - top - bot), root = svg(w, H, label);
    for (let v = 0; v <= hi + 1e-6; v += st) root.append(s('line', { x1: left, x2: w, y1: y(v), y2: y(v), class: v ? 'grid' : 'axis' }), T(left - 10, y(v) + 4, format(v).replace(/\s€/, ''), { class: 't-tick sens', 'text-anchor': 'end' }));
    const peak = tot.indexOf(max), every = Math.ceil(44 / slot);
    rows.forEach((r, i) => {
      const x = left + i * slot + (slot - bw) / 2; let acc = 0;
      const g = s('g', null, s('rect', { x: left + i * slot, y: 0, width: slot, height: H, class: 'hit' }));
      const live = series.filter(k => (r[k.key] ?? 0) / hi * (H - top - bot) >= 1);
      live.forEach((k, j) => {
        const v = r[k.key], y1 = y(acc + v), hh = Math.max(1, y(acc) - y1 - (j ? 2 : 0));
        g.append(j === live.length - 1 ? bar(x, y1, bw, hh, 'up', { class: 'mark ' + k.color }) : s('rect', { x, y: y1, width: bw, height: hh, class: 'mark ' + k.color }));
        acc += v;
      });
      const tr = series.filter(k => isNum(r[k.key])).map(k => ({ label: k.label, value: unit(r[k.key]), color: k.color }));
      root.append(hot(g, `${r.label}: ${tr.map(t => `${t.label} ${t.value}`).join(', ') || 'non trovato'}`, tr.length ? tr : [{ label: r.label, value: 'non trovato' }]));
      if (i === peak || i === rows.length - 1) if (tot[i] > 0) root.append(T(x + bw / 2, y(tot[i]) - 7, format(tot[i]), { class: 't-value t-small sens', 'text-anchor': 'middle' }));
      if (i % every === 0) root.append(T(x + bw / 2, H - 8, r.short, { class: 't-tick', 'text-anchor': 'middle' }));
    });
    return root;
  });
}

/** Linee con mirino. series: [{key,label,color,area?}], x per posizione. */
export function lines({ rows, series, label, format = eur0, unit = eur, height = 260, zero = false, names = true }) {
  return chart('lines', w => {
    const wideNames = names && series.length > 1 && w >= 420;
    const top = 28, bot = 28, left = 58, right = wideNames ? 104 : 30, H = height;
    const all = rows.flatMap(r => series.map(k => r[k.key])).filter(isNum), mx = Math.max(...all), mn = zero ? 0 : Math.min(...all);
    const st = step(mx - (zero ? 0 : mn * .8) || 1, 3), lo = zero ? 0 : Math.max(0, Math.floor(mn * .92 / st) * st), hi = Math.ceil(mx * 1.02 / st) * st;
    const X = i => left + (rows.length < 2 ? .5 : i / (rows.length - 1)) * (w - left - right), Y = v => top + (hi - v) / (hi - lo || 1) * (H - top - bot);
    const root = svg(w, H, label);
    for (let v = lo; v <= hi + 1e-6; v += st) root.append(s('line', { x1: left, x2: w - right + 8, y1: Y(v), y2: Y(v), class: v === lo ? 'axis' : 'grid' }), T(left - 10, Y(v) + 4, format(v).replace(/\s€/, ''), { class: 't-tick sens', 'text-anchor': 'end' }));
    const every = Math.max(1, Math.ceil(rows.length * 46 / (w - left - right)));
    rows.forEach((r, i) => { if ((rows.length - 1 - i) % every === 0) root.append(T(X(i), H - 8, r.short, { class: 't-tick', 'text-anchor': 'middle' })); });
    for (const k of series) {
      const pts = rows.map((r, i) => (isNum(r[k.key]) ? [X(i), Y(r[k.key])] : null));
      let d = '', pen = false; for (const p of pts) { if (!p) { pen = false; continue; } d += (pen ? 'L' : 'M') + p.join(','); pen = true; }
      const ok = pts.filter(Boolean);
      if (k.area && ok.length > 1) root.append(s('path', { d: `${d}L${ok.at(-1)[0]},${Y(lo)}L${ok[0][0]},${Y(lo)}Z`, class: 'wash ' + k.color }));
      root.append(s('path', { d, class: 'line ' + k.color + (k.dashed ? ' dashed' : '') }));
      const last = rows.findLastIndex(r => isNum(r[k.key]));
      if (last < 0) continue;
      if (rows.length <= 13) for (const p of ok) root.append(s('circle', { cx: p[0], cy: p[1], r: 4, class: 'dot ' + k.color }));
      const [ex, ey] = pts[last];
      root.append(s('circle', { cx: ex, cy: ey, r: 5, class: 'dot ' + k.color }));
      if (wideNames) root.append(T(ex + 12, ey - 1, k.label, { class: 't-label' }), T(ex + 12, ey + 15, format(rows[last][k.key]), { class: 't-value t-small sens' }));
      else if (series.length === 1) root.append(T(ex, ey - 13, format(rows[last][k.key]), { class: 't-value sens', 'text-anchor': 'end' }));
    }
    const cross = s('line', { y1: top - 8, y2: H - bot, class: 'cross' }), rings = s('g', null), at = i => {
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.classList.add('on');
      const b = root.getBoundingClientRect(), kx = b.width / w;
      showTip([...series.filter(k => isNum(rows[i][k.key])).map(k => ({ label: k.label, value: unit(rows[i][k.key]), color: k.color })), { label: '', value: rows[i].label, sens: false }], b.x + X(i) * kx, b.y + 40);
    };
    const off = () => { cross.classList.remove('on'); hideTip(); };
    const plate = s('rect', { x: left, y: 0, width: Math.max(1, w - left - right + 8), height: H, class: 'hit hot', tabindex: 0, role: 'img', 'aria-label': `${label}. Usa le frecce per scorrere i valori.` });
    let cur = rows.length - 1;
    plate.addEventListener('pointermove', e => { const b = root.getBoundingClientRect(); cur = Math.max(0, Math.min(rows.length - 1, Math.round(((e.clientX - b.x) * w / b.width - left) / (w - left - right) * (rows.length - 1)))); at(cur); });
    plate.addEventListener('pointerleave', off); plate.addEventListener('blur', off); plate.addEventListener('focus', () => at(cur));
    plate.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); cur = Math.max(0, Math.min(rows.length - 1, cur + d)); at(cur); plate.setAttribute('aria-label', `${rows[cur].label}: ${series.map(k => `${k.label} ${isNum(rows[cur][k.key]) ? unit(rows[cur][k.key]) : 'non trovato'}`).join(', ')}`); });
    root.append(cross, rings, plate);
    return root;
  });
}

/** Righello degli scaglioni: una sola tinta, più scura quando l'aliquota sale. */
export function ruler({ brackets, value, label }) {
  return chart('ruler', w => {
    const lastFrom = brackets.length > 1 ? brackets.at(-2)[0] : 50000, max = Math.max(lastFrom * 1.4, value * 1.12), H = 118, top = 52, X = v => v / max * w;
    const root = svg(w, H, label);
    let from = 0;
    brackets.forEach(([to, rate], i) => {
      const x0 = X(from), x1 = X(Math.min(to, max)), wd = Math.max(1, x1 - x0 - (i < brackets.length - 1 ? 2 : 0));
      const g = s('rect', { x: x0, y: top, width: wd, height: 28, rx: 4, class: `mark b${i} ${value > from && value <= to ? 'here' : ''}` });
      root.append(hot(g, `Scaglione al ${pct(rate)}, da ${eur0(from)}${to === Infinity ? ' in su' : ` a ${eur0(to)}`}`, [{ label: to === Infinity ? `oltre ${eur0(from)}` : `da ${eur0(from)} a ${eur0(to)}`, value: pct(rate), sens: false }]));
      if (wd > 46) root.append(T(x0 + 10, top + 19, pct(rate), { class: `t-in in${i}` }));
      if (from) root.append(T(x0 - 1, top + 48, eur0(from), { class: 't-tick', 'text-anchor': 'middle' }));
      from = to;
    });
    root.append(T(0, top + 48, '0 €', { class: 't-tick' }));
    const vx = X(value), right = vx > w * .5, amount = eur0(Math.round(value / 100) * 100), room = right ? vx : w - vx;
    root.append(s('line', { x1: vx, x2: vx, y1: 12, y2: top + 32, class: 'needle' }), s('circle', { cx: vx, cy: 12, r: 5, class: 'needle-dot' }));
    root.append(T(vx + (right ? -12 : 12), 17, room > 215 ? `Tu, circa ${amount} l'anno` : `Tu, ${amount}`, { class: 't-value sens', 'text-anchor': right ? 'end' : 'start' }));
    return root;
  });
}
export const legend = series => h('ul.legend', null, series.map(k => h('li', null, h('i', { class: 'sw ' + k.color }), k.label)));
export { dec1 };
