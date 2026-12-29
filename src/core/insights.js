// Regole di lettura del cedolino: cose da controllare, confronto tra mesi, vista anno. Funzioni pure.
// Principi: un dato mancante non è zero; una situazione insolita ma legittima non è un errore;
// ogni stima è chiamata stima e dice da cosa parte.
import { annualTax, euro, marginalRate, paramsFor, perc, round2 } from './tax.js';

// ---------------------------------------------------------------- lettura prudente del modello

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
/** Valore di un Val, oppure null. */
const num = (x) => (isNum(x?.v) ? x.v : null);
const somma = (a, f = (x) => x) => round2(a.reduce((s, x) => s + f(x), 0));
const nf = (n, d = 2) => (n < 0 ? '\u2212' : '') + Math.abs(n).toFixed(d).replace(/\.?0+$/, '').replace('.', ',');
const plur = (n, uno, molti) => `${nf(n)} ${n === 1 ? uno : molti}`;
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const giorniDelMese = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

const itemsOf = (p) => (Array.isArray(p?.items) ? p.items.filter((i) => i && typeof i.cat === 'string' && isNum(i.amount)) : []);
const periodoDi = (p) => p?.period ?? {};
/** Chiave per non contare due volte lo stesso cedolino caricato in due file. */
const chiaveDoc = (p) => {
  const t = periodoDi(p);
  if (!t.month && !t.year) return null;
  return [t.year, t.month, t.kind, num(p.totals?.netto), num(p.totals?.competenze), p.company?.nome?.v ?? '', p.person?.cf?.v ?? p.person?.nome?.v ?? ''].join('|');
};
/** Chi è l'intestatario: codice fiscale e nome normalizzato (l'ordine nome/cognome non conta). */
const identita = (p) => ({ cf: norm(p?.person?.cf?.v).replace(/[^A-Z0-9]/g, ''), nome: norm(p?.person?.nome?.v).split(/[^A-Z]+/).filter(Boolean).sort().join(' ') });
/** Vero se i due cedolini possono essere della stessa persona. Senza dati per distinguerli si assume di sì. */
export function samePerson(a, b) {
  const x = identita(a), y = identita(b);
  if (x.cf && y.cf && x.cf === y.cf) return true;
  if (x.nome && y.nome) return x.nome === y.nome;
  return !(x.cf && y.cf);
}
/** Divide i cedolini per persona, nell'ordine in cui compaiono: [{ nome, list }]. */
export function groupPeople(list) {
  const out = [];
  for (const p of list) { const g = out.find((q) => samePerson(q.list[0], p)); if (g) g.list.push(p); else out.push({ nome: p?.person?.nome?.v ?? null, list: [p] }); }
  return out;
}
function senzaDoppioni(list) {
  const visti = new Set(), out = [];
  for (const p of list) {
    if (!p) continue;
    const k = chiaveDoc(p);
    if (k !== null && visti.has(k)) continue;
    if (k !== null) visti.add(k);
    out.push(p);
  }
  return out;
}

/** Tutto ciò che le regole usano, calcolato una volta. I campi sconosciuti restano null. */
function contesto(p, others) {
  const items = itemsOf(p), per = periodoDi(p), b = p?.buckets ?? {};
  const trova = (re, side) => items.filter((i) => re.test(i.cat) && (!side || i.side === side));
  const comp = num(p?.totals?.competenze), tratt = num(p?.totals?.trattenute), netto = num(p?.totals?.netto);
  const esenti = isNum(b.trasferteEsenti) ? b.trasferteEsenti : somma(trova(/^trasferte\.(indennita|rimborso_km|rimborso_spese)/, 'comp'), (i) => i.amount);
  const gruppo = (g) => (isNum(b.tratt?.[g]) ? b.tratt[g] : null);
  const mensile = (per.kind ?? 'mensile') === 'mensile' && !trova(/^fine_rapporto|^tfr\.liquidato/, 'comp').length;
  const conMensilita = trova(/^mensilita\./, 'comp').length > 0;
  const fiscale = num(p?.bases?.fiscale), inps = num(p?.bases?.inps);
  const domestico = trova(/^contributi\.domestico$/).length > 0;

  // Aliquota contributiva: prima quella stampata sulla riga, poi importo / base.
  let aliquota = null, aliquotaRef;
  const ivs = trova(/^contributi\.ivs$/, 'tratt')[0];
  if (ivs) {
    const plausibile = (r) => isNum(r) && r > 0.01 && r < 0.2;
    const base = isNum(ivs.base) && ivs.base > 100 ? ivs.base : null;
    const daRiga = ivs.unit === '%' && isNum(ivs.qty) ? ivs.qty / 100 : base ? ivs.amount / base : null;
    const minori = somma(trova(/^contributi\.(cigs|fis)$/, 'tratt'), (i) => i.amount);
    if (plausibile(daRiga)) aliquota = daRiga + (inps > 0 ? minori / inps : base ? minori / base : 0);
    else if (inps > 0 && !conMensilita && plausibile(ivs.amount / inps)) aliquota = (ivs.amount + minori) / inps;
    aliquotaRef = ivs.ref;
  }

  const anno = per.year ?? null;
  const stessoAnno = senzaDoppioni([p, ...others.filter((o) => o && periodoDi(o).year === anno && samePerson(p, o))]);
  return {
    p, items, trova, comp, tratt, netto, esenti, gruppo, mensile, conMensilita, fiscale, inps, domestico, aliquota, aliquotaRef,
    mese: per.month ?? null, anno, kind: per.kind ?? 'mensile', params: paramsFor(anno), stessoAnno: anno ? stessoAnno : [p],
    b, contributi: gruppo('contributi'), imposte: gruppo('imposte'),
    tassabile: comp !== null ? round2(comp - esenti) : null,
    // Reddito annuo ipotetico se tutti i mesi fossero come questo: con 12 e con 14 mensilità.
    annuo: mensile && !conMensilita && fiscale > 0 ? { min: round2(fiscale * 12), max: round2(fiscale * 14) } : null,
    conNota: (t) => (paramsFor(anno).approx ? `${t} ${paramsFor(anno).nota}` : t),
  };
}

// ---------------------------------------------------------------- regole
// Ogni regola: { id, peso (utilità, più alto prima), run(c) → null | { tone, title, body, ref?, rule? } }

const REGOLE = [
  { id: 'totali', peso: 100, run(c) {
    const avvisi = (c.p.checks ?? []).filter((k) => k?.level === 'warn');
    if (avvisi.length) return { tone: 'warn', title: 'I conti letti non tornano del tutto', body: `${avvisi.map((k) => `${k.title}. ${k.detail ?? ''}`.trim()).join(' ')} Di solito è una riga letta male o non riconosciuta: confronta le cifre con il cedolino prima di usare il report.`, ref: c.p.totals?.netto?.ref, rule: 'Competenze − trattenute ± arrotondamento = netto' };
    if ((c.p.checks ?? []).length || c.comp === null || c.tratt === null || c.netto === null) return null;
    const t = c.p.totals, prec = num(t.arrPrec) ?? 0, att = num(t.arrAtt) ?? 0, arr = isNum(t.arrotondamento) ? t.arrotondamento : 0;
    const base = c.comp - c.tratt;
    const ok = [arr, 0, att, -att, prec, -prec, att - prec, att + prec, prec - att, -att - prec].some((x) => Math.abs(base + x - c.netto) <= 0.02);
    return ok ? null : { tone: 'warn', title: 'Il netto non torna con i totali letti', body: `${euro(c.comp)} meno ${euro(c.tratt)} fa ${euro(base)}, ma il netto letto è ${euro(c.netto)}. Di solito è una cifra letta male: controlla i tre totali sul cedolino.`, ref: t.netto.ref, rule: 'Competenze − trattenute ± arrotondamento = netto' };
  } },

  { id: 'bonus-soglia', peso: 95, run(c) {
    if (!c.annuo) return null;
    const ti = c.trova(/^bonus_fiscali\.trattamento_integrativo$/, 'comp')[0], som = c.trova(/^bonus_fiscali\.somma_l207$/, 'comp')[0];
    const s = c.params.integrativo.soglia2, lim = c.params.cuneo?.somma.limite;
    if (som && lim && c.annuo.min > lim) return { tone: 'warn', title: 'La somma integrativa potrebbe essere richiesta indietro', body: c.conNota(`Spetta fino a ${euro(lim)} di reddito annuo. Se lavorassi tutto l'anno con un imponibile come quello di questo mese arriveresti almeno a ${euro(c.annuo.min)}. Se invece questo mese è più alto del solito o hai lavorato solo una parte dell'anno, può essere corretto. Il conto definitivo si fa con il conguaglio.`), ref: som.ref, rule: 'L. 207/2024, art. 1, commi 4-7' };
    if (ti && c.annuo.min > s) return { tone: 'warn', title: 'Il trattamento integrativo potrebbe essere richiesto indietro', body: c.conNota(`Oltre ${euro(s)} di reddito annuo non spetta. Se lavorassi tutto l'anno con un imponibile come quello di questo mese arriveresti almeno a ${euro(c.annuo.min)}. Se questo mese è più alto del solito o hai lavorato solo una parte dell'anno, può essere corretto. Puoi chiedere al datore di non applicarlo in anticipo.`), ref: ti.ref, rule: 'DL 3/2020, art. 1' };
    return null;
  } },

  { id: 'recupero-bonus', peso: 93, run(c) {
    const r = c.trova(/^bonus_fiscali\.recupero$/, 'tratt');
    if (!r.length) return null;
    return { tone: 'warn', title: `Ti è stato tolto un bonus fiscale: ${euro(somma(r, (i) => i.amount))}`, body: 'Succede quando il reddito dell\'anno risulta diverso da quello previsto. Se il recupero totale supera 60 euro è diviso in rate: otto per il trattamento integrativo, dieci per la somma integrativa e l\'ulteriore detrazione. Controlla che il totale recuperato non superi quanto hai ricevuto.', ref: r[0].ref, rule: 'DL 3/2020, art. 1; L. 207/2024, art. 1, c. 7' };
  } },

  { id: 'trasferte-limite', peso: 92, run(c) {
    const lim = c.params.trasferte;
    const giornate = c.trova(/^trasferte\.indennita$/, 'comp').filter((i) => i.unit === 'giorni' && i.qty > 0 && i.amount > 0).map((i) => ({ i, g: i.amount / i.qty }));
    if (!giornate.length) return null;
    const { i, g } = giornate.reduce((a, x) => (x.g > a.g ? x : a));
    const estero = /ESTER|\bUE\b/.test(norm(i.desc)), italia = /ITALIA/.test(norm(i.desc));
    const max = estero ? lim.estero : lim.italia, giorni = plur(i.qty, 'giorno', 'giorni'), rule = 'Art. 51, c. 5, TUIR: 46,48 euro al giorno in Italia, 77,47 all\'estero, ridotti se vitto o alloggio sono rimborsati';
    if (g > lim.estero + 0.02 || (italia && g > lim.italia + 0.02)) return { tone: 'warn', title: `Trasferta di ${euro(g)} al giorno: supera la quota esente`, body: `${euro(i.amount)} per ${giorni}. Fino a ${euro(max)} al giorno non si pagano tasse e contributi; la parte oltre deve comparire tra gli imponibili. Controlla che sia divisa in quota esente e quota tassata, sulla stessa riga o su un'altra.`, ref: i.ref, rule };
    if (g > max + 0.02) return { tone: 'info', title: `Trasferta di ${euro(g)} al giorno`, body: `È sopra il limite esente per l'Italia (${euro(lim.italia)}) e sotto quello per l'estero (${euro(lim.estero)}). Se la trasferta era in Italia, la parte oltre il limite è tassata.`, ref: i.ref, rule };
    return { tone: 'good', title: `Trasferta entro la quota esente: ${euro(g)} al giorno`, body: `${euro(i.amount)} per ${giorni}. Il limite pieno è ${euro(max)} al giorno; scende di un terzo se vitto o alloggio sono rimborsati o forniti, di due terzi se lo sono entrambi.`, ref: i.ref, rule };
  } },

  { id: 'ferie-saldo', peso: 90, run(c) {
    const f = (c.p.leave ?? []).find((l) => l?.kind === 'ferie' && num(l.balance) !== null);
    if (!f) return null;
    const s = num(f.balance), u = f.unit, rule = 'D.Lgs. 66/2003, art. 10: almeno quattro settimane l\'anno, due nell\'anno di maturazione e le altre entro i 18 mesi successivi';
    const quanto = `${nf(s)}${u ? ` ${u}` : ''}`;
    if (s < 0) return { tone: 'info', title: `Hai usato più ferie di quelle maturate: saldo ${quanto}`, body: 'È normale se hai preso ferie in anticipo: il saldo risale mese per mese. Se il rapporto finisce con un saldo negativo, i giorni in più possono essere trattenuti.', ref: f.balance.ref, rule };
    const settimane = u === 'giorni' ? s / 5 : u === 'ore' ? s / 40 : null;
    if (settimane === null || settimane <= 4) return null;
    const prev = num(f.prev);
    return { tone: settimane > 6 ? 'warn' : 'info', title: `Hai molte ferie da usare: ${quanto}`, body: `Sono circa ${nf(settimane, 1)} settimane, contando ${u === 'ore' ? '40 ore' : '5 giorni'} a settimana. ${prev > 0 ? `Di queste, ${nf(prev)} ${u} arrivano da periodi precedenti. ` : ''}Le quattro settimane minime non si possono convertire in denaro durante il rapporto: vanno godute, due nell'anno e le altre entro 18 mesi dalla fine dell'anno. Il contratto collettivo può prevedere tempi diversi.`, ref: f.balance.ref, rule };
  } },

  { id: 'quota-tasse', peso: 88, run(c) {
    if (c.tassabile === null || c.tassabile <= 0 || c.contributi === null || c.imposte === null || c.contributi < 0 || c.imposte < 0) return null;
    const q = (c.contributi + c.imposte) / c.tassabile;
    if (q <= 0 || q > 0.8) return null;
    return { tone: 'info', title: `Tasse e contributi prendono il ${perc(q, 1)} delle competenze`, body: `Su 100 euro, ${nf(c.contributi / c.tassabile * 100, 1)} sono contributi e ${nf(c.imposte / c.tassabile * 100, 1)} imposte. Il conto è (${euro(c.contributi)} + ${euro(c.imposte)}) ÷ ${euro(c.tassabile)}${c.esenti > 0 ? `, senza ${euro(c.esenti)} di trasferte e rimborsi` : ''}. I contributi non sono solo un costo: costruiscono la pensione.` };
  } },

  { id: 'aliquota-marginale', peso: 86, run(c) {
    if (!c.annuo || c.domestico || c.anno === null) return null;
    const al = c.aliquota !== null && c.aliquota > 0.04 && c.aliquota < 0.12 ? c.aliquota : 0.0919;
    const a = marginalRate({ year: c.anno, imponibile: c.annuo.min, inpsRate: al }), b = marginalRate({ year: c.anno, imponibile: c.annuo.max, inpsRate: al });
    const irpef = a.irpef === b.irpef ? `l'aliquota IRPEF sull'ultimo euro è il ${perc(a.irpef)}` : `l'aliquota IRPEF sull'ultimo euro sta tra il ${perc(a.irpef)} e il ${perc(b.irpef)}`;
    const lo = Math.round(Math.min(1 - a.effettiva, 1 - b.effettiva) * 100), hi = Math.round(Math.max(1 - a.effettiva, 1 - b.effettiva) * 100);
    return { tone: 'info', title: lo === hi ? `Di 100 euro lordi in più te ne restano circa ${lo}` : `Di 100 euro lordi in più te ne restano tra ${lo} e ${hi} circa`, body: c.conNota(`Stima: con 12-14 mensilità come questa l'imponibile annuo starebbe tra ${euro(c.annuo.min)} e ${euro(c.annuo.max)}, dove ${irpef}. A questa si aggiungono i contributi e le detrazioni che calano al crescere del reddito. Le addizionali regionale e comunale sono escluse. L'aliquota più alta colpisce solo la parte in più, mai tutto lo stipendio.`), ref: c.p.bases?.fiscale?.ref, rule: 'Artt. 11 e 13 TUIR' };
  } },

  { id: 'acconto', peso: 85, run(c) {
    const a = c.trova(/^trattenute\.acconto$/, 'tratt'), t = somma(a, (i) => i.amount);
    if (!a.length || t <= 0 || c.netto === null) return null;
    return { tone: 'info', title: `Nel netto mancano ${euro(t)} che hai già ricevuto`, body: `È un acconto, non un costo. Per confrontare questo mese con gli altri considera ${euro(c.netto)} + ${euro(t)} = ${euro(c.netto + t)}.`, ref: a[0].ref };
  } },

  { id: 'straordinario-tariffa', peso: 84, run(c) {
    const ore = isNum(c.b.straordinariOre) ? c.b.straordinariOre : null, eu = isNum(c.b.straordinariOreEuro) ? c.b.straordinariOreEuro : isNum(c.b.straordinariEuro) ? c.b.straordinariEuro : null;
    if (!(ore > 0) || !(eu > 0)) return null;
    const media = eu / ore;
    const riga = c.trova(/^retribuzione\.base$/, 'comp').find((i) => i.unit === 'ore' && i.base > 3 && i.base < 200);
    const elem = (c.p.payElements ?? []).find((e) => /ORARI/.test(norm(e?.label)) && e.v > 3 && e.v < 200);
    const base = riga?.base ?? elem?.v ?? null;
    const ref = c.trova(/^straordinari\./, 'comp')[0]?.ref;
    const testa = `${euro(eu)} ÷ ${plur(ore, 'ora', 'ore')} = ${euro(media)} lordi l'ora.`;
    if (base === null) return { tone: 'info', title: `Le ore extra valgono in media ${euro(media)} lordi`, body: `${testa} Non trovo la paga oraria ordinaria, quindi non posso calcolare la maggiorazione.${c.b.sostitutiva > 0 ? '' : ' Su questa somma si pagano contributi e IRPEF.'}`, ref };
    const diff = media / base - 1;
    if (diff < -0.02) return { tone: 'info', title: 'Le righe di lavoro extra valgono meno della paga oraria', body: `${testa} La paga ordinaria è ${euro(base)}. Di solito significa che la riga contiene solo la maggiorazione e che la paga base di quelle ore è su un'altra riga, oppure che le ore sono finite in banca ore.`, ref };
    return { tone: 'info', title: `Le ore extra valgono in media il ${perc(diff, 0)} in più`, body: `${testa} La paga ordinaria è ${euro(base)}. La percentuale corretta dipende dal contratto collettivo e dal tipo di ore: diurne, notturne o festive.`, ref, rule: 'D.Lgs. 66/2003, art. 5: maggiorazioni fissate dai contratti collettivi' };
  } },

  { id: 'straordinario-anno', peso: 83, run(c) {
    const con = c.stessoAnno.filter((p) => isNum(p.buckets?.straordinariOre));
    if (!con.length || c.anno === null) return null;
    const tot = somma(con, (p) => p.buckets.straordinariOre);
    if (tot <= 0) return null;
    const mesi = new Set(c.stessoAnno.filter((p) => periodoDi(p).month).map((p) => p.period.month)).size;
    if (mesi < 2 && tot < 40) return null;
    const rule = 'D.Lgs. 66/2003, art. 5, c. 3: 250 ore l\'anno se il contratto collettivo non dice altro';
    const nota = `${con.some((p) => p.buckets.straordinariOreParziali) ? 'In qualche riga le ore non sono leggibili, quindi il totale può essere più alto. ' : ''}Il conteggio usa le ore stampate e può comprendere lavoro notturno o festivo che non è straordinario.`;
    if (tot > 250) return { tone: 'warn', title: `Nel ${c.anno} risultano ${nf(tot)} ore extra`, body: `Superano le 250 ore annue previste dalla legge quando il contratto collettivo non fissa un limite diverso. ${nota} Controlla il limite del tuo contratto.`, rule };
    return { tone: tot >= 200 ? 'warn' : 'info', title: `${nf(tot)} ore extra nel ${c.anno}, su ${mesi === 1 ? 'un mese caricato' : `${mesi} mesi caricati`}`, body: `Il limite di legge, se il contratto collettivo non dice altro, è 250 ore l'anno: ne mancano ${nf(250 - tot)}. ${nota}`, rule };
  } },

  { id: 'fringe-soglia', peso: 82, run(c) {
    const re = /^benefit\.(fringe|auto|rimborso_utenze)$/, qui = c.trova(re).filter((i) => i.side !== 'tratt' && i.amount > 0);
    if (!qui.length || c.domestico) return null;
    const unico = (p) => { const s = new Set(); return somma(itemsOf(p).filter((i) => re.test(i.cat) && i.side !== 'tratt' && i.amount > 0 && !s.has(i.cat + i.amount) && s.add(i.cat + i.amount)), (i) => i.amount); };
    const tot = somma(c.stessoAnno, unico), { base, figli } = c.params.fringe, rule = 'Art. 51, c. 3, TUIR';
    const dove = c.stessoAnno.length > 1 ? `nei ${c.stessoAnno.length} cedolini caricati` : 'in questo cedolino';
    const regola = `Il limite esente è ${euro(base)} l'anno, ${euro(figli)} con figli a carico dichiarati al datore. Se lo superi diventa tassato tutto il valore, non solo la parte in più.`;
    if (tot > base) return { tone: 'warn', title: `Benefit per ${euro(tot)}: sopra ${euro(base)}`, body: c.conNota(`È il totale trovato ${dove}. ${regola} Controlla che il valore sia tra gli imponibili o che valga il limite più alto. Le auto aziendali spesso superano il limite da sole ed è normale che siano tassate.`), ref: qui[0].ref, rule };
    return { tone: 'info', title: `Benefit per ${euro(tot)} su ${euro(base)} esenti`, body: c.conNota(`È il totale trovato ${dove}. ${regola}`), ref: qui[0].ref, rule };
  } },

  { id: 'cessione-quinto', peso: 81, run(c) {
    const q = c.trova(/^trattenute\.cessione_quinto$/, 'tratt'), t = somma(q, (i) => i.amount);
    if (!q.length || t <= 0 || c.netto === null || c.kind !== 'mensile') return null;
    const altre = somma(c.trova(/^trattenute\.(pignoramento|acconto|prestito)$/, 'tratt'), (i) => i.amount);
    const prima = round2(c.netto + t + altre - Math.max(0, c.esenti)), quota = prima > 0 ? t / prima : null;
    if (quota === null) return null;
    const rule = 'DPR 180/1950: quota cedibile fino a un quinto dello stipendio al netto delle ritenute';
    if (quota > 0.205) return { tone: 'warn', title: `Le rate del prestito sono il ${perc(quota, 1)} del netto di questo mese`, body: `${euro(t)} su ${euro(prima)}. Il limite di un quinto si misura sullo stipendio di quando è nato il prestito, quindi in un mese più basso la quota può salire. Può esserci anche una delega di pagamento, che si aggiunge al quinto. Se la quota resta così alta, confronta la rata con il contratto.`, ref: q[0].ref, rule };
    return { tone: 'good', title: `La cessione del quinto è entro il limite: ${perc(quota, 1)}`, body: `${euro(t)} su un netto, prima delle rate, di ${euro(prima)}. Il limite è il 20%.`, ref: q[0].ref, rule };
  } },

  { id: 'inps-aliquota', peso: 80, run(c) {
    if (c.aliquota === null || c.domestico || c.trova(/^contributi\.(pubblico|gestione_separata)$/).length) return null;
    const a = c.aliquota, letta = perc(a), ref = c.aliquotaRef;
    const esonero = c.trova(/^contributi\.esonero$/).length > 0;
    if (a > 0.105) return { tone: 'info', title: `Contributi al ${letta}: più del solito`, body: 'Nel settore privato la quota a carico del dipendente sta di solito tra il 9,19% e il 9,8%. Un valore più alto può dipendere da un fondo di settore, da mensilità aggiuntive calcolate su una base separata o da una riga che ne somma altre. Se non trovi il motivo, chiedi a chi elabora le paghe quali contributi comprende.', ref };
    if (a < 0.055) return { tone: 'info', title: `Contributi al ${letta}: meno del solito`, body: esonero || c.anno <= 2024 ? 'Può essere l\'effetto di un esonero: nel 2023 e 2024 valeva per le retribuzioni sotto certe soglie, e resta quello per le lavoratrici madri che ne hanno i requisiti.' : 'L\'aliquota comune è 9,19%, per gli apprendisti 5,84%. Un valore più basso può dipendere da un esonero, per esempio quello per le lavoratrici madri, o da più righe di contributi.', ref };
    const vicino = (x) => Math.abs(a - x) < 0.0003;
    const cosa = vicino(0.0584) ? 'È l\'aliquota degli apprendisti.' : vicino(0.0919) ? 'È l\'aliquota base del settore privato.' : vicino(0.0949) ? 'È il 9,19% base più lo 0,30% per la cassa integrazione straordinaria.' : 'Rientra nei valori abituali, che cambiano con settore, dimensione dell\'azienda e fondi di solidarietà.';
    return { tone: 'good', title: `Contributi al ${letta}: valore abituale`, body: `${cosa} Si applica all'imponibile previdenziale${c.inps !== null ? `, qui ${euro(c.inps)}` : ''}.`, ref };
  } },

  { id: 'detrazioni-assenti', peso: 79, run(c) {
    if (!c.mensile || c.domestico || c.conMensilita) return null;
    const lorda = num(c.p.bases?.irpefLorda), netta = num(c.p.bases?.irpefNetta), det = num(c.p.bases?.detrazioni);
    // Serve la prova che siano zero: detrazioni lette a zero, oppure lorda e netta entrambe lette e uguali.
    const zero = det === 0 || (det === null && lorda > 0 && netta !== null && Math.abs(lorda - netta) < 0.01);
    if (!zero || !c.annuo || c.annuo.max >= c.params.detrazione.soglia3) return null;
    return { tone: 'warn', title: 'Non risultano detrazioni per lavoro dipendente', body: `L'IRPEF lorda e quella trattenuta coincidono, ma con questo imponibile una detrazione di solito c'è. Può essere una tua scelta, per esempio perché hai due lavori, o un mese senza giorni utili. Quello che non è stato riconosciuto si recupera con il conguaglio o con la dichiarazione dei redditi.`, ref: (c.p.bases.detrazioni ?? c.p.bases.irpefNetta)?.ref, rule: 'Art. 13 TUIR: detrazione fino a 50.000 euro di reddito' };
  } },

  { id: 'mensilita-netto', peso: 78, run(c) {
    const m = c.trova(/^mensilita\.(tredicesima|quattordicesima)$/, 'comp');
    const extra = c.kind === 'tredicesima' || c.kind === 'quattordicesima';
    if (!m.length && !extra) return null;
    const nome = c.kind === 'quattordicesima' || (!extra && /quattordic/.test(m[0].cat)) ? 'quattordicesima' : 'tredicesima';
    const rata = !extra && m.length && c.comp > 0 && somma(m, (i) => i.amount) < c.comp * 0.2;
    const det = num(c.p.bases?.detrazioni), senza = extra && det === 0;
    return { tone: 'info', title: rata ? `La ${nome} ti è pagata a rate` : `Perché la ${nome} netta può sembrare bassa`, body: rata ? `Qui ce ne sono ${euro(somma(m, (i) => i.amount))}. Se arriva ogni mese, alla scadenza abituale non troverai una mensilità intera.` : `${senza ? 'Su questo cedolino le detrazioni sono zero: di solito sono già state usate negli stipendi mensili. ' : 'In molti cedolini le detrazioni sono conteggiate negli stipendi mensili e non su questa somma. '}A parità di lordo il netto può quindi essere più basso di quello di un mese normale. Matura un dodicesimo per ogni mese lavorato.`, ref: m[0]?.ref ?? c.p.totals?.netto?.ref };
  } },

  { id: 'trattamento-integrativo', peso: 77, run(c) {
    const t = c.trova(/^bonus_fiscali\.trattamento_integrativo$/, 'comp');
    if (!t.length || c.annuo?.min > c.params.integrativo.soglia2) return null;
    return { tone: 'info', title: `Ricevi il trattamento integrativo: ${euro(somma(t, (i) => i.amount))}`, body: 'È fino a 1.200 euro l\'anno, non tassato. Di solito indica un reddito annuo previsto fino a 15.000 euro; tra 15.000 e 28.000 spetta solo se le detrazioni superano l\'imposta. Se a fine anno il reddito è più alto, anche per un secondo lavoro, può essere richiesto indietro: oltre 60 euro il recupero è in otto rate.', ref: t[0].ref, rule: 'DL 3/2020, art. 1' };
  } },

  { id: 'somma-integrativa', peso: 76, run(c) {
    const t = c.trova(/^bonus_fiscali\.somma_l207$/, 'comp');
    if (!t.length || !c.params.cuneo || c.annuo?.min > c.params.cuneo.somma.limite) return null;
    return { tone: 'info', title: `Ricevi la somma integrativa: ${euro(somma(t, (i) => i.amount))}`, body: 'Indica un reddito annuo previsto fino a 20.000 euro. Vale il 7,1% del reddito da lavoro fino a 8.500 euro, il 5,3% fino a 15.000 e il 4,8% oltre, e non è tassata. Se il reddito dell\'anno supera 20.000 euro viene recuperata, in dieci rate se passa i 60 euro, e al suo posto può spettare l\'ulteriore detrazione.', ref: t[0].ref, rule: 'L. 207/2024, art. 1, commi 4-7' };
  } },

  { id: 'ulteriore-detrazione', peso: 75, run(c) {
    const t = c.trova(/^imposte\.detrazioni$/).find((i) => /ULTERIORE|207/.test(norm(i.desc)));
    if (!t || !c.params.cuneo) return null;
    return { tone: 'info', title: 'Hai l\'ulteriore detrazione, in vigore dal 2025', body: `${t.amount ? `Questo mese vale ${euro(Math.abs(t.amount))}. ` : ''}Riguarda redditi oltre 20.000 e sotto 40.000 euro: 1.000 euro l'anno fino a 32.000, poi scende fino a zero. È già dentro l'IRPEF trattenuta, quindi non va sommata al netto. A fine anno è ricalcolata sul reddito effettivo.`, ref: t.ref, rule: 'L. 207/2024, art. 1, c. 6' };
  } },

  { id: 'contributo-1', peso: 74, run(c) {
    const t = c.trova(/^contributi\.ivs_aggiuntivo$/, 'tratt'), { fascia } = c.params.inps, mens = Math.round(fascia / 12);
    const rule = 'Art. 3-ter DL 384/1992; soglie fissate ogni anno dall\'INPS';
    if (t.length) return { tone: 'info', title: `Contributo aggiuntivo dell'1%: ${euro(somma(t, (i) => i.amount))}`, body: c.conNota(`Si paga solo sulla parte di retribuzione oltre ${euro(fascia)} l'anno, circa ${euro(mens)} al mese. A fine anno è ricalcolato sul totale, quindi può esserci un conguaglio.`), ref: t[0].ref, rule };
    if (c.mensile && !c.conMensilita && c.inps > mens * 1.02 && c.aliquota !== null && !c.params.approx) return { tone: 'info', title: 'Questo mese superi la soglia del contributo aggiuntivo', body: `L'imponibile INPS è ${euro(c.inps)}, sopra ${euro(mens)} al mese, ma non vedo la riga dell'1%. Può essere compresa in un'altra riga o calcolata a fine anno: a dicembre potresti trovare una trattenuta.`, ref: c.p.bases?.inps?.ref, rule };
    return null;
  } },

  { id: 'conguaglio', peso: 73, run(c) {
    const t = c.trova(/^imposte\.conguaglio$/).filter((i) => i.side !== 'info');
    if (!t.length) {
      if (c.mese !== 12 || !c.mensile || c.domestico) return null;
      return { tone: 'info', title: 'A dicembre si chiudono i conti dell\'anno', body: 'Di solito in questo mese le imposte sono ricalcolate sul reddito di tutto l\'anno. Per questo IRPEF, detrazioni e bonus possono essere molto diversi dagli altri mesi, senza che ci sia un errore.', rule: 'Art. 23, c. 3, DPR 600/1973' };
    }
    const s = somma(t, (i) => (i.side === 'comp' ? i.amount : -i.amount));
    return { tone: 'info', title: s >= 0 ? `Il conguaglio ti restituisce ${euro(s)}` : `Il conguaglio ti costa ${euro(-s)}`, body: `È la differenza tra le imposte già trattenute e quelle dovute sull'anno. ${s < 0 ? 'Può dipendere da premi, straordinari, più datori di lavoro o detrazioni non più spettanti. ' : ''}Riguarda questo mese soltanto: il prossimo netto non ne terrà conto.`, ref: t[0].ref, rule: 'Art. 23, c. 3, DPR 600/1973' };
  } },

  { id: 'addizionali-rate', peso: 72, run(c) {
    if (c.anno === null || c.mese === null || !c.mensile || c.domestico) return null;
    const t = c.trova(/^imposte\.addizional(?!e_dovuta)/, 'tratt').filter((i) => i.amount > 0);
    const acc = t.some((i) => /acconto/.test(i.cat)), rule = 'D.Lgs. 446/1997, art. 50; D.Lgs. 360/1998, art. 1';
    if (!t.length) {
      if (c.mese !== 12 || !c.items.some((i) => /^imposte\.irpef$/.test(i.cat))) return null;
      return { tone: 'info', title: 'A dicembre di solito non ci sono addizionali', body: 'Le rate regionali e comunali finiscono di norma a novembre. Una parte del netto più alto di questo mese può venire da qui, e a gennaio le rate possono ripartire.', rule };
    }
    const tot = somma(t, (i) => i.amount), primo = c.mese <= 2;
    return { tone: 'info', title: `Le addizionali ti costano ${euro(tot)} questo mese`, body: `Sono soprattutto imposte sul reddito del ${c.anno - 1}, divise in un massimo di 11 rate che di norma finiscono a novembre: a dicembre il netto dovrebbe salire. ${acc ? `L'acconto comunale invece riguarda il ${c.anno}, è il 30% e ha al massimo 9 rate da marzo.` : primo ? 'Da marzo può aggiungersi l\'acconto comunale, in un massimo di 9 rate.' : 'Se il rapporto finisce, le rate rimaste sono trattenute tutte insieme.'}`, ref: t[0].ref, rule };
  } },

  { id: 'tfr-quota', peso: 71, run(c) {
    const q = c.p.tfr?.quota, u = num(c.p.tfr?.utile), v = num(q);
    if (v === null || !(v > 0) || !(u > 0) || q.how === 'calcolato') return null;
    const pieno = u / 13.5, meno = pieno - (c.inps > 0 ? c.inps : u) * 0.005, tol = Math.max(0.05, pieno * 0.002);
    const rule = 'Art. 2120 c.c.; L. 297/1982, art. 3';
    if (Math.abs(v - pieno) <= tol) return { tone: 'good', title: 'La quota TFR torna', body: `${euro(u)} ÷ 13,5 = ${euro(pieno)}. Qui non è tolto il contributo dello 0,50%, che può essere conteggiato a fine anno.`, ref: q.ref, rule };
    if (Math.abs(v - meno) <= tol) return { tone: 'good', title: 'La quota TFR torna', body: `${euro(u)} ÷ 13,5 = ${euro(pieno)}, meno lo 0,50% di contributo, fa ${euro(meno)}.`, ref: q.ref, rule };
    if (Math.abs(v - pieno) / pieno < 0.08) return null; // basi diverse: normale, non serve dirlo
    return { tone: 'info', title: 'La quota TFR non segue il calcolo semplice', body: `Dividendo ${euro(u)} per 13,5 si ottiene ${euro(pieno)}, il cedolino indica ${euro(v)}. Può essere un progressivo dell'anno, una quota versata altrove o una retribuzione utile diversa. Non è detto che sia un errore.`, ref: q.ref, rule };
  } },

  { id: 'fondo-pensione', peso: 70, run(c) {
    if (!c.mensile || c.domestico) return null;
    const t = c.trova(/^previdenza_complementare\.dipendente$/, 'tratt'), lim = c.params.fondoPensione, rule = `D.Lgs. 252/2005, art. 8, c. 4: deducibili fino a ${euro(lim)} l'anno`;
    if (!t.length) {
      if (!c.items.some((i) => i.side === 'tratt') || c.trova(/^previdenza_complementare|^tfr\.a_fondo/).length) return null;
      return { tone: 'info', title: 'Non vedo versamenti a un fondo pensione', body: c.conNota(`Molti contratti collettivi prevedono un contributo del datore solo per chi versa anche una propria quota. I versamenti riducono l'IRPEF entro ${euro(lim)} l'anno, ma restano vincolati fino ai casi previsti dalla legge. Se versi per conto tuo, qui non può comparire.`), rule };
    }
    const mio = somma(t, (i) => i.amount), suo = somma(c.trova(/^previdenza_complementare\.ditta$/), (i) => i.amount), anno = (mio + suo) * 12;
    return { tone: anno > lim ? 'warn' : 'info', title: `Versi ${euro(mio)} al fondo pensione`, body: c.conNota(`${suo > 0 ? `Il datore aggiunge ${euro(suo)}. ` : ''}In 12 mesi come questo sarebbero ${euro(anno)}, ${anno > lim ? 'sopra' : 'entro'} il limite deducibile di ${euro(lim)}. ${anno > lim ? 'La parte oltre non riduce l\'IRPEF: comunicala al fondo, così non sarà tassata alla prestazione.' : 'Quello che versi riduce l\'imponibile IRPEF: il costo effettivo sul netto è più basso.'}`), ref: t[0].ref, rule };
  } },

  { id: 'premio-risultato', peso: 69, run(c) {
    const t = c.trova(/^premi\.risultato$/, 'comp'), premio = somma(t, (i) => i.amount);
    if (!t.length || premio <= 0) return null;
    const { aliquota, limite, redditoMax } = c.params.pdr, sost = c.trova(/^imposte\.sostitutiva$/, 'tratt');
    const rule = 'L. 208/2015, art. 1, c. 182 e seguenti; L. 199/2025 per il 2026';
    if (!sost.length) return { tone: 'info', title: 'Il premio di risultato sembra tassato in modo ordinario', body: c.conNota(`Non vedo un'imposta sostitutiva. Quella al ${perc(aliquota)}, fino a ${euro(limite)} l'anno, richiede un accordo collettivo depositato e un reddito da lavoro dell'anno prima fino a ${euro(redditoMax)}. Se pensi di avere i requisiti, chiedi all'ufficio paghe se l'accordo la prevede.`), ref: t[0].ref, rule };
    const imp = somma(sost, (i) => i.amount), eff = imp / (premio * (1 - (c.aliquota ?? 0.0919)));
    if (Math.abs(eff - aliquota) > aliquota * 0.15) return null;
    return { tone: 'good', title: `Il premio è tassato al ${perc(aliquota)}`, body: `${euro(imp)} di imposta sostitutiva su ${euro(premio)} di premio, meno i contributi. Su questa parte non paghi IRPEF né addizionali.`, ref: sost[0].ref, rule };
  } },

  { id: 'sostitutiva-notte', peso: 68, run(c) {
    const s = c.params.sostitutivaNotturno;
    if (!s || c.params.approx || c.trova(/^imposte\.(sostitutiva|imponibile_sostitutiva)$/).length || c.trova(/^contributi\.pubblico$/).length || c.domestico) return null;
    const t = c.trova(/^straordinari\.(notturno|festivo|domenicale|turno)$/, 'comp').filter((i) => i.amount > 0);
    if (!t.length) return null;
    return { tone: 'info', title: `Notte, festivi e turni ${c.anno}: può valere un'imposta del ${perc(s.aliquota)}`, body: `Per i dipendenti privati con reddito da lavoro del ${c.anno - 1} fino a ${euro(s.redditoMax)}, queste maggiorazioni possono avere un'imposta del ${perc(s.aliquota)} al posto dell'IRPEF, fino a ${euro(s.limite)} l'anno. Qui non vedo un'imposta sostitutiva. Può mancare un requisito, puoi averci rinunciato o può arrivare con un ricalcolo successivo.`, ref: t[0].ref, rule: 'L. 199/2025, art. 1, commi 10-11; Agenzia delle Entrate, circ. 2/E e 3/E del 2026' };
  } },

  { id: 'buoni-pasto', peso: 66, run(c) {
    const t = c.trova(/^benefit\.buoni_pasto$/).find((i) => i.side !== 'tratt' && i.qty > 0 && i.qty <= 31 && i.unit !== '%');
    const val = t && (isNum(t.base) && t.base > 0 ? t.base : t.amount / t.qty);
    if (!t || !(val >= 1 && val <= 30)) return null;
    const { elettronico, cartaceo } = c.params.buoni, rule = 'Art. 51, c. 2, lett. c, TUIR';
    const oltre = val > elettronico + 0.001;
    return { tone: 'info', title: `Buoni pasto da ${euro(val)}${oltre ? ': una parte è tassata' : ''}`, body: c.conNota(`${oltre ? `Superano i ${euro(elettronico)} esenti al giorno per quelli elettronici: la differenza, ${euro(val - elettronico)} a buono, va tra gli imponibili.` : val > cartaceo ? `Sono esenti se elettronici, fino a ${euro(elettronico)} al giorno. Se sono cartacei il limite è ${euro(cartaceo)}.` : 'Sono sotto il limite esente, sia cartacei sia elettronici.'}`), ref: t.ref, rule };
  } },

  { id: 'giorno-tasse', peso: 65, run(c) {
    if (!c.mensile || !c.mese || !c.anno || !(c.tassabile > 0) || c.contributi === null || c.imposte === null || c.contributi < 0 || c.imposte < 0) return null;
    const n = giorniDelMese(c.anno, c.mese), g = (c.contributi + c.imposte) / c.tassabile * n;
    if (g <= 0 || g >= n) return null;
    const libero = Math.floor(g) + 1;
    return { tone: 'info', title: `${libero === 1 ? 'Dal 1º' : libero === 8 || libero === 11 ? `Dall'${libero}` : `Dal ${libero}`} ${MESI[c.mese - 1]} lavori per te`, body: `Tasse e contributi valgono ${nf(g, 1)} giorni su ${n}: (${euro(c.contributi)} + ${euro(c.imposte)}) ÷ ${euro(c.tassabile)} × ${n}. È un modo per leggere le proporzioni, non una scadenza.` };
  } },

  { id: 'netto-orario', peso: 64, run(c) {
    if (c.netto === null || !c.mensile || c.conMensilita) return null;
    const righe = c.items.filter((i) => i.side === 'comp' && isNum(i.qty) && i.qty > 0);
    const base = righe.filter((i) => i.cat === 'retribuzione.base'), assenze = righe.filter((i) => i.group === 'assenze');
    const conta = (u) => somma([...base, ...assenze].filter((i) => i.unit === u), (i) => i.qty);
    const netto = round2(c.netto - Math.max(0, c.esenti) + somma(c.trova(/^trattenute\.acconto$/, 'tratt'), (i) => i.amount));
    const extra = isNum(c.b.straordinariOre) ? c.b.straordinariOre : 0;
    const ore = base.some((i) => i.unit === 'ore') ? round2(conta('ore') + extra) : null, giorni = base.some((i) => i.unit === 'giorni') ? conta('giorni') : null;
    const senza = c.esenti > 0 ? ' Trasferte e rimborsi sono esclusi.' : '';
    if (ore >= 20 && ore <= 320 && netto > 0) return { tone: 'info', title: `Un'ora ti vale ${euro(netto / ore)} netti`, body: `${euro(netto)} ÷ ${plur(ore, 'ora pagata', 'ore pagate')}, comprese ferie e permessi.${senza}`, ref: base[0].ref };
    if (giorni >= 5 && giorni <= 31 && netto > 0) return { tone: 'info', title: `Un giorno ti vale ${euro(netto / giorni)} netti`, body: `${euro(netto)} ÷ ${plur(giorni, 'giorno pagato', 'giorni pagati')}. Se la paga è calcolata su 26 giorni, il numero comprende anche i sabati.${senza}`, ref: base[0].ref };
    return null;
  } },

  { id: 'rimborsi-netto', peso: 63, run(c) {
    if (c.netto === null || !(c.esenti > 0) || c.esenti < c.netto * 0.03) return null;
    return { tone: 'info', title: `Nel netto ci sono ${euro(c.esenti)} tra trasferte e rimborsi`, body: `Senza queste somme il netto sarebbe ${euro(c.netto - c.esenti)}. In genere non contano per la pensione né per la tredicesima, e i rimborsi coprono spese che hai già sostenuto.`, ref: c.trova(/^trasferte\./, 'comp')[0]?.ref };
  } },

  { id: 'trasfertisti', peso: 62, run(c) {
    const t = c.trova(/^trasferte\.trasfertisti$/, 'comp');
    if (!t.length) return null;
    return { tone: 'info', title: 'Hai un\'indennità da trasfertista', body: 'È tassata per metà, senza i limiti giornalieri delle trasferte occasionali. Vale solo se insieme il contratto non indica una sede, il lavoro richiede spostamenti continui e l\'indennità è fissa anche nei giorni senza viaggio.', ref: t[0].ref, rule: 'Art. 51, c. 6, TUIR; DL 193/2016, art. 7-quinquies' };
  } },

  { id: 'colf', peso: 61, run(c) {
    if (!c.domestico) return null;
    return { tone: 'info', title: 'Nel lavoro domestico l\'IRPEF non è trattenuta', body: 'La famiglia che ti assume non fa da sostituto d\'imposta. Se il reddito dell\'anno supera la parte esente, l\'imposta si paga con la dichiarazione dei redditi.', ref: c.trova(/^contributi\.domestico$/)[0].ref, rule: 'Art. 23 DPR 600/1973' };
  } },

  { id: 'irpef-zero', peso: 60, run(c) {
    if (c.domestico || num(c.p.bases?.irpefNetta) !== 0 || !c.annuo) return null;
    const t = annualTax({ year: c.anno, imponibile: c.annuo.min });
    return { tone: 'info', title: 'Questo mese non paghi IRPEF', body: c.conNota(t.netta === 0 ? 'Con questo imponibile le detrazioni coprono tutta l\'imposta. Se nell\'anno hai altri redditi, il conguaglio o la dichiarazione possono chiedere una differenza.' : 'Le detrazioni di questo mese coprono tutta l\'imposta, forse perché comprendono familiari a carico o arretrati. Il conto definitivo si fa sull\'anno.'), ref: c.p.bases.irpefNetta.ref, rule: 'Art. 13 TUIR' };
  } },

  { id: 'assenze', peso: 58, run(c) {
    const t = c.trova(/^(trattenute\.assenza|ammortizzatori\.trattenuta)$/, 'tratt'), tolte = somma(t, (i) => i.amount);
    if (!t.length || tolte <= 0) return null;
    const rese = somma(c.items.filter((i) => i.side === 'comp' && i.group === 'assenze'), (i) => i.amount), saldo = round2(tolte - rese);
    if (rese > 0) return { tone: 'info', title: saldo > 0.5 ? `Le assenze ti costano ${euro(saldo)} lordi` : 'Le assenze sono compensate', body: `Il cedolino toglie ${euro(tolte)} e restituisce ${euro(rese)} come ferie, permessi o malattia. ${saldo > 0.5 ? 'La differenza è la parte non pagata, salvo assenze di mesi diversi.' : 'La trattenuta da sola non è una perdita.'}`, ref: t[0].ref };
    return { tone: 'info', title: `Assenze non pagate per ${euro(tolte)} lordi`, body: 'Non vedo una riga che le restituisca come ferie, permessi o malattia. Se quell\'assenza doveva essere pagata, controlla come è stata registrata.', ref: t[0].ref };
  } },

  { id: 'malattia', peso: 57, run(c) {
    const t = c.trova(/^malattia/, 'comp');
    if (!t.length) return null;
    return { tone: 'info', title: `Malattia: ${euro(somma(t, (i) => i.amount))} questo mese`, body: 'I primi tre giorni sono pagati dal datore se lo prevede il contratto, poi in genere interviene l\'INPS e il datore può aggiungere una quota. Sulla parte INPS non si pagano contributi, ma si paga l\'IRPEF.', ref: t[0].ref };
  } },

  { id: 'mod730', peso: 56, run(c) {
    const t = c.trova(/^imposte\.mod730$/).filter((i) => i.side !== 'info');
    if (!t.length) return null;
    const s = somma(t, (i) => (i.side === 'comp' ? i.amount : -i.amount));
    return { tone: 'info', title: s >= 0 ? `Il 730 ti restituisce ${euro(s)}` : `Il 730 ti costa ${euro(-s)}`, body: 'Riguarda la tua dichiarazione dei redditi, non la paga di questo mese. Il datore paga o trattiene la somma per conto del Fisco. Per confrontare lo stipendio con gli altri mesi, lasciala fuori.', ref: t[0].ref };
  } },

  { id: 'arretrati', peso: 55, run(c) {
    const t = c.trova(/^(retribuzione\.arretrati|premi\.una_tantum)$/, 'comp'), s = somma(t, (i) => i.amount);
    if (!t.length || s <= 0) return null;
    return { tone: 'info', title: `${euro(s)} lordi non si ripetono il mese prossimo`, body: 'Sono arretrati o somme una tantum. A parità di tutto il resto, il prossimo netto sarà più basso.', ref: t[0].ref };
  } },

  { id: 'anticipo-sfasato', peso: 54, run(c) {
    const t = c.trova(/^retribuzione\.recupero_anticipo$/, 'tratt');
    if (!t.length) return null;
    return { tone: 'info', title: 'Questo cedolino paga le presenze con un mese di ritardo', body: `Trovi l'anticipo di questo mese e il recupero di quello precedente, ${euro(somma(t, (i) => i.amount))}. Per questo il totale delle competenze e quello delle trattenute sono più alti del normale: il netto resta corretto.`, ref: t[0].ref };
  } },

  { id: 'esonero', peso: 53, run(c) {
    const t = c.trova(/^contributi\.esonero$/);
    if (!t.length || c.anno === null) return null;
    return { tone: 'info', title: 'Hai uno sconto sui contributi', body: c.anno <= 2024 ? 'Nel 2023 e 2024 lo sconto dipendeva dalla retribuzione del mese: superare la soglia anche di poco lo faceva perdere per quel mese. Meno contributi vuol dire un imponibile IRPEF più alto, quindi il vantaggio netto è più basso.' : 'Dal 2025 lo sconto generale non c\'è più: di norma quello che resta riguarda le lavoratrici madri con i requisiti previsti. Meno contributi vuol dire un imponibile IRPEF più alto, quindi il vantaggio netto è più basso dello sconto.', ref: t[0].ref, rule: c.anno <= 2024 ? 'L. 197/2022, DL 48/2023, L. 213/2023' : 'L. 213/2023, art. 1, c. 180' };
  } },

  { id: 'cassa-edile', peso: 52, run(c) {
    const t = c.trova(/^edilizia\.cassa_edile$/, 'tratt');
    if (!t.length) return null;
    return { tone: 'info', title: `Alla Cassa Edile vanno ${euro(somma(t, (i) => i.amount))}`, body: 'Sono quote accantonate per ferie e gratifica natalizia, che la Cassa ti paga in due periodi dell\'anno. Non sono perse. Controlla sul portale della Cassa che i versamenti risultino.', ref: t[0].ref };
  } },

  { id: 'arrotondamento', peso: 40, run(c) {
    const a = num(c.p.totals?.arrAtt), b = num(c.p.totals?.arrPrec);
    if (!a && !b) return null;
    return { tone: 'info', title: 'I centesimi passano da un mese all\'altro', body: `${b ? `Il cedolino chiude l'arrotondamento precedente di ${euro(Math.abs(b))}. ` : ''}${a ? `Quello di questo mese è ${euro(Math.abs(a))} e sarà compensato nel prossimo. ` : ''}Nel tempo non guadagni e non perdi nulla.`, ref: (a ? c.p.totals.arrAtt : c.p.totals.arrPrec).ref };
  } },
];

const TONI = { warn: 0, good: 2, info: 1 };

/**
 * Osservazioni sul cedolino, dalla più importante. Solo regole con una condizione esplicita.
 * @param {object} payslip
 * @param {object[]} [others] altri cedolini caricati (può contenere anche payslip stesso)
 * @returns {[{ id, tone:'warn'|'info'|'good', title, body, ref?, rule? }]}
 */
export function insights(payslip, others = []) {
  if (!payslip) return [];
  const c = contesto(payslip, Array.isArray(others) ? others : []);
  const out = [];
  for (const { id, peso, run } of REGOLE) {
    const r = run(c);
    if (r) out.push({ peso, i: { id, tone: r.tone, title: r.title, body: r.body.trim(), ...(r.ref ? { ref: r.ref } : {}), ...(r.rule ? { rule: r.rule } : {}) } });
  }
  return out.sort((a, b) => TONI[a.i.tone] - TONI[b.i.tone] || b.peso - a.peso).map((x) => x.i);
}

/** Identificativi delle regole, utile per i test. */
export const RULE_IDS = REGOLE.map((r) => r.id);

// ---------------------------------------------------------------- confronto tra due mesi

const SIGLE = new Set(['INPS', 'IRPEF', 'TFR', 'IVS', 'CIGS', 'CIG', 'FIS', 'ROL', 'EDR', 'INAIL', 'CCNL', 'KM', 'PDR', 'CU', 'FAP', 'FPC', 'EST', 'NASPI', 'ANF', 'L', 'DL', 'AP', 'AC']);
/** Rende leggibile una descrizione tutta maiuscola. */
function bella(desc) {
  const t = String(desc ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t !== t.toUpperCase()) return t;
  const m = t.replace(/[\p{L}][\p{L}']*/gu, (w) => (SIGLE.has(w) ? w : w.toLowerCase()));
  return m.charAt(0).toUpperCase() + m.slice(1);
}
/** Toglie dalla descrizione ciò che cambia ogni mese: mesi, anni, date, numero di rata. */
const chiaveDesc = (d) => norm(d)
  .replace(/\b(GENNAIO|FEBBRAIO|MARZO|APRILE|MAGGIO|GIUGNO|LUGLIO|AGOSTO|SETTEMBRE|OTTOBRE|NOVEMBRE|DICEMBRE)\b/g, ' ')
  .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,2}\s*(?:\/|DI|SU)\s*\d{1,4}\b|\b20\d\d\b/g, ' ')
  .replace(/\bRATA\s*(?:N\W*)?\d+/g, 'RATA').replace(/(\d+)[.,]0+(?=\D|$)/g, '$1').replace(/[^A-Z0-9%]+/g, ' ').trim();

function aggrega(p) {
  const m = new Map();
  for (const i of itemsOf(p)) {
    if (i.side !== 'comp' && i.side !== 'tratt') continue;
    const k = `${i.cat}|${chiaveDesc(i.desc)}`, v = i.side === 'comp' ? i.amount : -i.amount;
    const o = m.get(k) ?? { cat: i.cat, group: i.group ?? 'altro', desc: i.desc, v: 0, qty: null, unit: i.unit ?? null };
    o.v = round2(o.v + v);
    if (isNum(i.qty) && i.unit === o.unit) o.qty = round2((o.qty ?? 0) + i.qty);
    m.set(k, o);
  }
  return m;
}

/**
 * Perché il netto di `b` è diverso da quello di `a`.
 * @returns {{ deltaNetto:number|null, steps:[{ label, group, cat?, delta, from, to, detail? }] }}
 *   delta è l'effetto sul netto (una trattenuta che cresce è negativa). La somma dei delta è uguale a deltaNetto, al centesimo;
 *   quanto le righe non spiegano è nello step «Altro», sempre ultimo. deltaNetto null (e nessuno step) se manca un netto.
 *   from e to hanno lo stesso segno di delta; 0 significa che la voce non c'è in quel mese.
 */
export function compare(a, b) {
  const na = num(a?.totals?.netto), nb = num(b?.totals?.netto);
  if (na === null || nb === null) return { deltaNetto: null, steps: [] };
  const deltaNetto = round2(nb - na), A = aggrega(a), B = aggrega(b), coppie = [];
  for (const [k, x] of A) if (B.has(k)) { coppie.push([x, B.get(k)]); A.delete(k); B.delete(k); }
  // Descrizione cambiata ma stessa categoria, una sola per lato: è la stessa voce.
  for (const [k, x] of A) {
    const qui = [...A].filter(([, y]) => y.cat === x.cat), la = [...B].filter(([, y]) => y.cat === x.cat);
    if (qui.length === 1 && la.length === 1 && !/varie$|altri$/.test(x.cat)) { coppie.push([x, la[0][1]]); A.delete(k); B.delete(la[0][0]); }
  }
  for (const x of A.values()) coppie.push([x, null]);
  for (const y of B.values()) coppie.push([null, y]);

  const steps = [];
  for (const [x, y] of coppie) {
    const from = x?.v ?? 0, to = y?.v ?? 0, delta = round2(to - from), r = y ?? x;
    if (delta === 0) continue;
    const u = r.unit === 'ore' || r.unit === 'giorni' ? r.unit : null;
    const detail = !x ? 'solo nel secondo mese' : !y ? 'solo nel primo mese' : u && x.unit === y.unit && isNum(x.qty) && isNum(y.qty) && x.qty !== y.qty ? `da ${nf(x.qty)} a ${nf(y.qty)} ${u}` : undefined;
    steps.push({ label: bella(r.desc) || 'Voce senza descrizione', group: r.group, cat: r.cat, delta, from, to, ...(detail ? { detail } : {}) });
  }
  // Senza un arrotondamento dichiarato vale come tale solo uno scarto sotto l'euro tra totali e netto.
  const arr = (p) => {
    if (isNum(p.totals.arrotondamento)) return p.totals.arrotondamento;
    const c = num(p.totals.competenze), t = num(p.totals.trattenute), x = c === null || t === null ? 0 : round2(num(p.totals.netto) - c + t);
    return Math.abs(x) < 1 ? x : 0;
  };
  const dArr = round2(arr(b) - arr(a));
  if (dArr !== 0) steps.push({ label: 'Arrotondamento', group: 'altro', delta: dArr, from: round2(arr(a)), to: round2(arr(b)) });
  steps.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  const resto = round2(deltaNetto - somma(steps, (s) => s.delta));
  if (resto !== 0) steps.push({ label: 'Altro', group: 'altro', delta: resto, from: 0, to: resto, detail: 'differenza non spiegata dalle righe lette' });
  return { deltaNetto, steps };
}

// ---------------------------------------------------------------- vista anno

const CAMPI = ['competenze', 'trattenute', 'netto', 'contributi', 'imposte', 'irpef', 'addizionali', 'previdenza', 'altreTrattenute', 'straordinariOre', 'straordinariEuro', 'trasferte', 'trasferteEsenti', 'premi', 'tfr', 'ferieGodute'];

function riga(p) {
  const b = p.buckets ?? {}, t = periodoDi(p), n = (x) => (isNum(x) ? x : null);
  const ha = (re) => itemsOf(p).some((i) => re.test(i.cat));
  // Nei bucket lo zero può voler dire "nessuna riga": resta zero solo se la voce era stampata.
  const seTrovato = (v, re) => (isNum(v) && (v !== 0 || ha(re)) ? v : null);
  const ferie = itemsOf(p).filter((i) => i.cat === 'ferie' && i.side === 'comp' && i.unit === 'ore' && isNum(i.qty));
  return {
    id: p.id ?? null, label: t.label ?? null, month: t.month ?? null, year: t.year ?? null, kind: t.kind ?? 'mensile',
    competenze: num(p.totals?.competenze), trattenute: num(p.totals?.trattenute), netto: num(p.totals?.netto),
    contributi: n(b.tratt?.contributi), imposte: n(b.tratt?.imposte), irpef: seTrovato(b.irpef, /^imposte\.irpef$/), addizionali: seTrovato(b.addizionali, /^imposte\.addizional/),
    previdenza: n(b.tratt?.previdenza), altreTrattenute: n(b.tratt?.trattenute),
    straordinariOre: n(b.straordinariOre), straordinariEuro: seTrovato(b.straordinariEuro, /^straordinari/),
    trasferte: n(b.comp?.trasferte), trasferteEsenti: seTrovato(b.trasferteEsenti, /^trasferte/), premi: n(b.comp?.premi),
    straordinariOreEuro: n(b.straordinariOreEuro ?? b.straordinariEuro),
    tfr: num(p.tfr?.quota), ferieGodute: ferie.length ? somma(ferie, (i) => i.qty) : null,
  };
}

/**
 * Riepilogo di più cedolini, in ordine di tempo.
 * @returns {{ months, totals, counts, average, best, worst, years, missing, duplicates }}
 *   months: una riga per cedolino, campi null se non trovati.
 *   totals: somme (null se nessun cedolino ha il dato); counts: su quanti cedolini è basata ogni somma.
 *   average: medie dei soli cedolini mensili { netto, competenze, tariffaStraordinario, ... , mesi }, ciascuna sui mesi in cui il dato c'è
 *   (il premio medio è quindi il premio dei mesi con premio, non diviso per tutti i mesi).
 *   best / worst: riga del mese ordinario con netto più alto / più basso (null con meno di due).
 *   missing: [{ year, month }] mesi mancanti tra il primo e l'ultimo caricato; duplicates: cedolini uguali scartati.
 */
export function yearView(payslips) {
  const tutti = (Array.isArray(payslips) ? payslips : []).filter(Boolean), unici = senzaDoppioni(tutti);
  const ORD = { mensile: 0, quattordicesima: 1, tredicesima: 2, aggiuntivo: 3 };
  const months = unici.map(riga).sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || (a.month ?? 13) - (b.month ?? 13) || (ORD[a.kind] ?? 4) - (ORD[b.kind] ?? 4));
  const somme = (rows) => {
    const totals = {}, counts = {};
    for (const k of CAMPI) { const v = rows.map((r) => r[k]).filter(isNum); counts[k] = v.length; totals[k] = v.length ? somma(v) : null; }
    return { totals, counts };
  };
  const { totals, counts } = somme(months);
  const mensili = months.filter((m) => m.kind === 'mensile'), s = somme(mensili);
  const average = { mesi: mensili.length };
  for (const k of CAMPI) average[k] = s.counts[k] ? round2(s.totals[k] / s.counts[k]) : null;
  const conOre = months.filter((m) => m.straordinariOre > 0 && m.straordinariEuro > 0);
  average.tariffaStraordinario = conOre.length ? round2(somma(conOre, (m) => m.straordinariOreEuro) / somma(conOre, (m) => m.straordinariOre)) : null;

  const conNetto = mensili.filter((m) => m.netto !== null);
  const estremo = (f) => (conNetto.length > 1 ? conNetto.reduce((a, m) => (f(m.netto, a.netto) ? m : a)) : null);
  const anni = [...new Set(months.map((m) => m.year).filter(Boolean))];
  const datati = mensili.filter((m) => m.year && m.month).map((m) => m.year * 12 + m.month - 1), missing = [];
  if (datati.length > 1) for (let k = Math.min(...datati); k <= Math.max(...datati) && missing.length < 60; k++) if (!datati.includes(k)) missing.push({ year: Math.floor(k / 12), month: k % 12 + 1 });
  return {
    months, totals, counts, average, best: estremo((x, y) => x > y), worst: estremo((x, y) => x < y),
    years: anni.map((year) => { const r = months.filter((m) => m.year === year); return { year, cedolini: r.length, ...somme(r) }; }),
    missing, duplicates: tutti.length - unici.length,
  };
}
