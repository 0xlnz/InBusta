// node tools/fixtures/generate.mjs: scrive test/fixtures/pdf, test/fixtures/expected e samples/demo.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writePdf } from './pdf.mjs';
import { CASES, NEGATIVES } from './cases.mjs';
import { expectedDoc, checkExpected } from './expected.mjs';
import { buildDemo } from './demo.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), FX = ROOT + 'test/fixtures/';
for (const d of [FX + 'pdf', FX + 'expected', ROOT + 'samples']) mkdirSync(d, { recursive: true });
const json = (id, o) => writeFileSync(`${FX}expected/${id}.json`, JSON.stringify(o, null, 1) + '\n');
const PRODUCER = { sistemi: 'SISTEMI (facsimile)', hornet: 'HRZ_MODEL (facsimile)' };

for (const c of CASES) {
  const outs = c.slips.map((s) => c.layout(s, c.opts)), docs = outs.map((o, i) => expectedDoc(c.slips[i], o));
  docs.forEach((d, i) => checkExpected(c.id, d, c.slips[i].arr));
  writeFileSync(`${FX}pdf/${c.id}.pdf`, writePdf(outs.flatMap((o) => o.pages), { producer: PRODUCER[outs[0].software] }));
  json(c.id, { id: c.id, family: c.family, source: `pdf/${c.id}.pdf`, rejected: null, docs });
}
for (const n of NEGATIVES) {
  writeFileSync(`${FX}pdf/${n.id}.pdf`, writePdf(n.pages()));
  json(n.id, { id: n.id, family: n.family, source: `pdf/${n.id}.pdf`, rejected: { kind: n.kind }, docs: [] });
}
const demo = buildDemo(); demo.docs.forEach((d) => checkExpected('demo', d, 'voce'));
const text = JSON.stringify({ pages: demo.pages });
if (text.length > 700 * 1024) throw new Error('demo.json troppo grande');
writeFileSync(ROOT + 'samples/demo.json', text);
json('00-demo-2026', { id: '00-demo-2026', family: 'Demo: 12 mesi, tredicesima e premio', source: '../../samples/demo.json', rejected: null, docs: demo.docs });
console.log(`${CASES.length} cedolini, ${NEGATIVES.length} negativi, demo ${demo.docs.length} cedolini (${Math.round(text.length / 1024)} KB)`);
