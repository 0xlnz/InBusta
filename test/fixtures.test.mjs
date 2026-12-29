// Corpus sintetico: ogni PDF di test/fixtures passa da pdf.js, tokens.js e analyze.js; un sottotest per campo.
// Rigenerare con: node tools/fixtures/generate.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadExpected, runFixture } from '../tools/fixtures/compare.mjs';

for (const exp of loadExpected()) {
  test(`${exp.id} (${exp.family})`, async (t) => {
    for (const { label, checks } of await runFixture(exp)) {
      for (const c of checks) await t.test(`${label} ${c.field}`.trim(), () => assert.ok(c.ok, `${c.field}: atteso ${c.exp}, letto ${c.got}`));
    }
  });
}
