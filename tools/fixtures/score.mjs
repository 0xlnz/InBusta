// node tools/fixtures/score.mjs [filtro] [-v]: tabella di riscontri per cedolino; -v elenca le differenze.
import { loadExpected, runFixture } from './compare.mjs';
const verbose = process.argv.includes('-v'), filter = process.argv.slice(2).find((a) => !a.startsWith('-')) ?? '';
let P = 0, F = 0, clean = 0, n = 0; const byField = {};
console.log(`${'caso'.padEnd(46)} ${'ok'.padStart(5)} ${'errati'.padStart(7)}`);
for (const exp of loadExpected().filter((e) => e.id.includes(filter))) {
  n++; let bad = [], ok = 0;
  try {
    for (const { label, checks } of await runFixture(exp)) for (const c of checks) { if (c.ok) ok++; else { bad.push({ ...c, label }); byField[c.field] = (byField[c.field] ?? 0) + 1; } }
  } catch (e) { bad = [{ label: '', field: 'eccezione', exp: 'nessuna', got: e.stack.split('\n').slice(0, 3).join(' | ') }]; }
  P += ok; F += bad.length; if (!bad.length) clean++;
  console.log(`${exp.id.padEnd(46)} ${String(ok).padStart(5)} ${String(bad.length).padStart(7)}${bad.length ? '' : '  pulito'}`);
  if (verbose) for (const b of bad) console.log(`    ${b.label} ${b.field}: atteso ${b.exp}, letto ${b.got}`);
}
console.log(`\n${clean}/${n} casi puliti, ${P} riscontri corretti, ${F} errati (${((100 * P) / Math.max(1, P + F)).toFixed(1)}%)`);
const top = Object.entries(byField).sort((a, b) => b[1] - a[1]).slice(0, 12);
if (top.length) console.log('Campi piu\' spesso errati: ' + top.map(([k, v]) => `${k} (${v})`).join(', '));
