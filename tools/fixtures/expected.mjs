// Valori attesi, ricavati dal calcolo e dal modulo (mai dal parser).
import { sum } from './payroll.mjs';

export function expectedDoc(s, out) {
  const vis = s.rows.filter((r) => r.side !== 'info' && r.amount);
  const g = (side) => { const o = {}; for (const r of vis) if (r.side === side && r.group !== 'arr') o[r.group] = sum([o[r.group] ?? 0, r.amount]); return o; };
  const T = (f) => sum(s.rows.filter((r) => r.amount !== undefined && r.side !== 'info' && f(r)), (r) => r.amount);
  const tratt = g('tratt'), arr = s.rows.find((r) => r.group === 'arr')?.amount;
  // L'arrotondamento del mese precedente e' una voce: il contratto non dice in quale gruppo cade.
  if (arr) tratt.trattenute = [tratt.trattenute ?? 0, sum([tratt.trattenute ?? 0, arr])];
  // Arrotondamenti sommati dentro i totali (Hornet): il parser li mostra come voci, uno per colonna.
  const comp = g('comp');
  if (s.arr === 'dentro') { if (s.arrAtt) comp.altro = sum([comp.altro ?? 0, s.arrAtt]); if (s.arrPrec) tratt.trattenute = sum([tratt.trattenute ?? 0, s.arrPrec]); }
  const st = s.rows.filter((r) => r.group === 'straordinari');
  const buckets = {
    comp, tratt, irpef: T((r) => ['irpef', 'cong'].includes(r.sec) && r.side === 'tratt'), addizionali: T((r) => r.sec === 'add'), sostitutiva: T((r) => r.sec === 'sost'), inps: T((r) => r.sec === 'inps'),
    straordinariOre: sum(st.filter((r) => r.ore), (r) => r.qty) || null, straordinariEuro: T((r) => r.group === 'straordinari'),
    trasferteEsenti: T((r) => r.group === 'trasferte' && r.esente), trasferteImponibili: T((r) => r.group === 'trasferte' && !r.esente), unexplainedComp: 0, unexplainedTratt: 0,
  };
  if (s.noIrpef) buckets.inps = [buckets.inps, s.contrib[0].amount]; // colf: CAS.SA.COLF puo' stare fuori da "inps"
  const { cf, nome, matricola } = s.person;
  return {
    period: { month: s.month, year: s.year, kind: s.kind }, person: { nome, cf, matricola: +matricola }, company: { nome: s.company.nome },
    software: out.software, fields: out.exp, absent: out.absent, buckets,
    leave: // ADP stampa sia "Spettanti" sia "Maturati", con due saldi: sono accettabili entrambi.
      s.leave.map(({ kind, unit, prev, accrued, used, balance, spettanti: sp }) => ({ kind, unit, prev, accrued: sp ? [accrued, sp] : accrued, used, balance: sp ? [balance, sum([prev, sp, -used])] : balance })),
    items: vis.filter((r) => !out.boxSecs.includes(r.sec)).map((r) => ({ desc: r.desc, amount: r.amount, side: r.side })),
    boxItems: vis.filter((r) => out.boxSecs.includes(r.sec)).map((r) => ({ desc: r.desc, amount: r.amount, side: r.side })),
  };
}

// Verifica indipendente dalla catena di calcolo: netto e somme sui soli valori attesi.
export function checkExpected(id, d, arr) {
  const v = (k) => d.fields[k] ?? 0, near = (a, b, m) => { if (Math.abs(a - b) > 0.005) throw new Error(`${id}: ${m} ${a} != ${b}`); };
  const all = [...d.items, ...d.boxItems], S = (side) => sum(all.filter((i) => i.side === side), (i) => i.amount);
  const inside = arr === 'dentro';
  near(S('comp') + (inside ? v('totals.arrAtt') : 0), v('totals.competenze'), 'voci/competenze');
  near(S('tratt') + (inside ? v('totals.arrPrec') : 0), v('totals.trattenute'), 'voci/trattenute');
  near(v('totals.competenze') - v('totals.trattenute') + (inside ? 0 : v('totals.arrAtt') - v('totals.arrPrec')), v('totals.netto'), 'netto');
  if (v('bases.irpefLorda')) near(Math.max(0, v('bases.irpefLorda') - v('bases.detrazioni')), v('bases.irpefNetta'), 'irpef');
  const uno = (x) => (Array.isArray(x) ? x[0] : x);
  for (const l of d.leave) near(l.prev + uno(l.accrued) - l.used, uno(l.balance), 'ratei ' + l.kind);
}
