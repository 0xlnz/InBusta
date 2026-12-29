# In busta: piano

App web che legge una busta paga italiana e la spiega. Tutto avviene nel browser: il file non viene mai inviato a nessuno.

## Principi
1. **Deterministico.** Nessun modello AI. Stesso file, stesso risultato: coordinate del testo, dizionario di voci, regole, quadratura aritmetica.
2. **Mai un numero inventato.** Ogni cifra è *letta* (con riga e pagina di origine), *calcolata* (con formula) o *non trovata*. Mai una stima spacciata per dato.
3. **Il cedolino si controlla da solo.** competenze − trattenute ± arrotondamento = netto; somma voci = totali; contributi/imponibile = aliquota plausibile; TFR ≈ utile / 13,5.
4. **Correggibile.** I layout sono centinaia: ogni campo si può correggere a mano e il report si ricalcola.
5. **Privacy.** Nessun server, nessuna libreria da CDN, nessun salvataggio.

## Flusso
file (PDF / foto) → token {testo,x,y} → righe e colonne → campi (testata, piede) + voci (corpo) → classificazione → quadratura → modello → report

- `src/io/pdf.js`     pdf.js locale → token; PDF con password
- `src/io/ocr.js`     Tesseract locale (solo scansioni e foto) → stessi token
- `src/core/*`        funzioni pure, testate in Node, senza DOM
- `src/ui/*`          dropzone, report, grafici SVG, correzione manuale

## Report
Netto, lordo e tasse · ciambella «dove va il lordo» · cascata lordo→netto · composizione delle competenze · imposte (IRPEF lorda, detrazioni, netta, addizionali, scaglione marginale) · contributi · TFR (mese, fondo) · trasferte (esente/imponibile) · straordinari (ore, importo, tariffa media) · ferie/permessi · costo azienda stimato (marcato come stima) · controlli di coerenza · andamento con più mesi · tutte le voci spiegate

## Fasi
1. Ricerca layout, norme, lessico   2. Motore + test su PDF sintetici di più layout   3. Interfaccia
4. Revisione avversaria (layout mai visti, fuzz, norme, accessibilità, grafica)   5. Correzioni e pubblicazione

## Limiti dichiarati
Non sostituisce consulente del lavoro o CAF. Layout ignoti possono richiedere correzioni manuali: l'app lo dice invece di indovinare.

## Funzioni extra (richieste in corso d'opera)
Tutte deterministiche e locali.
1. **«Fammelo vedere»**: clic su un numero del report → il cedolino originale si apre evidenziando il punto esatto da cui è stato letto.
2. **«Perché questo mese è diverso?»**: con due o più mesi, cascata delle differenze voce per voce tra i netti.
3. **«E se…?»**: simulatore: aumento lordo, ore di straordinario, versamento al fondo pensione → effetto sul netto, con formule visibili.
4. **Quanto vale il tuo tempo**: netto per ora/giorno; giorno del mese in cui smetti di lavorare per tasse e contributi.
5. **Cose da controllare**: avvisi con regola citata (totali che non tornano, aliquota anomala, ferie alte, trasferte oltre soglia, detrazioni assenti…).
6. **Vista anno**: più PDF insieme o un PDF con più mesi; totali, andamento, straordinari e TFR accumulati.
7. **TFR nel tempo**: proiezione a 5/10/20 anni con rivalutazione dichiarata e modificabile.
8. **Dizionario**: ogni voce del cedolino spiegata in parole semplici, con ricerca.
9. **Modalità discreta**: nasconde nomi e importi per mostrare lo schermo. Export CSV/JSON e stampa.
