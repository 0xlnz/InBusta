// Correzioni a mano, senza DOM. Il cedolino letto non viene mai modificato: si ricalcola una copia.
// overrides = { fields: { 'totals.netto': 1234.5 }, items: { [id]: { amount?, side?, group?, desc?, qty?, removed? } }, added: [Item] }
import { round2, isNum } from './format.js';

export const emptyOverrides = () => ({ fields: {}, items: {}, added: [] });
export const countOverrides = o => Object.keys(o?.fields ?? {}).length + Object.keys(o?.items ?? {}).length + (o?.added?.length ?? 0);

export const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, value) {
  const keys = path.split('.'), last = keys.pop();
  let o = obj;
  for (const k of keys) {
    if (['__proto__', 'constructor', 'prototype'].includes(k)) return;
    o[k] = Array.isArray(o[k]) ? [...o[k]] : { ...(o[k] ?? {}) };
    o = o[k];
  }
  o[last] = value;
}

/** Imposta (o con null toglie) la correzione di un campo. Restituisce nuovi overrides. */
export function setField(o, path, v, readValue) {
  const fields = { ...o.fields };
  if (v === null || v === readValue) delete fields[path]; else fields[path] = v;
  return { ...o, fields };
}
export function setItem(o, id, patch, original) {
  if (o.added.some(i => i.id === id)) {
    return { ...o, added: patch.removed ? o.added.filter(i => i.id !== id) : o.added.map(i => (i.id === id ? { ...i, ...patch } : i)) };
  }
  const next = { ...(o.items[id] ?? {}), ...patch };
  for (const k of Object.keys(next)) if (k !== 'removed' && original && next[k] === original[k]) delete next[k];
  if (!next.removed) delete next.removed;
  const items = { ...o.items };
  if (Object.keys(next).length) items[id] = next; else delete items[id];
  return { ...o, items };
}
export const addItem = (o, item) => ({ ...o, added: [...o.added, item] });

const isAddiz = c => /addizional/.test(c ?? '');
const isSost = c => /sostitutiva/.test(c ?? '');
const isExempt = i => !/imponibile|tassat/i.test(`${i.cat ?? ''} ${i.desc ?? ''}`);

// Toglie (sign -1) o aggiunge (sign +1) il contributo di una voce ai totali per gruppo.
function apply(b, item, sign) {
  if (item.side !== 'comp' && item.side !== 'tratt') return;
  const a = sign * item.amount, side = b[item.side];
  side[item.group] = round2((side[item.group] ?? 0) + a);
  if (item.side === 'tratt') {
    if (item.group === 'contributi') b.inps = round2((b.inps ?? 0) + a);
    if (item.group === 'imposte') {
      const k = isAddiz(item.cat) ? 'addizionali' : isSost(item.cat) ? 'sostitutiva' : 'irpef';
      b[k] = round2((b[k] ?? 0) + a);
    }
  } else if (item.group === 'straordinari') {
    b.straordinariEuro = round2((b.straordinariEuro ?? 0) + a);
    if (item.unit === 'ore' && isNum(item.qty)) b.straordinariOre = round2((b.straordinariOre ?? 0) + sign * item.qty);
  } else if (item.group === 'trasferte') {
    const k = isExempt(item) ? 'trasferteEsenti' : 'trasferteImponibili';
    b[k] = round2((b[k] ?? 0) + a);
  }
}
const sum = o => round2(Object.values(o ?? {}).reduce((t, v) => t + v, 0));

/** Quadratura: competenze - trattenute ± arrotondamenti = netto. null se manca un dato. */
export function balance(p) {
  const v = k => p.totals?.[k]?.v;
  if (![v('competenze'), v('trattenute'), v('netto')].every(isNum)) return null;
  const base = round2(v('competenze') - v('trattenute')), gap = round2(v('netto') - base);
  const prev = Math.abs(v('arrPrec') ?? 0), att = Math.abs(v('arrAtt') ?? 0);
  const ok = Math.abs(gap) < 0.015 || [att - prev, att, -att, -prev, prev - att, prev + att, -prev - att, prev].some(r => Math.abs(gap - r) < 0.015) || (!prev && !att && Math.abs(gap) < 1);
  return { atteso: base, scarto: gap, ok };
}

/** Quando un totale è ricavato dagli altri, segue le correzioni. I totali stampati restano come letti. */
function deriveTotals(T, items, b, itemsChanged) {
  const by = side => round2(items.filter(i => i.side === side).reduce((a, i) => a + i.amount, 0));
  const calc = k => T[k]?.how === 'calcolato', has = k => isNum(T[k]?.v);
  if (calc('competenze') && calc('trattenute')) {
    if (itemsChanged) for (const [k, side] of [['competenze', 'comp'], ['trattenute', 'tratt']]) T[k] = { v: by(side), how: 'calcolato', formula: `somma delle ${k}` };
    return;
  }
  const arr = arrOf(T);
  if (has('competenze') && has('netto') && (calc('trattenute') || !has('trattenute'))) T.trattenute = { v: round2(T.competenze.v - T.netto.v + arr), how: 'calcolato', formula: 'competenze − netto' };
  else if (has('trattenute') && has('netto') && (calc('competenze') || !has('competenze'))) T.competenze = { v: round2(T.netto.v + T.trattenute.v - arr), how: 'calcolato', formula: 'netto + trattenute' };
  else if (has('competenze') && has('trattenute') && (calc('netto') || !has('netto'))) T.netto = { v: round2(T.competenze.v - T.trattenute.v + arr), how: 'calcolato', formula: 'competenze − trattenute' };
}
const arrOf = T => (isNum(T.arrotondamento) ? T.arrotondamento : round2((T.arrAtt?.v ?? 0) - Math.abs(T.arrPrec?.v ?? 0)));

/**
 * Applica le correzioni e ricalcola. Funzione pura.
 * recompute (facoltativa) è quella del motore: ricava gruppi e controlli dalle voci corrette.
 */
export function applyOverrides(p, o, recompute) {
  if (!o || !countOverrides(o)) return p;
  const out = { ...p };
  for (const [path, v] of Object.entries(o.fields)) {
    if (!isNum(v)) continue;
    const old = getPath(p, path);
    setPath(out, path, { v, how: 'manuale', ...(old?.ref ? { ref: old.ref } : {}), ...(isNum(old?.v) ? { letto: old.v } : {}) });
  }
  const b = structuredClone(p.buckets ?? {});
  b.comp ??= {}; b.tratt ??= {};
  const items = [];
  for (const it of p.items ?? []) {
    const ch = o.items[it.id];
    if (!ch) { items.push(it); continue; }
    apply(b, it, -1);
    if (ch.removed) continue;
    const next = { ...it, ...ch, manual: true, letto: it.amount };
    apply(b, next, 1);
    items.push(next);
  }
  for (const it of o.added) { const next = { ...it, manual: true }; apply(b, next, 1); items.push(next); }
  for (const side of [b.comp, b.tratt]) for (const k of Object.keys(side)) if (side[k] === 0) delete side[k];
  out.items = items;
  out.totals = { ...out.totals };
  if ('totals.arrAtt' in o.fields || 'totals.arrPrec' in o.fields) out.totals.arrotondamento = round2((out.totals.arrAtt?.v ?? 0) - Math.abs(out.totals.arrPrec?.v ?? 0));
  deriveTotals(out.totals, items, b, Object.keys(o.items).length + o.added.length > 0);
  out.corrected = countOverrides(o);
  if (recompute) return recompute(out);
  const T = out.totals;
  b.unexplainedComp = isNum(T.competenze?.v) ? round2(T.competenze.v - sum(b.comp)) : 0;
  b.unexplainedTratt = isNum(T.trattenute?.v) ? round2(T.trattenute.v - sum(b.tratt)) : 0;
  out.buckets = b;
  out.checks = [...recheck(out), ...(p.checks ?? []).filter(c => !/quadra|netto|somma|voci|totale|competenze|trattenute/i.test(c.id))];
  return out;
}

const it = v => new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).format(Math.abs(v)) + '\u00a0€';
export function recheck(p) {
  const out = [], bal = balance(p);
  if (bal) out.push({ id: 'quadratura-netto', level: bal.ok ? 'ok' : 'warn', title: bal.ok ? 'Il netto torna' : 'Il netto non torna', detail: bal.ok ? 'Competenze meno trattenute dà il netto stampato, arrotondamenti compresi.' : `Competenze meno trattenute dà ${it(bal.atteso)}: la differenza con il netto è ${it(bal.scarto)}.` });
  for (const [side, k, un] of [['comp', 'competenze', 'unexplainedComp'], ['tratt', 'trattenute', 'unexplainedTratt']]) {
    const d = p.buckets?.[un];
    if (!isNum(p.totals?.[k]?.v) || !isNum(d) || !Object.keys(p.buckets[side] ?? {}).length) continue;
    const ok = Math.abs(d) < 0.02;
    out.push({ id: `somma-${k}`, level: ok ? 'ok' : 'warn', title: ok ? `Le voci in ${k} tornano` : `Le voci in ${k} non tornano`, detail: ok ? 'La somma delle singole voci coincide con il totale.' : `Tra la somma delle voci e il totale ci sono ${it(d)} di differenza.` });
  }
  return out;
}
