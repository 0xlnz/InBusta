# In busta: contratto tra moduli

Vanilla ES modules, niente build, niente framework, niente rete. UI in italiano. Browser recenti + Node 22 (`node --test`).
`src/core/*` è puro (no DOM, no fetch, no Date.now nei risultati). Importi in euro come Number arrotondati ai centesimi (`round2`).

## Token (input del motore)
`Page = { n, width, height, tokens: Token[], source: 'pdf'|'ocr'|'demo' }` (punti PDF, origine in alto a sinistra, y verso il basso)
`Token = { text, x, y, w, h, base, fs, ang:0 }`: una parola per token (y = bordo alto, base = linea di base).

## `src/core/analyze.js`
`analyze(pages) -> { docs: Payslip[], rejected: null | { kind, message } }` (un file può contenere più cedolini)

```
Ref = { page, x, y, w, h }                      // dove è stato letto, in punti
Val = { v: number|null, how: 'letto'|'calcolato'|'manuale', ref?: Ref, formula?: string, ok?: boolean }
      // v null / campo assente (undefined) = non trovato. MAI trattarlo come zero.
Payslip = {
  id, software: string|null,
  period: { month:1-12|null, year:number|null, label:'Marzo 2026', kind:'mensile'|'tredicesima'|'quattordicesima'|'aggiuntivo', ref? },
  person: { nome?, cf?, matricola?, qualifica?, livello?, ccnl?, assunzione? }, company: { nome?, cf? },   // stringhe {v, ref}
  totals: { competenze:Val, trattenute:Val, netto:Val, arrPrec?:Val, arrAtt?:Val },
  bases: { inps?:Val, fiscale?:Val, irpefLorda?:Val, detrazioni?:Val, irpefNetta?:Val },
  tfr: { quota?:Val, utile?:Val, fondo?:Val /*al 31/12*/, quotaAnno?:Val, rivalutazione?:Val, aFondo?:Val /*versato a fondo pensione*/ },
  leave: [ { kind:'ferie'|'rol'|'exfest'|'permessi'|'bancaore', label, unit:'ore'|'giorni'|null, prev?:Val, accrued?:Val, used?:Val, balance?:Val } ],
  payElements: [ { label, v, ref } ],            // paga base, contingenza, scatti, superminimo…
  items: [ Item ],
  buckets: Buckets, checks: [Check], confidence: 0..1, warnings: [string]
}
Item = { id, code, desc, qty:number|null, unit:'ore'|'giorni'|'%'|null, base:number|null, amount:number (positivo=come stampato, può essere negativo),
         side:'comp'|'tratt'|'info', cat:'straordinari.notturno'…, group, ref, synthetic?:true /* da riquadro, non da riga */ }
   // 'info' = stampata ma fuori dai totali (imponibili, detrazioni, IRPEF lorda, quote TFR…)
group (comp):  'base'|'straordinari'|'trasferte'|'mensilita'|'assenze'(ferie, permessi, malattia, maternità…)|'premi'|'indennita'|'benefit'|'crediti'(bonus fiscali, 730)|'altro'
group (tratt): 'contributi'|'imposte'|'previdenza'|'trattenute'
Buckets = { comp: {group: euro}, tratt: {group: euro}, irpef, addizionali, sostitutiva, inps, straordinariOre:number|null, straordinariEuro, trasferteEsenti, trasferteImponibili, unexplainedComp, unexplainedTratt }
Check = { id, level:'ok'|'warn'|'info', title, detail }
```
Lo schema delle categorie (`cat`) è `src/core/lexicon.js` → `CATEGORIES: { [cat]: { group, label, side } }`, `classify(desc) -> cat`.

## `src/core/tax.js`
`TAX[year]` parametri 2023–2026 (solo legge in vigore; 2027 assente, usa il 2026 dichiarandolo). `paramsFor(year) -> { year, approx:boolean, ...}`
`annualTax({ year, imponibile, giorni=365 }) -> { lorda, detrazione, ulteriore, trattamentoIntegrativo, sommaIntegrativa, netta }`
`marginalRate({year, imponibile, inpsRate}) -> { irpef, effettiva }`
`simulate({ year, monthlyInps, inpsRate, months, ral, addizionaliRate }, change) -> { before, after, deltaNettoAnno, deltaNettoMese, steps:[{label, value}] }`
   `change = { ralDelta?, straordinari?: { ore, tariffaOraria }, fondoPensione?: { percent } }`
`projectTfr({ fondo, quotaAnnua, anni, inflazione }) -> [{ anno, saldo }]` · `employerCost({ competenze, tfr }) -> stima con ipotesi dichiarate`

## `src/core/insights.js`
`insights(payslip, others=[]) -> [{ id, tone:'good'|'warn'|'info', title, body, ref?, rule? }]`: solo regole, niente opinioni inventate.
`compare(a, b) -> { deltaNetto, steps:[{ label, group, delta }] }` (somma degli step = deltaNetto, al centesimo; l'eventuale resto è uno step «Altro»)
`yearView(payslips) -> { months:[…], totals:{…} }`

## `src/core/glossary.js`
`GLOSSARY: [{ id, term, short, long, cats:[cat] }]`, `explain(item) -> { term, short, long } | null`

## `src/core/export.js` `toCSV(payslips)`, `toJSON(payslips)` (separatore `;`, virgola decimale, neutralizza =+-@ nelle celle testo)

## `src/io/pdf.js` `openFile(file, { password, onProgress }) -> { pages, renderPage(n, canvas, scale), needsPassword?, usedOcr }`
