# In busta

Trascini la busta paga nella pagina e ottieni un report: dove finisce ogni euro, com'è fatto il lordo, quanto pagano gli straordinari, che cosa resta di ferie e TFR.

Tutto avviene nel browser. Nessun server riceve il file, niente viene salvato e la lettura non usa intelligenza artificiale: lo stesso PDF dà sempre lo stesso risultato. Le foto e le scansioni passano da un riconoscimento ottico del testo (Tesseract), anch'esso locale.

## Avvio

```bash
npm start
```

Poi apri http://localhost:4173. Serve Node 22 e nessuna installazione: le librerie sono in `vendor/`. L'app è fatta di soli file statici, quindi funziona su qualunque hosting.

## GitHub Pages

In **Settings → Pages** scegli *Deploy from a branch*, ramo `main`, cartella `/ (root)`. Non c'è nessuna build: i percorsi sono relativi e `.nojekyll` fa servire i file così come sono. Il sito di Pages è di norma pubblico anche se il repository è privato.

## Che cosa fa

- **Report**: grafici a torta su netto, contributi, imposte e composizione del lordo; passaggio dal lordo al netto; imposte, contributi, straordinari, trasferte, ferie e permessi, TFR.
- **Fonte di ogni numero**: tocca una cifra e si apre il cedolino con il punto evidenziato. Se è sbagliata la correggi e il report si ricalcola.
- **Cose da controllare**: regole fisse confrontano il cedolino con aliquote e limiti di legge e mostrano il conto fatto.
- **Più mesi**: vista dell'anno e spiegazione, voce per voce, di perché un netto è diverso da un altro.
- **E se…?**: stima del netto con un aumento, più straordinari o un versamento al fondo pensione.
- **Dizionario** delle voci, modalità discreta, stampa ed esportazione in CSV o JSON.

## Come legge

1. `src/io` estrae le parole con la loro posizione (pdf.js, oppure Tesseract se il testo manca).
2. `src/core/layout.js`, `table.js` e `fields.js` ricostruiscono righe, colonne e riquadri.
3. `src/core/lexicon.js` assegna una categoria a ogni voce.
4. `src/core/analyze.js` fa quadrare i conti: competenze meno trattenute deve dare il netto al centesimo. Ciò che non quadra viene segnalato.

Ogni valore è *letto*, *calcolato* o *non trovato*. Un valore mancante non diventa mai zero.

Il contratto tra i moduli è in [ARCHITECTURE.md](ARCHITECTURE.md), il piano in [PLAN.md](PLAN.md).

## Limiti

- Il motore è provato su cedolini **sintetici** in 11 famiglie di moduli (stile Zucchetti, TeamSystem, Sistemi, ADP storico, NoiPA, colf, LUL e altri) e su pochi esempi pubblici. Non è stato provato su cedolini di persone reali.
- Per INAZ, Ranocchi, Wolters Kluwer, Dylog, SAP e per i moduli ADP recenti non avevo esempi: li legge il motore generico, senza garanzie.
- I parametri fiscali coprono gli anni 2023-2026 e sono raccolti da fonti secondarie. Vanno riscontrati sui testi ufficiali prima di un uso professionale.
- Le stime sono indicate come tali. Per contestazioni servono consulente del lavoro, patronato o CAF.

## Test

```bash
npm test
```

Il corpus in `test/fixtures` contiene solo persone e aziende inventate. `npm run fixtures` lo rigenera in modo identico.

## Licenze di terzi

pdf.js e Tesseract.js (Apache 2.0), Schibsted Grotesk (OFL). I testi sono in `vendor/`.
