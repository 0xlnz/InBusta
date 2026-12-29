// Lessico delle voci di cedolino. Vince la PRIMA regola che combacia con normalize(descrizione).
// Terzo elemento: la regola vale solo per quella colonna ('C' competenze, 'T' trattenute, 'F' figurativa).
import { CATEGORIES } from './categories.js';
export { CATEGORIES };

export function normalize(s) {
  s = String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[’‘`´]/g, "'");
  // sigle puntate: T.F.R. -> TFR, D.L.66 -> DL 66
  s = s.replace(/(?<![A-Z0-9.])(?:(?:[A-Z]\.){2,}[A-Z]?|[A-Z]\.[A-Z]|[A-Z]\. [A-Z]\. [A-Z]\.?)(?![A-Z0-9'])/g, m => m.replace(/[. ]/g, '') + ' ');
  s = s.replace(/(?<![A-Z0-9])((?:[A-Z]\.){2,})(?=\d)/g, m => m.replace(/\./g, '') + ' ');
  s = s.replace(/[^A-Z0-9%+]+/g, ' ').replace(/\s+/g, ' ').trim();
  // testo spaziato: S T R A O R D
  s = s.replace(/(?<![A-Z0-9])(?:[A-Z] ){2,}[A-Z](?![A-Z0-9])/g, m => m.replace(/ /g, ''));
  // contrazioni: TRATT.TO, ADD.LE, FEST.TA...
  return s.replace(/\bTRATT (TO|NTO)\b/g, 'TRATTAMENTO').replace(/\bTRATT (TA|TE)\b/g, 'TRATTENUTA').replace(/\bARR TO\b/g, 'ARROT')
    .replace(/\bADD LE\b/g, 'ADDIZ').replace(/\b(FEST|MAGG|INDENN|IND|RETR|INTEGR|CONTR|RIT|COM|REG|DETR|IMP) (TA|NE|NI|TI|LE|TO|RI|TE)\b/g, '$1');
}

// Quando la colonna non si conosce, a volte la rivela la parola usata.
export function inferSide(n) {
  if (/^(TRATTEN|TRATT\b(?! (INT|FINE|MAL|SPEC|ECON))|RECUP|REC\b|ADDEB|STORNO|RESTIT|ACCONT[OI]\b|ANTICIPI\b|ACC\b|ASSENZ)/.test(n) && !/RECUP\w* ORE|FERIE/.test(n)) return 'T';
  if (/\b(LIQUIDAT|EROGAT|MONETIZZ|LIQUID)/.test(n) || (/NON GODUT/.test(n) && !/^FEST/.test(n))) return 'C';
  return undefined;
}

/** @param {string} desc @param {'comp'|'tratt'|'info'} [side] @returns {string} categoria, o '' se nessuna regola combacia */
export function classify(desc, side) {
  const n = normalize(desc), s = side === 'comp' ? 'C' : side === 'tratt' ? 'T' : side === 'info' ? 'F' : inferSide(n);
  if (!n) return '';
  for (const [cat, re, only] of RULES) if ((!only || only === s) && re.test(n)) return cat;
  return '';
}

export const RULES = [
  ['retribuzione.base', /^(INCREMENT\w*|AUMENT\w*) (RINNOV\w*|CCNL|CONTR\w*|RETRIB\w*)/, 'C'],
  ['contributi.pubblico', /^OPERA (DI )?PREV/],
  ['indennita.varie', /PROFESSIONALE DOCENTI|\bRPD\b|\bCIA\b|INDIVIDUALE ACCESS/],
  ["tecnico.arrotondamento_imponibile", /^(ARR\w*) (DI )?IMPON|IMPON\w* (NON )?ARROT|DECONTR\w*.*IMPON/],
  ["tecnico.arrotondamento", /^(ARROT\w*|ARRO?|ARR TO)( (ATTUALE|CORRENTE|PREC\w*|MESE|MP|AP|DEL|ACCONTO|MS|NETTO|IN|DI|\w*PR|PREV|SU|BUSTA|\+|TO|TI))*$|^(ARROT\w*|ARR) .*\b(PREC\w*|ATTUALE|MESE)\b|\bARROT(OND\w*)?\b(?!.*IMPON)/],
  ["tecnico.totale", /^(TOT\w*|T0TALE)\b|^NETTO\b(?!.*(ARRETR|GIA ))|^PROGR\w*\b|^RIEPILOGO|^IMPORTO (NETTO|LORDO)$/],
  ["previdenza_complementare.dipendente", /^(CTR|CONTR\w*|QUOTA CONTR\w*)\b.*\bSU (RETR\w* )?TFR\b(?!.*(DITTA|AZI))/],
  ["previdenza_complementare.ditta", /^(CTR|CONTR\w*|QUOTA CONTR\w*)\b.*\bSU (RETR\w* )?TFR\b/],
  ["tfr.retribuzione_utile", /RETR\w* (UTILE |UTILI )?(AI FINI |PER |DEL |IL )*TFR|\bUTILE\b.*\bTFR\b|^IMP(ON\w*|LE)? (UTILE )?TFR$|^TFR IMPON|^GG .*N ?TFR/],
  ["tfr.imposta_rivalutazione", /IMP\w* (SOST\w* )?(SU )?RIV\w*|RIVAL\w*.*(17 ?%|IMP\w* SOST)/],
  ["imposte.imponibile_sostitutiva", /^(IMPON\w*|IMP LE|IMP(?! SOST)|INCREMENTI|REDDITO)\b.*(\b(SOST\w*|PDR|PREMI\w*|RINNOV\w*|DETASS\w*|AGEVOL\w*)\b|SOGG\w*.*\b(1|5|10|15) ?%)/],
  ["imposte.imponibile_separata", /^(IMPON\w*|IMP LE|IMP|REDDITO)\b.*(TASS\w* SEP\w*|\bTS\b|\bTFR\b)/],
  ["imposte.imponibile", /^RIDUZ\w* IMPON|^(IMPON\w*|IMP LE|IMP|REDDITO|PROG\w* IMP\w*).*(IRPEF|FISC\w*|TASSAB|COMPLESSIVO|ANNUO)|^IRPEF REDDITO|^REDDITO (IMPON|COMPL)|^ONERI DEDUC/],
  ["tecnico.imponibile_inail", /^IMP\w*.*INAIL|^PREMIO INAIL|^INAIL\b(?!.*(IND|INFORT|ANT))/],
  ["tecnico.imponibile_previdenziale", /^(IMPON\w*|IMP LE|IMP).*(INPS|PREV\w*|CONTR\w*|FPLD|IVS|SOC\w*|AGG)|^INPS IMPON|^MINIMALE|^MASSIMALE/],
  ["tecnico.imponibile_previdenziale", /^(IMPON\w*|IMP LE)\b/],
  ["tecnico.dati_tempo", /^(ORE|GG|GIORNI|GIORNATE|SETT\w*) (CCNL|INPS|INAIL|DETR\w*|RETR\w*|MINIM\w*|TEORIC\w*|LAVORABILI|CONTRATT\w*)$|^(GG|GIORNI) .*DETRAZ/],
  ["tfr.contributo_aggiuntivo", /(CTR\w*|CONTR\w*|RIT\w*|RECUP\w*|REC|TRATT\w*|FAP|FPLD|DETR\w*).*(0 50?\b|\bAGG\w*).*\bTFR\b|\bTFR\b.*(0 50?\b ?%?|CONTR\w* AGG|CONTRIB\w*)|CONTRIBUZIONE TFR/],
  ["imposte.tassazione_separata", /\b(IRPEF|RIT|RITENUT\w*|IMP|IMPOSTA|TASS\w*)\b.*(\b(TFR|TS)\b|TASS\w* SEP|\bSEPARATA?\b|FINE RAPP)|TASS\w* SEP\w*|\bTFR\b.*\b(IRPEF|RIT\w*|IMPOSTA)\b|IRP TS/],
  ["tfr.rivalutazione", /RIVAL\w*/],
  ["tfr.anticipo", /^(?!.*(MESE|ANNO|MATUR)).*\b(ANT\w*|ACC(ONTO)?|ACCONTI)\b.*\b(TFR|FINE RAPP)|\bTFR\b.*\b(ANT\w*|ACC(ONTO)?|ACCONTI)\b(?!.*(MESE|ANNO|MATUR))/],
  ["tfr.a_fondo", /^(?!F(ONDO|DO| DO) TFR).*\bTFR\b.*(FONDO|FONDI|F DO|FDO|FPC|FP\b|PREV\w*|TESOR\w*|COMPLEM|VERS\w*|TRASF\w*|CONFER\w*|DESTIN\w*|FONTE|COMETA|ALLIANZ|ARCA|PIP)|^(?!F(ONDO|DO| DO) TFR).*(FONDO|FDO|FPC|TESOR\w*|STORNO|VERS\w*|TRASF\w*|SMOBIL\w*).*\bTFR\b/],
  ["tfr.liquidato", /\bTFR\b.*(LIQUID\w*|EROG\w*|PAGAT\w*|NETTO|IN BUSTA|QU ?I ?R|SPETT\w*|CESS\w*|SALDO)|(LIQUID\w*|EROG\w*|PAGAM\w*|SALDO|QUIR).*\bTFR\b|TRATTAM\w* (DI )?FINE RAPP\w*|^QUIR\b|^TFR$|INDENN\w* (DI )?(ANZIANITA|FINE RAPP)/, 'C'],
  ["tfr.quota", /\bTFR\b|FINE RAPP|MATURATA NEL MESE/],
  ["imposte.mod730", /\b730\b|ASSIST\w* FISC|\b(CAF|CAAF)\b.*(CONG|RIMB)|CEDOL\w* SECCA|\bIRPEF\b.*\b(CONIUGE|DICHIAR\w*|1 ACC\w*|2 ACC\w*|(UNICO|PRIMO|SECONDO) ACC\w*)\b|\b([12]|UNICO|PRIMO|SECONDO) (RATA )?ACC\w* IRPEF|\bACC\w* IRPEF/],
  ["bonus_fiscali.somma_l207", /(SOMMA|INDENN\w*|IND|BONUS|CREDITO|TRATT\w*|IMPORTO|INTEGR\w*).*\b(L|LEGGE|LEG|N) ?(N )?207\b|\b(SOMMA|IND\w*|BONUS|CREDITO)\b.*\b(C|COM|COMMA) 4\b|SOMMA (INTEGR\w*|ESENTE|AGGIUNT\w*)|BONUS CUNEO|(CUNEO|207).*(SOMMA|ESENTE)|^(L|LEGGE) 207( 20)?( 24)?$/, 'C'],
  ["bonus_fiscali.recupero", /(RECUP\w*|REC|RESTIT\w*|RATA|TRATT\w*|STORNO|CONG\w*).*(207|TRATT\w* INT\w*|BONUS (IRPEF|RENZI|DL|L|CUNEO|80|100)|DL 66|DL 3\b|CUNEO|SOMMA INTEGR|ULT\w* DETR\w*)|^(?!.*(DETR|REDD)).*(\bL(EGGE)? 207\b|TRATT\w* INT(EGR\w*)?\b|BONUS (IRPEF|DL|L|RENZI)|\bDL (66|3)\b|SOMMA INTEGR|CUNEO)/, 'T'],
  ["imposte.detrazioni", /\b(ULT\w*|ALTRA|MAGG\w*) DETR|\bDETR(AZ\w*)?\b(?!.*(ORE|ASSENZ\w*|SCIOP\w*|GIORN\w*))|DETRFI/],
  ["bonus_fiscali.somma_l207", /\b(L|LEGGE) ?(N )?207\b|SOMMA INTEGR/],
  ["bonus_fiscali.trattamento_integrativo_turismo", /(TRATT\w*|T) INT\w* (SPEC\w*|TUR\w*|NOTT\w*|FEST\w*|LAV\w*)|TRATT\w* INTEGR\w*.*15 ?%/],
  ["bonus_fiscali.trattamento_integrativo", /(TRATT\w*|TRATTAMENTO|T) INT(EGR\w*)?\b|\bDL (N )?(66|3)( |$)|\bL(EGGE)? 21( 20)?( 20)?$|BONUS (IRPEF|RENZI|DL|80|100|L 21)|CREDITO (DL|ART 1 DL|IRPEF)|\bCUNEO\b/],
  ["imposte.addizionale_dovuta", /\bADD?(IZ\w*)?\b.*(REG\w*|COM\w*).*(DOVUT\w*|DA TRATT\w*|RESIDUO DA|ANNUA)$/],
  ["imposte.addizionale_comunale_acconto", /(ACC\w*|30 ?%).*\bADD?(IZ\w*)?( LE)?\b.*COM\w*|\bADD?(IZ\w*)?( LE)?\b.*\bCOM\w*.*(\bACC\w*|\bAC\b|30 ?%)/],
  ["imposte.addizionale_comunale", /\bADD?(IZ\w*)?\b.*\bCOM(UN\w*|LE)?\b|\bCOMUNALE\b.*\bADD\w*|IRPEF COMUNALE/],
  ["imposte.addizionale_regionale", /\bADD?(IZ\w*)?\b.*\bREG(ION\w*|LE)?\b|\bREGIONALE\b.*\bADD\w*|IRPEF REGIONALE/],
  ["imposte.addizionali", /^(RATA )?ADDIZ\w*( IRPEF| LOCALI)?$/],
  ["imposte.conguaglio", /CONG\w*.*(IRPEF|FISC\w*|IMPOST\w*|ANNO|ANNUAL\w*|ERARIO|DICEMBRE|FINE|CRED\w*|DEB\w*)|(IRPEF|FISC\w*|IMPOSTA).*CONG\w*|^CONGUAGLIO$|IRPEF.*(FINE ANNO)/],
  ["imposte.sostitutiva", /(IMP\w*|RIT\w*|IRPEF|TASS\w*|ALIQ\w*).*\bSOST(IT\w*)?\b|DETASS\w*|TASS\w* AGEV\w*|\bIMP SOST\w*/],
  ["imposte.irpef_lorda", /(IRPEF|IMP\w*|RIT\w*|RITENUT\w*) (MESE )?LORD\w*|^IRPEF (GIA )?(PAGATA|TRATTENUTA AZ\w*)|^IMPOSTA PAGATA|IMPOSTA DOVUTA/],
  ["imposte.irpef", /\bIRPEF\b|\bIRPE\b|RITENUT\w* (FISC\w*|(ALLA )?FONTE|D ?ACCONTO|ERARIAL\w*|NETTA)|^RIT (FISC\w*|NETTA|ERAR\w*|ACC\w*)|IMPOST\w* NETT\w*|IMP NETTA|COD 1001|TRATT\w* FISC\w*|^IMPOSTE?$/],
  ["previdenza_complementare.ditta", /(FPC|PREV\w* (COMPL\w*|INTEGR\w*)|F(ONDO|DO| DO) (DI )?PENS\w*|COMETA|FON ?TE\b|FONCHIM|PREVINDAI|MARIO NEGRI|PASTORE|ALIFOND\w*).*(DITTA|AZI\w*|\bAZ\b|DATORE)/],
  ["contributi.ditta", /^(CONTR\w*|CTR|QUOTA|F DO|FDO|FONDO|CASSA|ASSIST\w*|PREV\w*|META\w*|QU ?AS\w*|FASI\w*|FASDAC|EBT|F META\w*|FPC|INPS|EST|SAN\w*).*(\bC (AZ\w*|DITTA|DATORE|IMPRESA|SOC\w*)\b|\bCARICO (AZ\w*|DITTA|DAT\w*)|QUOTA (AZ\w*|DITTA|DAT\w*)|\b(DITTA|AZIENDA|AZI|DATORE)$)/],
  ["contributi.ditta_dirigenti", /SG INPS PR|SGRAVIO|SGR\w* CONTR|PROVV\w* DECONTR/],
  ["contributi.esonero", /\b(ESON\w*|ESONERO|RIDUZ\w*|DECONTR\w*|RID)\b.*(IVS|CONTR\w*|CTR|INPS|MADR\w*|FAP|\b[236] ?%|L 234|DL 48|L 197|L 213)|BONUS (MAMM\w*|MADR\w*)|DECONTRIB\w*/],
  ["contributi.ivs_aggiuntivo", /(CTR|CONTR\w*|IVS|INPS|FAP|ADD\w*).*(\bAGG\w*|\bADD(IZ\w*)?\b|\b1 ?(00 ?)?%|ECCED\w*).*|\bAGG\w* (IVS|INPS|1 ?%)|ADD\w* IVS/],
  ["contributi.fis", /\bFIS\b(?!.*(SCUOL\w*|ISTIT\w*))|(FONDO|F DO|FDO|CONTR\w*) .*INT(EGR\w*)? ?.*SAL\w*|(DLGS|D LGS) 148|FSBA|(FONDO|FDO|F DO|CONTR\w*) SOLID\w*|\bSOLIDARIETA\b.*(CONTR\w*|FONDO)/, 'T'],
  ["ammortizzatori.cig", /\bCIG\b|\bCIGO\b|\bCIGD\b|CASSA INTEGR\w*(?!.*STRAORD.*CONTR)|INTEGR\w* SALAR\w*|\bCIGS\b.*\b(IND\w*|INTEGR\w*|ORE|TRATT\w*)\b|ASSEGNO (ORDINARIO|DI INTEGR\w*|SOLID\w*)|CONTRATTO (DI )?SOLID\w*|\b(AIS|FIS)\b.*(ORE|ASSEGNO|ANTIC\w*)/, 'C'],
  ["ammortizzatori.trattenuta", /(ASSENZ\w*|ASS|TRATT\w*|DETR\w*|ORE|RID\w*).*\b(CIG[OSD]?|FIS|CASSA INTEGR\w*)\b/, 'T'],
  ["contributi.cigs", /\bCIGS\b|CASSA INTEGR\w* (GUAD\w* )?STRAORD\w*|\bCIG\b.*(CTR|CONTR\w*)|(CTR|CONTR\w*).*\bCIG\b|\bFAP 0 30?\b/],
  ["ammortizzatori.cig", /\bCIG[OD]?\b|CASSA INTEGR\w*/],
  ["contributi.fis", /^(CTR |CONTR\w* )?FIS\b(?!.*SCUOL)|INTEGR\w* SAL\w*|DLGS 148|FSBA|(FONDO|FDO|F DO|CONTR\w*) SOLID\w*/],
  ["contributi.naspi", /\bNASPI\b|\bASPI\b|DISOCC\w*/],
  ["imposte.contributi_deducibili", /PREV\w* COMPL\w* DEDUC\w*|CTR PREV COMPL|(DEDUC\w*).*(PREV\w*|FONDO|CONTR\w*)|(PREV\w*|CONTR\w*).*DEDUC\w*/],
  ["previdenza_complementare.dipendente", /\bFPC\b|PREV\w* (COMPL\w*|INTEGR\w*)|\bF(ONDO|DO| DO) ?(DI |NEG\w* |APERTO )?PENS\w*|\bCOMETA\b|\bFON ?TE\b|FONCHIM|PREVINDAI|MARIO NEGRI|\bM NEGRI\b|\bNEGRI\b|\bPASTORE\b|ALIFOND\w*|PREVIMODA|PREVEDI\b|TELEMACO|BYBLOS|PREVIAMBIENTE|PREVICOOPER|FONDAPI|FONTEMP|FONDENERGIA|FOPEN|PEGASO|PRIAMO|EUROFER|GOMMAPLASTICA|CONCRETO|\bARCO\b|FOPADIVA|LABORFONDS|SOLIDARIETA VENETO|\bASTRI\b|AGRIFONDO|FILCOOP|FONDOPOSTE|FONDAEREO|FUNDUM|MEDIAFOND|\bESPERO\b|PERSEO|SIRIO|FONDOSANITA|PREVIP|PREVAER|PREVIVOLO|\bPIP\b|FCHIM/],
  ["contributi.sanita_integrativa", /\bF(ONDO|DO| DO) ?EST\b|^EST (CONTR|QUOTA|C DIP|DIP)|META ?SALUTE|\bQU ?A ?S\b|\bQUAS\b|\bFASI(OPEN)?\b|\bFASA\b|\bFASDA(C|PI)\b|\bFASCHIM\b|SANILOG|SANI ?MODA|SANIMPRESA|SAN ?ARTI|SANEDIL|SANI IN|SANIFONDS|CADIPROF|\bFASIE\b|\bASIM\b|\bFASIV\b|FONDO (ASIM|FASIV|SALUTE|SANIT\w*|FAST)|FONDOSANI|\bENFEA\b|\bCOOP ?ERSALUTE\b|SANI?COOP|\bEMAPI\b|\bWILA\b|ASS\w* SANIT\w*|CASSA (SANIT\w*|ASSIST\w*|MUTUA)|SANITA INTEGR|POL\w* SANIT\w*|UNISALUTE|\bRSM\b|ASSIDAI|\bCAMPA\b/],
  ["contributi.bilaterale", /ENTE BIL\w*|ENTI BIL\w*|\bE ?BIL\w*|\bEB(T|IT|IPRO|INTER|NA|NTER|INCALL|ITEMP|AV|TER|TUR|M|INPROF|IN)\b|\bEBITEMP\b|CO ?AS ?CO\b|COVELCO|ADEG PMI|ASS\w* CONTRATT\w*|CONTR\w* ASS\w* CONTR\w*|\bFORMATEMP\b|QUOTA SERVIZIO CONTR\w*|\bQUADRIFOR\b|\bEBAV\b/],
  ["edilizia.cassa_edile", /CASSA EDILE|\bCE\b.*(ACC\w*|GNF)|\bGNF\b|GRATIFICA NATALIZIA (E|\+) FERIE|ACC\w* (CASSA|14 2)/],
  ["contributi.domestico", /CAS ?SA COLF|CASSACOLF/],
  ["contributi.pubblico", /INPDAP|OPERA (DI )?PREV\w*|FONDO CREDITO|GESTIONE CREDITO|\bCPDEL\b|\bCTPS\b|\bCPS\b|ENPDEP?|\bENAM\b|\bTFS\b|\bIPOST\b|\bCASSA (PENS\w*|STATO)\b|FONDO CRED/],
  ["contributi.gestione_separata", /GEST\w* SEP\w*|\bCO ?CO ?CO\b/],
  ["trattenute.assenza", /^(?!.*(CONTR|CTR|SINDAC\w* (CGIL|CISL|UIL))).*(\bASSENZ\w*|\bASS (PER|GG|ORE|MAL\w*|INF\w*|X)\b|\bFERIE\b|PERMESS\w*|\bPERM\b|\bROL\b|MALATT\w*|\bMAL\b|CARENZ\w*|INFORTUN\w*|MATERNIT\w*|DONAZ\w*|\bDON SANGUE)/, 'T'],
  ["malattia.inps", /(IND\w*|MAL\w*|INTEGR\w*).*\bINPS\b.*(MAL|50|66|80)?(?=.*MAL)|\bMAL\w*.*\bINPS\b|INPS.*\bMAL\w*/],
  ["maternita", /MATERN\w*|PATERN\w*|\bCONG\w* PAR\w*|PARENTALE|ALLATT\w*|PUERPER\w*|GRAVIDANZA|\bMAT (OBBL|FAC|INPS|C)\w*|ASTENS\w* (OBBL|FAC)\w*/],
  ["infortunio", /^(?!.*POLIZZ).*INFORT\w*|\bINF (INAIL|C DITTA)|\bINAIL\b.*(IND\w*|ANT\w*|60|75)|(IND\w*|ANT\w*).*\bINAIL\b/],
  ["permessi.donazione_sangue", /DONAZ\w*|\bDON (DI )?SANGUE|\bAVIS\b/],
  ["permessi.l104", /\b(L|LEGGE|LEG|EX|ART) ?(N )?(104|151)\b|\b104 92\b|HANDICAP|\b104\b(?=.*(PERM|GG|ORE|INPS))|(PERM\w*|GG|GIORNI).*\b104\b|CONG\w* STRAORD\w*/],
  ["permessi.congedo", /CONG\w* (MATRIM\w*|LUTTO)|MATRIMON\w*|\bLUTTO\b|\bCONG\w*\b.*(RETR\w*|FORMAT\w*|VIOLENZA)|PERM\w* (STUDIO|ELETT\w*|SIND\w*|GRAV\w*)|150 ORE|ASPETT\w* (RETR\w*)|SEGGIO|ELETTORAL\w*|\bRSU\b.*PERM/],
  ["bonus_fiscali.anf", /\bANF\b|NUCLEO FAM\w*|ASS\w* (AL |PER (IL )?|TO )?(NUCLEO|FAM\w*)|ASSEGNO UNICO|AUUF|\bAF\b.*ASS/],
  ["contributi.ivs", /\bIVS\b|\bFPLD\b|\bFAP\b|(CTR|CONTR\w*|RIT\w*|TRATT\w*).*(\bINPS\b|PREVID\w*|SOCIAL\w*|\bENPALS\b|\bFPLS\b|\bINPGI\b)|^INPS\b|C(ONTR\w*|TR) ?9 19|^PREVIDENZ\w*$/],
  ["contributi.previdenza_ferie", /(CTR|CONTR\w*).*(FERIE)|FERIE.*(CONTR\w*|DIFFER\w*)|DIFFER\w* FERIE/],
  ["trattenute.pignoramento", /PIGNOR\w*|ASSEGNO (ALIMENT\w*|DIVORZ\w*|MANTEN\w*)|MANTENIMENTO|ALIMENTI\b|SEQUESTR\w*|PROC\w* LIQUID\w*|SOVRAIND\w*/],
  ["trattenute.cessione_quinto", /CESS\w* (DEL |1 |V|QUINT\w*|5)|\bQUINTO\b|CESS\w* STIP\w*|\bCQS\b|DELEG\w* (DI )?PAG\w*|DELEGAZ\w*|^DELEGA\b|\bCESSIONE\b/],
  ["trattenute.sindacato", /SINDAC\w*|\bSIND\b|\bC ?G ?I ?L\b|\bCISL\b|\bUIL\w*\b|\bUGL\b|\bFIOM\b|\bFIM\b|\bUILM\b|FILCAMS|FISASCAT|UILTUCS|\bFILT\b|\bFIT CISL\b|CONFSAL|\bCOBAS\b|\bCUB\b|\bUSB\b|FISMIC|\bSNALS\b|\bGILDA\b|\bFABI\b|\bFIRST CISL\b|QUOTA (ASSOC\w*|ISCR\w*|CONTR\w* STRAORD\w*)|CONTR\w* STRAORD\w*|\bRSU\b/],
  ["trattenute.assenza", /SCIOP\w*|(ASS\w*|PERM\w*|ASPETT\w*|CONG\w*|ORE|GG).*(NON RETR\w*|NON LAV\w*|INGIUST\w*|NON PAG\w*|\bNR\b)|ASPETTAT\w*|(TRATT\w*|DETR\w*) (ORE|GG|GIORN\w*|ASSENZ\w*|PER ASS\w*)|\bASSENZ\w*\b|ORE (PERSE|ASSENZA)|\bRITARD\w*|SOSPENS\w*/],
  ["trattenute.multe_danni", /\bMULT[AE]\b|DISCIPLIN\w*|SANZION\w*|INFRAZ\w*|CONTRAVV\w*|RISARC\w*|\bDANN[OI]\b|AMMANCH\w*|AMMENDA|(RECUP\w*|ADDEB\w*).*\b(BENI|DIVIS\w*|BADGE|CELL\w*|TELEF\w*)/],
  ["trattenute.mensa", /(TRATT\w*|QUOTA|COSTO|ADDEB\w*|REC\w*|RIT\w*|C DIP).*(MENSA|PAST[OI]\b|TICKET\w*|BUONI (MENSA|PASTO))|^MENSA|(MENSA|PAST[OI]|TICKET\w*|BUONI (MENSA|PASTO)).*(C DIP\w*|TRATT\w*|CARICO DIP)|^STORNO.*MENSA/, 'T'],
  ["trattenute.auto", /(TRATT\w*|ADDEB\w*|QUOTA|REC\w*|CONTRIBUTO|RIMB\w*).*(\bAUTO\w*|VETTURA|NOLEGGIO|CARBUR\w*|POLIZZA|\bPARCH\w*|TELEPASS)/, 'T'],
  ["trattenute.benefit_storno", /(REC\w*|STORNO|TRATT\w*|RIT\w*|VAL\w*).*(BENEFIT|FRINGE|WELFARE|NATURA|CONV\w*)|FRINGE|\bNATURA\b|AUTO (AZ\w*|USO)|WELFARE|POLIZZ\w*|VAL\w* CONV\w*|^VITTO|^ALLOGGIO/, 'T'],
  ["trattenute.prestito", /PRESTIT\w*|FINANZIAM\w*|\bMUTUO\b|\bESPP\b|PIANO AZION\w*/],
  ["retribuzione.recupero_anticipo", /REC\w* ANT\w*( FEST\w*| RETR\w*| STIP\w*| MP| MESE\w*)*$|REC\w* (ANTIC\w*|RETR\w*) (FEST\w*|MP|MESE PREC\w*)/],
  ["trasferte.trattenuta", /TRASF\w*|\bDIARIA|MISSION\w*|NOTA SPESE|(ANT\w*|ACC\w*|REC\w*).*(SPESE|VIAGG\w*)/, 'T'],
  ["trattenute.preavviso", /PREAVV\w*/, 'T'],
  ["trattenute.recupero_mensilita", /(REC\w*|TRATT\w*|STORNO).*(13|14|TREDIC\w*|QUATTORD\w*|MENSIL\w*)|(13|14) ?MA.*REC\w*/, 'T'],
  ["trattenute.acconto", /\bACC(ONT[OI]|TO)?\b(?!.*(ACCORD|ACCANT|ACCESS))|\bANTICIP\w*|\bANT\b|GIA (PAGAT\w*|CORRISP\w*)|IMPORTO MENS SUPPL/, 'T'],
  ["fine_rapporto.preavviso", /PREAVV\w*/],
  ["fine_rapporto.ferie_non_godute", /FERIE.*(NON GOD\w*|RESID\w*|LIQ\w*|MONET\w*|SOST\w*|CESS\w*)|(IND\w*|LIQ\w*|SOST\w*|MONET\w*|RES\w*).*(FERIE|PERM\w*|\bROL\b)|(ROL|PERM\w*|EX ?FEST\w*).*(RESIDUI|LIQ\w*|MONET\w*|NON GOD\w*|PAGATI|CESS\w*)/, 'C'],
  ["fine_rapporto.incentivo_esodo", /ESODO|INC\w* ESOD\w*|TRANSAZ\w*|INCENTIVO USCITA|CONCILIAZ\w*/],
  ["tecnico.ratei", /(FERIE|PERM\w*|\bROL\b|EX ?F(EST|S)\w*|BANCA ORE|FESTIV\w*).*(MATUR\w*|RESID\w*|\bRES\b|SALDO|SPETT\w*|\bMAT\b)|^RATE[OI] (FERIE|PERM\w*|ROL)|^(MATURAT\w*|RESIDUO|GODUT[OAI]|SALDO)( AP| AC)?$|(RESID\w*|SPETT\w*) (FERIE|FEST\w*)/],
  ["straordinari.banca_ore", /\b(BANCA|B CA|BCA|B) ?ORE\b|FLESSIB\w*|RIPOS\w* COMPENS\w*|RECUP\w* ORE|CONTO ORE|ORE (A )?RECUPERO/],
  ["mensilita.tredicesima", /TREDIC\w*|\b13 ?(MA|A|ESIMA|MENS\w*|MENSILITA)\b|\bXIII\b|GRAT\w* NATAL\w*|\b13 (RATE\w*)|RATE\w* 13\b/],
  ["mensilita.quattordicesima", /QUATTORD\w*|\b14 ?(MA|A|ESIMA|MENS\w*|MENSILITA)\b|\bXIV\b|\b14 (RATE\w*)|RATE\w* 14\b/],
  ["mensilita.altre", /MENSILITA (AGG\w*|SUPPL\w*|EXTRA)|\b15 ?(MA|ESIMA)\b|QUINDICES\w*/],
  ["straordinari.supplementare", /SUPPLEM\w*|LAV\w* SUPPL\b|ORE SUPPL\b/],
  ["straordinari.straordinario", /STRAO\w*|\bSTR\b|\bSTRD?\b(?=.*(\d|FER|FEST|NOTT|DIUR))|\bORE ECCED\w*/],
  ["straordinari.turno", /\bTURN[OI]\b|TURNISTI?C?\w*|\bCICLO CONT\w*|SPEZZAT\w*/],
  ["straordinari.notturno", /NOTTURN\w*|\bNOTT\b|\bLAV\w* NOTT/],
  ["straordinari.domenicale", /^(?!FEST).*DOMENIC\w*|(MAGG\w*|LAV\w*).*\bDOM\b|RIPOSO SETT\w*/],
  ["permessi.ex_festivita", /\bEX ?(F(EST\w*|S)?)\b|FEST\w* (SOPPR\w*|ABOL\w*)|\bEXFEST\w*/],
  ["straordinari.festivo", /(MAGG\w*|LAV\w*|ORE|IND\w*|COMP\w*|PRESTAZ\w*|GIORNATE|SERV\w*).*\bFEST\w*(?! (NON )?GOD)|FEST\w*.*(LAVOR\w*|[^1] MAGG(?!IO)\w*)|\bFESTIV[OI]\b|FEST DIURN\w*|SEMIFEST\w*/],
  ["retribuzione.festivita", /\bFEST\w*/],
  ["trasferte.trasfertisti", /TRASFERTIST\w*/],
  ["trasferte.imponibile", /^(?!.*(\bNON (IMP|SOGG|TASS|ASS)|ESENT)).*(TRASF\w*|DIARIA|MISSION\w*).*(\bIMP\w*|ASSOGG\w*|TASS\w*|ECCED\w*|SOGG\w*)|^(?!.*NON IMP).*(IMP\w*|ECCED\w*).*TRASF\w*/],
  ["trasferte.trasferimento", /TRASFERIM\w*|PRIMA SISTEM\w*/],
  ["trasferte.rimborso_km", /CHILOM\w*|\bKM\b|\bRIMB\w*.*\bACI\b/],
  ["trasferte.indennita", /TRASF(ERT\w*)?\b|DIARI[AE]|MISSION[EI]\b|FUORI SEDE/],
  ["benefit.rimborso_utenze", /RIMB\w*.*(UTENZ\w*|BOLLETT\w*|AFFITT\w*)/],
  ["trasferte.rimborso_spese", /\bRIMB\w*|PIE DI LISTA|NOTA SPESE|SPESE (NON )?DOCUM\w*|SPESE (VIAGG\w*|VITTO|TRASP\w*)|TRASP\w* (PUBBL\w*|ABBON\w*)/],
  ["indennita.mensa", /(IND\w*|SOST\w*).*\bMENSA\b/],
  ["benefit.buoni_pasto", /BUON[IO] PAST\w*|BUON[IO] MENSA|TICKET\w*|(IND\w*|SOST\w*).*MENSA|\bPASTI?\b|\bMENSA\b/],
  ["benefit.auto", /(AUTO\w*|VETTURA|VEICOLO|\bCAR\b).*(PROM\w*|AZIEND\w*|USO|BENEFIT|FRINGE|CONV\w*)|(BENEFIT|FRINGE|USO PROM\w*|VAL\w* CONV\w*).*(\bAUTO\w*|\bCAR\b|VETTURA)|USO PROMISC\w*|^AUTO$/],
  ["benefit.polizza", /POLIZZ\w*|ASSICURAZ\w*|\bTCM\b/],
  ["benefit.welfare", /WELFARE|FLEX\w* BENEF\w*|CREDITO WELF\w*/],
  ["benefit.fringe", /FRINGE|BENEFIT\w*|IN NATURA|BUON[IO] (ACQ\w*|SPESA|BENZ\w*|CARB\w*|REGALO)|GIFT|STOCK|\bRSU\b|AZIONI\b|VAL\w* CONV\w*|ALLOGGIO|\bVITTO\b/],
  ["premi.risultato", /PREMI?O? .*(RIS\w*|PROD\w*|PART\w*)|\bPDR\b|\bPREM\w* (RIS\w*|PROD\w*)|PARTECIPAZ\w* (UTILI|AGLI)|\bEVR\b|ELEM\w* VARIAB\w*|\bPDP\b/],
  ["retribuzione.arretrati", /ARRETR\w*|\bARR\b.*(CCNL|RINN\w*|RETR\w*|CONTR\w*|AC\b|AP\b)|DIFF\w* (RETR\w*|PAGA|CONTR\w*)|^CONG\w* (RETR\w*|PAGA)|RECUPERO CONTRATT\w*|\bTR\w* GEN\b|^STORNO$/],
  ["premi.una_tantum", /UNA ?TANTUM|\bU TANTUM\b|\bUT CCNL\b/],
  ["retribuzione.elemento_perequativo", /PEREQ\w*|ELEM\w* (DI )?GARANZIA|\bEGR\b|\bEPA\b/],
  ["retribuzione.vacanza_contrattuale", /VACANZ\w* CONTR\w*|\bIVC\b/],
  ["premi.provvigioni", /PROVVIG\w*|COMMISSION[IE]\b|\bMBO\b|INCENTIV\w*|OBIETTIV\w*|SALES|VENDIT\w*/],
  ["malattia.carenza", /CARENZ\w*/],
  ["malattia.azienda", /(INTEGR\w*|IND\w*|C DITTA|C AZ\w*|CARICO).*\bMAL\w*\b|\bMAL(ATT\w*)?\b.*(C DITTA|DITTA|AZI\w*|INTEGR\w*|C AZ\b|100 ?%)|INTEGR\w* (RICOV\w*|EVENTO)|LORDIZZ\w*/],
  ["malattia.generica", /MALATT\w*|\bMAL\b|RICOVERO|^VISIT\w* MED\w*/],
  ["ferie", /\bFERIE\b|\bFER GOD/],
  ["permessi.rol", /\bROL\b|RIDUZ\w* ORAR\w*|\bPAR\b/],
  ["permessi.altri", /PERMESS\w*|\bPERM\b/],
  ["retribuzione.superminimo", /SUPER ?MIN\w*|\bS MIN(IMO)?\b|\bSUPERM\b|\bSUP (ASS\w*|IND\w*|N ASS\w*|NON ASS\w*)|AD PERSONAM|ASSORBIB\w*|\bASS\w* (PERS\w*|SUPPL\w*)/],
  ["retribuzione.scatti", /SCATT[OI]\b|AUM\w* PERIOD\w*|ANZIANITA|\bRIA\b|\bSCAT\b/],
  ["retribuzione.contingenza", /CONTING\w*|INTEGRATIVA SPECIALE|\bIIS\b|\bEX CONT\b/],
  ["retribuzione.edr", /\bEDR\b|ELEM\w* DISTINT\w*|\bEL DIS\w*/],
  ["retribuzione.altri_elementi", /(TERZO|3) EL\w*|EL\w* (TERR\w*|PROV\w*|RETR\w*|AGG\w*)|SAL\w* PROV\w*|TERRITOR\w*|PROFESSIONALE DOCENTI|\bRPD\b|\bCIA\b|INDIVIDUALE ACCESS\w*|\bAPE\b|PROFESS\w* EDILE|FONDO (D )?ISTIT\w*|FIS SCUOLA/],
  ["indennita.reperibilita", /REPERIB\w*|PRONTA DISP\w*/],
  ["indennita.cassa", /(IND\w*).*(CASSA|DENARO|CASS\b)/],
  ["indennita.non_concorrenza", /CONCORRENZ\w*/],
  ["indennita.varie", /^IND(EN\w*)?\b|\bINDENN\w*|DISAGIO|RISCHIO|MAGGIORAZ\w*|\bMAGG\b|LAVORO AGILE|SMART ?WORK\w*|\bCOMPENS[OI]\b/],
  ["retribuzione.anticipo", /^(ANTICIP\w*|ANT|ACCONTO) (RETR\w*|FEST\w*|STIP\w*|MENS\w*)/],
  ["retribuzione.base", /RETR(IB\w*)?\b|\bPAGA\b|STIPEND\w*|SALARI\w*|\bMINIMO\b|\bTABELL\w*|LAV\w* ORDIN\w*|ORE (ORD\w*|LAV\w*)|GIORNATE (LAV\w*|ORD\w*)|\bORDINARI[AEO]\b|CONGLOB\w*|\bCOMPETENZE (DEL )?MESE/],
  ["premi.bonus", /\bPREM\w*|\bBONUS\b|GRATIF\w*|LIBERALIT\w*|\bREGALO\b/],
  ["contributi.altri", /^(CTR|CONTRIB\w*|CONTR)\b|\bCONTRIB\w*|^FONDO\b|^FDO\b|^F DO\b/],
  ["trattenute.varie", /^(TRATT\w*|RITENUT\w*|RIT|RECUP\w*|REC|ADDEB\w*|STORNO)\b/],
  ["competenze.varie", /^(INTEGR\w*|ALTR[EI] COMP\w*|COMPET\w*|ASSEGN\w*|EROGAZ\w*)\b/],
];
