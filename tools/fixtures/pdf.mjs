// Scrittore PDF minimo e deterministico (nessuna dipendenza, nessuna data, flussi non compressi).
// Coordinate: punti, origine in alto a sinistra, y verso il basso (come i Token del motore).
// Larghezze Helvetica / Helvetica-Bold per i codici WinAnsi 32..255.
const W = {
  H: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,365,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],
  B: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,365,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556],
};
const FONTS = { H: 'Helvetica', B: 'Helvetica-Bold', C: 'Courier', S: 'Helvetica' };
const CP = { '€': 128, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150 };

function code(ch) {
  const c = CP[ch] ?? ch.codePointAt(0);
  if (c > 255 || (c < 32)) throw new Error(`Carattere fuori da WinAnsi: ${ch}`);
  return c;
}
const adv = (font, c) => (font === 'C' ? 600 : W[font === 'S' ? 'H' : font][c - 32]);

export function textWidth(s, font, fs, cs = 0) {
  let w = 0;
  for (const ch of s) w += (adv(font, code(ch)) * fs) / 1000 + cs;
  return w - (s.length ? cs : 0);
}
const n2 = (x) => String(Math.round(x * 100) / 100);

export class Page {
  constructor(opts = {}) {
    this.w = opts.w ?? 595.28; this.h = opts.h ?? 841.88; this.rotate = opts.rotate ?? 0; this.ops = [];
  }
  // al: l|r|c. cs: spaziatura fra lettere. glyph: un operatore Tj per ogni carattere. rot: testo verticale.
  // font S: lo spazio e' un glifo vuoto che il livello di testo restituisce come "s" (difetto tipico Zucchetti).
  text(x, y, s, { f = 'H', fs = 7, al = 'l', cs = 0, glyph = false, rot = false, gray = 0 } = {}) {
    s = String(s ?? '');
    if (!s) return this;
    const w = textWidth(s, f, fs, cs);
    if (al === 'r') x -= w; else if (al === 'c') x -= w / 2;
    this.ops.push({ t: 'text', x, y, s, f, fs, cs, glyph, rot, gray, w });
    return this;
  }
  line(x1, y1, x2, y2, lw = 0.5) { this.ops.push({ t: 'line', x1, y1, x2, y2, lw }); return this; }
  rect(x, y, w, h, { fill = null, lw = 0.5 } = {}) { this.ops.push({ t: 'rect', x, y, w, h, fill, lw }); return this; }

  stream() {
    const H = this.h, out = [];
    if (this.rotate === 90) out.push(`0 1 -1 0 ${n2(H)} 0 cm`);
    const esc = (bytes) => '<' + bytes.map((b) => b.toString(16).padStart(2, '0')).join('') + '>';
    for (const o of this.ops) {
      if (o.t === 'line') out.push(`${n2(o.lw)} w ${n2(o.x1)} ${n2(H - o.y1)} m ${n2(o.x2)} ${n2(H - o.y2)} l S`);
      else if (o.t === 'rect') {
        const r = `${n2(o.x)} ${n2(H - o.y - o.h)} ${n2(o.w)} ${n2(o.h)} re`;
        if (o.fill != null) out.push(`${o.fill} g ${r} f 0 g`);
        if (o.lw) out.push(`${n2(o.lw)} w ${r} S`);
      } else {
        const enc = (ch) => (o.f === 'S' ? (ch === ' ' ? 115 : ch === 's' ? 1 : code(ch)) : code(ch));
        const g = o.gray ? `${o.gray} g ` : '', g0 = o.gray ? ' 0 g' : '';
        const tm = (x) => (o.rot ? `0 1 -1 0 ${n2(x)} ${n2(H - o.y)} Tm` : `1 0 0 1 ${n2(x)} ${n2(H - o.y)} Tm`);
        const head = `${g}BT /${o.f} ${n2(o.fs)} Tf`;
        if (o.glyph) {
          let x = o.x; const parts = [];
          for (const ch of o.s) {
            if (ch !== ' ') parts.push(`${tm(x)} ${esc([enc(ch)])} Tj`);
            x += (adv(o.f, code(ch)) * o.fs) / 1000 + o.cs;
          }
          out.push(`${head} ${parts.join(' ')} ET${g0}`);
        } else out.push(`${head} ${n2(o.cs)} Tc ${tm(o.x)} ${esc([...o.s].map(enc))} Tj 0 Tc ET${g0}`);
      }
    }
    return out.join('\n');
  }

  // Pagina di token compatta: [text,x,y,w,h,base,fs], una parola per token, piu' filetti e riquadri.
  tokens(n) {
    const r = (v) => Math.round(v * 10) / 10, tokens = [], lines = [];
    for (const o of this.ops) {
      if (o.t === 'line') lines.push([r(o.x1), r(o.y1), r(o.x2), r(o.y2)]);
      else if (o.t === 'rect') {
        if (!o.lw) continue;
        const [a, b, c, d] = [r(o.x), r(o.y), r(o.x + o.w), r(o.y + o.h)];
        lines.push([a, b, c, b], [c, b, c, d], [a, d, c, d], [a, b, a, d]);
      } else if (!o.rot) {
        for (const m of o.s.matchAll(/\S+/g)) {
          const x = o.x + (m.index ? textWidth(o.s.slice(0, m.index), o.f, o.fs, o.cs) + o.cs : 0);
          tokens.push([m[0], r(x), r(o.y - o.fs * 0.8), r(textWidth(m[0], o.f, o.fs, o.cs)), r(o.fs), r(o.y), o.fs]);
        }
      }
    }
    const seen = new Set();
    return { n, width: this.w, height: this.h, tokens, source: 'demo',
      lines: lines.filter((l) => { const k = l.join(); return !seen.has(k) && seen.add(k); }) };
  }
}

function toUnicodeS() {
  const rows = ['<01> <0073>'];
  for (let c = 32; c < 127; c++) rows.push(`<${c.toString(16)}> <00${c.toString(16)}>`);
  for (let c = 160; c < 256; c++) rows.push(`<${c.toString(16)}> <00${c.toString(16)}>`);
  let s = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /S def /CMapType 2 def\n1 begincodespacerange <00> <ff> endcodespacerange\n';
  for (let i = 0; i < rows.length; i += 100) { const p = rows.slice(i, i + 100); s += `${p.length} beginbfchar\n${p.join('\n')}\nendbfchar\n`; }
  return s + 'endcmap end end';
}

export function writePdf(pages, { producer = '', title = '' } = {}) {
  const objs = []; // indice 0 = oggetto 1
  const add = (s) => objs.push(s);
  const str = (s) => '(' + s.replace(/([()\\])/g, '\\$1') + ')';
  const stream = (s) => `<< /Length ${Buffer.byteLength(s, 'latin1')} >>\nstream\n${s}\nendstream`;
  const base = 9;
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${base + 1 + i * 2} 0 R`).join(' ')}] >>`);
  for (const f of ['H', 'B', 'C']) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${FONTS[f]} /Encoding /WinAnsiEncoding >>`);
  const ws = Array.from({ length: 256 }, (_, c) => (c === 1 ? W.H[115 - 32] : c === 115 ? W.H[0] : c < 32 ? 0 : W.H[c - 32]));
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /FirstChar 0 /LastChar 255 /Widths [${ws.join(' ')}] /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [1 /s 115 /space] >> /ToUnicode 7 0 R >>`);
  add(stream(toUnicodeS()));
  add(`<< /Producer ${str(producer || 'Fixture sintetica')} /Title ${str(title)} >>`);
  add('<< /Font << /H 3 0 R /B 4 0 R /C 5 0 R /S 6 0 R >> /ProcSet [/PDF /Text] >>');
  pages.forEach((p, i) => {
    const box = p.rotate === 90 ? [p.h, p.w] : [p.w, p.h];
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${box.map(n2).join(' ')}]${p.rotate ? ` /Rotate ${p.rotate}` : ''} /Resources 9 0 R /Contents ${base + 2 + i * 2} 0 R >>`);
    add(stream(p.stream()));
  });
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 8 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
