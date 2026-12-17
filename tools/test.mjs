// Automatischer Test der Spielwiese: schlägt mit Exit-Code 1 fehl, wenn eine Toleranz verletzt ist.  Aufruf: node tools/test.mjs
import fs from 'fs';
import * as M from '../modell.js';
const lade0 = f => JSON.parse(fs.readFileSync(new URL('../daten/' + f, import.meta.url)));
const per = lade0('perioden.json');
const nrn = Object.keys(per).filter(k => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
const stand = nr => { const s = lade0(`stand_p${nr}.json`); s.markt_hist = Array.from({ length: nr }, (_, i) => lade0(`stand_p${i}.json`).markt); return s; };
const W = x => Array.isArray(x) ? x[0] : x;
let fehler = 0, ok = 0;
const pruefe = (name, bed, info = '') => { if (bed) ok++; else { fehler++; console.log('✗', name, info); } };
const nah = (name, a, b, tol) => pruefe(name, Math.abs(a - b) <= tol, `Modell ${(+a).toFixed(3)} vs. Soll ${(+b).toFixed(3)} (Toleranz ${tol})`);

// 1. Daten: Bilanz geht auf, Ist-Werte passen zum Stand der Folgeperiode
const nS = nrn.filter(k => fs.existsSync(new URL(`../daten/stand_p${k}.json`, import.meta.url)));
for (const k of [0, ...nS]) { try { const s = stand(k), b = s.bilanz;
  const akt = W(b.grundstuecke) + W(b.maschinen) + W(s.lager.es_wert) + W(s.lager.fe_wert) + W(b.forderungen) + W(b.wertpapiere) + W(b.kasse);
  const pas = W(b.eigenkapital) + W(b.pensionen) + W(b.kredit_kurz) + W(b.kredit_lang) + W(b.ueberziehung);
  nah(`Stand P${k}: Bilanz ausgeglichen`, akt, pas, 0.011);
  nah(`Stand P${k}: Eigenkapital = Summe der Teile`, W(b.gez_kapital) + W(b.kapitalruecklage) + W(b.gewinnruecklage) + W(b.gewinnvortrag), W(b.eigenkapital), 0.011);
  if (k > 0 && per[k].ist) { const I = per[k].ist;
    nah(`Stand P${k} = Ist P${k}: Kasse`, W(b.kasse), I.kasse, 0.011); nah(`Stand P${k}: Forderungen`, W(b.forderungen), I.ford, 0.011);
    nah(`Stand P${k}: Maschinen`, W(b.maschinen), I.maschinen, 0.011); nah(`Stand P${k}: Eigenkapital`, W(b.eigenkapital), I.ek, 0.011);
    nah(`Stand P${k}: Umsatz`, W(s.umsatz), I.umsatz, 0.011); }
  } catch (e) { pruefe(`Stand P${k} lesbar`, false, e.message); } }

// 2. Backtest: Stand Vorperiode + echte Entscheidungen, Absatz = Ist
// P4: Nacharbeit (Gen.-2-Indizes erhöhen die Anforderungen: 42,65 statt 31 €/Stück, in der Einführungsperiode nicht modelliert, wirkt mit ca. 0,7 MEUR auf BE und PÜ) und Produktivität (Motivationsindex 1,016 → 1,002 war nicht vorhersehbar) mit weiterer Toleranz
const TOL = { be: 0.7, pue: 0.5, kasse: 0.6, ocf: 0.6, umsatz: 0.02, k_es: 0.1, k_lohn: 0.3, k_nach: 0.8, produktivitaet: 0.8, pers_end_fe: 5 };
for (const k of nrn.filter(k => per[k].ist && k >= 1)) {
  const sB = stand(k - 1), p = per[k], A = { ...M.standardAnnahmen(sB, p.nachrichten), absatz_fix: p.ist.absatz, absatz2_fix: p.ist.absatz2 ?? '' };
  const r = M.rechne(sB, p.nachrichten, p.entscheidung, A), I = p.ist;
  nah(`Backtest P${k}: Bilanzprobe`, r.v('bi_diff'), 0, 1e-6);
  for (const [m, i, t] of [['be', 'be', TOL.be], ['pue', 'pue', TOL.pue], ['kasse', 'kasse', TOL.kasse], ['ocf', 'ocf', TOL.ocf], ['umsatz', 'umsatz', TOL.umsatz], ['k_es', 'k_es', TOL.k_es], ['k_lohn', 'k_lohn', TOL.k_lohn], ['k_nach', 'k_nach', TOL.k_nach], ['produktivitaet', 'produktivitaet', TOL.produktivitaet], ['fe_end', 'pers_end_fe', TOL.pers_end_fe]])
    if (I[i] != null) nah(`Backtest P${k}: ${r.E[m].t}`, r.v(m), I[i], t);
}

// 3. Nachfragemodell: Richtung der Wirkung, Schätzung stabil, Szenarien geordnet
const pl = nrn[nrn.length - 1], sP = stand(pl - 1), NP = per[pl].nachrichten, AP = M.standardAnnahmen(sP, NP), F0 = per[pl].entscheidung;
const nach = (o, s = 'basis') => M.nachfrage(sP, AP, { ...F0, ...o }, M.marktschaetzung(sP.markt, sP.markt_hist), s).N;
pruefe('Nachfrage fällt bei höherem Preis', nach({ preis: +F0.preis + 50 }) < nach({}));
pruefe('Nachfrage steigt bei mehr Werbung', nach({ werbung: +F0.werbung + 1 }) > nach({}));
pruefe('Szenarien geordnet (pess < Basis < opt)', nach({}, 'pess') < nach({}) && nach({}) < nach({}, 'opt'));
pruefe('Preis 0 bricht die Nachfrage nicht ins Unendliche', Number.isFinite(nach({ preis: 0 })) && nach({ preis: 0 }) < 1e9);
const ms = M.marktschaetzung(sP.markt, sP.markt_hist);
pruefe('Preiselastizität plausibel (−6 bis −2)', ms.e < -2 && ms.e > -6, `e = ${ms.e}`);
pruefe('Werbung wirkt positiv', ms.w > 0);

// 3b. Gen. 2 in der Einführungsperiode (Backtest-Basis P3 → P4) und danach (P5)
{ const s3 = stand(3), N4 = per[4].nachrichten, F4 = per[4].entscheidung, A4 = M.standardAnnahmen(s3, N4);
  const g1 = M.rechne(s3, N4, { ...F4, neu: false }, { ...A4, neuerung: 0.1 }), g2 = M.rechne(s3, N4, { ...F4, neu: true }, { ...A4, neuerung: 0.1 });
  pruefe('Gen 2 (Einführung): Einkaufspreis Staffel 50.000 = Gen-2-Preis 400', g2.v('es_preis') === N4.gen2.es_preise[2]);
  pruefe('Gen 1: Einkaufspreis Gen-1-Preis', g1.v('es_preis') === N4.es_preise[2]);
  nah('Gen 2: Betriebsstoffe 40 je Stück', g2.v('k_bs'), g2.v('fert') * N4.gen2.betriebsstoff / 1e6, 1e-9);
  nah('Gen 2: Auslastung auf Gerätebasis (0,9 Einh. je Gerät)', g2.v('ausl_anl'), g2.v('fert') / (g2.v('kap_anl') / N4.gen2.kap_einheiten) * 100, 1e-6);
  pruefe('Gen 2 (Einführung): Neuerungseffekt erhöht Nachfrage Markt 1', g2.v('nachfrage') > g1.v('nachfrage'));
  pruefe('Gen 2: Gen-1-Lager nicht in verfügbaren Geräten', g2.v('verfuegbar') === g2.v('fert'));
  nah('Restposten: Erlös 80 % von 8,32 als Sonstige Einzahlung', g2.v('ez_restp'), 0.8 * 8.32, 1e-9);
  nah('Restposten: Verlust 20 % im Sonstigen Aufwand', g2.v('k_restverl'), 0.2 * 8.32, 1e-9);
  nah('Restposten: nicht im Umsatz', g2.v('umsatz'), g2.v('umsatz_m1') + g2.v('umsatz_m2') + g2.v('umsatz_ga'), 1e-9);
  nah('Gen 2 (Einführung): Bilanz geht auf', g2.v('bi_diff'), 0, 1e-6);
  nah('Gen 2 (Einführung): Wertanalyse Gen. 2 aus 1,03 mit 4 MEUR ≈ 1,05 (P4 real)', g2.v('wa_eff'), 1.05, 0.002);
  // Danach (Stand P4): Gen. 2 ist Dauerzustand, kein Restposten und kein Neuerungseffekt mehr
  const r5 = M.rechne(sP, NP, { ...F0, neu: false }, { ...AP, neuerung: 0.1 });
  pruefe('Gen 2 live: Gen-2-Einkaufspreise der Nachrichten gelten ohne Haken', NP.gen2.es_preise.includes(r5.v('es_preis')));
  nah('P5: kein Restposten', r5.v('ez_restp') + r5.v('k_restverl'), 0, 1e-12);
  nah('P5: kein Neuerungseffekt', r5.v('nachfrage'), M.rechne(sP, NP, { ...F0, neu: false }, { ...AP, neuerung: 0 }).v('nachfrage'), 1e-9);
  nah('P5: Produktivität Basis 50 (nicht 45)', r5.v('produktivitaet') / (50 * 1) > 1 ? 1 : 0, 1, 0);
}

// 4. Robustheit: kaputte Eingaben dürfen nichts einfrieren und die Bilanz nicht brechen
pruefe('interp(NaN) kehrt zurück', Number.isFinite(M.interp(NaN, M.TAB.ih)));
const faelle = { preis_leer: { preis: '' }, preis_text: { preis: 'abc' }, fert0: { fertigung: 0 }, riesig: { fertigung: 300000 }, entl: { pers_fe: -900 }, einst: { pers_fe: 2000 }, kurz_hoch: { kurz: 200 }, werb_neg: { werbung: -5 }, ih_text: { ih: 'x' } };
for (const [n, o] of Object.entries(faelle)) { try { const r = M.rechne(sP, NP, { ...F0, ...o }, AP);
  pruefe(`Stress ${n}: Ergebnis endlich`, Number.isFinite(r.v('pue')) && Number.isFinite(r.v('kasse')));
  nah(`Stress ${n}: Bilanz geht auf`, r.v('bi_diff'), 0, 1e-6); } catch (e) { pruefe(`Stress ${n}`, false, e.message); } }
// Wertanalyse: mehr Beratung senkt den Einsatzstoffbedarf
const rw = w => M.rechne(sP, NP, { ...F0, wa: w }, AP).v('es_bedarf');
pruefe('Wertanalyse 1,0 → 0 erhöht den Bedarf, 2,0 senkt ihn', rw(0) > rw(1) && rw(2) < rw(1));


// 5. Markt 2 und Relaunch (P4): Logik und Bilanz
if (NP.markt2) {
  const R = o => M.rechne(sP, NP, { ...F0, m2: true, preis2: 2150, werb2: 0, vertr2: 0, relaunch: false, neu: false, ...o }, AP), base = R({}), aus = R({ m2: false }), kein = R({ preis2: 0 });
  pruefe('Markt 2 aktiv: Absatz Markt 2 > 0', base.v('absatz2') > 0);
  pruefe('Markt 2 inaktiv oder ohne Preis: Absatz 0', aus.v('absatz2') === 0 && kein.v('absatz2') === 0);
  nah('Markt 1 hat Vorrang: Absatz Markt 1 unverändert', base.v('absatz'), aus.v('absatz'), 0.5);
  nah('Umsatz = Markt 1 + Markt 2 + Großabnehmer', base.v('umsatz'), base.v('umsatz_m1') + base.v('umsatz_m2') + base.v('umsatz_ga'), 1e-9);
  nah('Umsatz Markt 2 = Stück × FCU × Kurs', base.v('umsatz_m2'), base.v('absatz2') * 2150 * NP.markt2.wechselkurs / 1e6, 1e-9);
  nah('Bilanz geht mit Markt 2 auf', base.v('bi_diff'), 0, 1e-6);
  pruefe('Markt 2 teurer → weniger Nachfrage', R({ preis2: 2300 }).v('nachfrage2') < base.v('nachfrage2'));
  pruefe('Szenarien Markt 2 geordnet', R({}).E.nachfrage2_pess.v < R({}).E.nachfrage2_opt.v);
  pruefe('Transportkosten Markt 2 gerechnet', base.v('k_transp') > aus.v('k_transp') + base.v('absatz2') * NP.markt2.transport / 1e6 - 1e-6);
  pruefe('Vertrieb Markt 2 erhöht Vertriebspersonal', R({ vertr2: 10 }).v('p_vt_end') === base.v('p_vt_end') + 10);
  pruefe('Werbung Markt 2 kostet Geld', R({ werb2: 1 }).v('k_werb') > base.v('k_werb') + 0.99);
  nah('Forderungen enthalten den Rest von Markt 1 + 2 (1 − Zahlungseingang sofort)', base.v('bi_ford'), (base.v('umsatz_m1') + base.v('umsatz_m2')) * (1 - (NP.regeln?.zahl_sofort ?? 0.8)), 1e-9);
  if (NP.relaunch) { const rl = R({ relaunch: true }); pruefe('Relaunch erhöht Nachfrage und kostet', rl.v('nachfrage') > base.v('nachfrage') && rl.v('k_werb') > base.v('k_werb') + NP.relaunch.kosten - 1e-6); }
  pruefe('Vorsichtsabschlag senkt Nachfrage', M.nachfrage(sP, { ...AP, vorsicht: 0 }, F0, ms).N > M.nachfrage(sP, { ...AP, vorsicht: -0.03 }, F0, ms).N);
  for (const [n, o] of Object.entries({ m2_preis0: { preis2: 0 }, m2_riesig: { preis2: 1, werb2: 500, vertr2: 5000 }, m2_neg: { werb2: -5, vertr2: -50 } })) {
    const r = R(o); pruefe(`Stress Markt 2 ${n}: endlich`, Number.isFinite(r.v('pue'))); nah(`Stress Markt 2 ${n}: Bilanz`, r.v('bi_diff'), 0, 1e-6); }
}

console.log(`${ok} Prüfungen ok, ${fehler} fehlgeschlagen`);
process.exit(fehler ? 1 : 0);

// 6. Regeländerungen P6 (Wirtschaftsnachrichten): Steuer 55 %, Zahlungseingang 75 %, Pension 6 %, Überstundensperre, Sozialplan in allen Abteilungen
if (NP.regeln) {
  const R6 = M.rechne(sP, NP, { ...F0, pers_fe: 0 }, AP);
  nah('P6: Steuern = 55 % vom Gewinn vor Steuern (falls positiv)', R6.v('steuern'), Math.max(0, R6.v('gvst')) * NP.regeln.steuer, 1e-9);
  nah('P6: Pensionsrückstellungen = 6 % der Löhne ohne Überstunden', R6.v('k_pens'), R6.v('k_lohn') * 0.06, 0.02);
  pruefe('P6: Überstundensperre, Fertigung höchstens Anlagen-/Personalkapazität ohne Zuschlag', M.rechne(sP, NP, { ...F0, fertigung: 300000 }, AP).v('fert') <= Math.min(M.rechne(sP, NP, F0, AP).v('kap_anl') / 0.9, M.rechne(sP, NP, F0, AP).v('kap_pers')) + 1);
  const rz = M.rechne(sP, NP, { ...F0, pers_fe: 0 }, AP), rz2 = M.rechne(sP, NP, { ...F0, pers_fe: -30 }, AP);
  pruefe('Sozialplan ab der ersten Entlassung in der Fertigung', rz2.v('k_sozial') > rz.v('k_sozial'));
}
// Motivation → Index und Fluktuation der Folgeperiode (aus 5 Berichten)
nah('Motivation 68,07 → Index 1,033', M.motivIdx(68.07), 1.033, 1e-9);
nah('Motivation 51,09 → Index 1,002', M.motivIdx(51.09), 1.002, 1e-9);
nah('Motivation 62,28 → Fluktuation 5,15 %', M.flukFe(62.28), 0.0515, 1e-9);

// 7. Technologieindex als Nachfragefaktor (Regression P1 bis P5, Gen. 2 live)
{ const msT = M.marktschaetzung(sP.markt, sP.markt_hist), msO = M.marktschaetzung(sP.markt, sP.markt_hist, { ohneTech: true });
  pruefe('Regression enthält Technologieindex (30 Beobachtungen)', msT.mitTech === true && msT.t > 0.2 && msT.t < 1.5);
  pruefe('Ohne Technologie: 3 Größen, kein Techeffekt', msO.mitTech === false && msO.t === 0);
  nah('Technologiezuwachs: 0,94 MEUR → +2,64 (P5 real)', M.techZuwachs(0.94), 2.64, 1e-9);
  nah('Technologiezuwachs: 5,64 MEUR → +13,57 (P4 real)', M.techZuwachs(5.64), 13.57, 1e-9);
  const nT = o => M.nachfrage(sP, { ...AP, ...(o.A || {}) }, { ...F0, ...(o.F || {}) }, msT).N;
  pruefe('Mehr F&E-Personal Gen. 2 erhöht die Nachfrage', nT({ F: { tech2: 120 } }) > nT({ F: { tech2: 20 } }));
  pruefe('Stärkere Konkurrenz-Technologie senkt die Nachfrage', nT({ A: { konk_tech: AP.konk_tech + 10 } }) < nT({}));
}
