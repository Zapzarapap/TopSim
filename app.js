import * as M from './modell.js';
const { fz } = M;

const W0 = x => Array.isArray(x) ? x[0] : x;
const $ = id => document.getElementById(id);
const lade = f => fetch('daten/' + f).then(r => r.json());
const perioden = await lade('perioden.json');
const PERIODEN = Object.keys(perioden).filter(k => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
const NEUESTE = PERIODEN[PERIODEN.length - 1];
const PLAN = PERIODEN.includes(+location.hash.replace('#p', '')) ? +location.hash.replace('#p', '') : NEUESTE;   // angezeigte Periode
const SPEICHER = 'topsim-spielwiese-p' + PLAN;
const BTP = perioden[PLAN].ist ? PLAN : PLAN - 1;                // Periode, die im Backtest geprüft wird (letzte gelaufene)
const ALLE = await Promise.all(Array.from({ length: PLAN }, (_, i) => lade(`stand_p${i}.json`)));
const mitHistorie = s => { s.markt_hist = ALLE.slice(0, s.periode).map(x => x.markt); return s; };   // frühere Marktberichte für die gepoolte Regression
const stand = mitHistorie(ALLE[PLAN - 1]), standB = mitHistorie(BTP === PLAN ? ALLE[PLAN - 1] : ALLE[BTP - 1]);
const IST = perioden[PLAN].ist || null;                 // Ist-Werte, falls die Periode schon gelaufen ist
const RUECK = !!IST;
const VGL = IST || perioden[PLAN - 1]?.ist || null;     // Vergleichsspalte
const VGL_L = IST ? `Ist P${PLAN}` : `Ist P${PLAN - 1}`;
window.addEventListener('hashchange', () => location.reload());
document.title = `TOPSIM Spielwiese – ${RUECK ? 'Rückblick' : 'Planung'} Periode ${PLAN}`;
document.querySelector('header h1').textContent = `TOPSIM Spielwiese · ${RUECK ? 'Rückblick' : 'Planung'} Periode ${PLAN}`;
document.querySelector('header .sub').textContent = `Unternehmen 1 · Copy Classic · Ausgangslage: ${stand.periode === 0 ? 'Sammelbericht Periode 0' : 'Sammelbericht Periode ' + stand.periode}`;
const sw = document.createElement('div'); sw.className = 'umschalter';
sw.innerHTML = PERIODEN.map(p => `<a href="#p${p}" class="${p === PLAN ? 'akt' : ''}">P${p}${perioden[p].ist ? ' (Ist)' : ' (Plan)'}</a>`).join('');
document.querySelector('header').insertBefore(sw, document.querySelector('header .legende'));
const N = perioden[PLAN].nachrichten;
const F0 = structuredClone(perioden[PLAN].entscheidung);
const A0 = M.standardAnnahmen(stand, N);
let F = structuredClone(F0), A = structuredClone(A0);
try { const s = JSON.parse(localStorage.getItem(SPEICHER) || 'null'); if (s) { F = { ...F, ...s.F }; A = { ...A, ...s.A }; } } catch (e) { /* kein Speicher */ }
const speichern = () => { try { localStorage.setItem(SPEICHER, JSON.stringify({ F, A })); } catch (e) { /* egal */ } };

let fTab = 'vertrieb', tab = 'guv', res, sz;
const dot = s => `<i class="dot d${s}"></i>`;
const dotE = e => e.s === 'ein' && e.sg === 0 ? '<i class="dot dein"></i>' : dot(e.sg);
const fv = (e, x = e.v) => {
  if (x == null) return '–';
  if (Math.abs(x) < 5e-7) x = 0;
  switch (e.u) {
    case 'MEUR': return fz(x, 2) + ' MEUR';
    case 'EUR': return fz(x, 2) + ' €';
    case '%': return fz(x, 2) + ' %';
    case 'Index': return fz(x, 3);
    case 'Punkte': return fz(x, 2);
    case 'MA': return fz(x, Number.isInteger(x) ? 0 : 1) + ' MA';
    case 'Stück': case 'Einheiten': return fz(x, 0) + ' Stk';
    case 'Stück/MA': return fz(x, 2) + ' Stk/MA';
    default: return fz(x, Math.abs(x) < 10 && !Number.isInteger(x) ? 3 : 0);
  }
};
const sgn = (x, d = 2) => (x > 0 ? '+' : x < 0 ? '−' : '±') + fz(Math.abs(x), d);

// =============================================================================================
// Formular
// =============================================================================================
const FELDER = {
  vertrieb: ['Vertrieb und Produktentwicklung', [
    ['Preis/Werbung', [['preis', 'Preis Markt 1', 'EUR', 10, 'preis'], ['werbung', 'Werbung Markt 1', 'MEUR', 0.5, 'werbung'],
      ...(N.markt2 ? [['m2', 'Aktiv auf Markt 2', 'Haken setzen', 'check'], ['preis2', 'Preis Markt 2', `FCU (= EUR / ${fz(N.markt2.wechselkurs, 2)}; ${fz(+F.preis / N.markt2.wechselkurs)} FCU ≙ ${fz(+F.preis)} €)`, 10], ['werb2', 'Werbung Markt 2', 'MEUR', 0.5]] : [])]],
    ['Vertrieb', [['vertrieb', 'Vertrieb Markt 1 (Anz. Personen)', 'Endbestand', 1, 'vertrieb'], ...(N.markt2 ? [['vertr2', 'Vertrieb Markt 2 (Anz. Personen)', 'Endbestand, zusätzlich zu Markt 1', 1]] : [])]],
    ['Corporate Identity', [['ci', 'Corporate Identity', 'MEUR', 0.5, 'ci']]],
    ['Produktentwicklung', [['tech', 'Mitarbeiterendbestand Technologie', 'Personen', 1], ['oeko', 'Ökologie', 'MEUR', 0.25], ['wa', 'Wertanalyse', 'MEUR', 0.25],
      ...(stand.neuentwicklung ? [['tech2', 'Technologie Gen. 2 (Mitarbeiterendbestand)', 'Personen, Neuentwicklung', 1], ['oeko2', 'Ökologie Gen. 2', 'MEUR', 0.25], ['wa2', 'Wertanalyse Gen. 2', 'MEUR', 0.25]] : [])]],
    ['Sonstige Märkte – Copy Classic', [['ga', 'Großabnehmer', `Stück (max. ${fz(N.ga_max)} à ${fz(N.ga_preis)} €)`, 500], ['aus_preis', 'Ausschreibung (Gebot)', `EUR/Stück, Lieferung P${PLAN + 1}`, 10]]],
    ...(N.relaunch ? [['Relaunch und Neueinführung', [['relaunch', 'Relaunch? Copy Classic', `einmalig ${fz(N.relaunch.kosten, 1)} MEUR, nur solange Gen. 2 nicht eingeführt`, 'check'], ['neu', 'Neueinführung? Copy Classic (Gen. 2)', 'Produktion, Einsatzstoffe, Kapazität und Neuerungseffekt sind modelliert (Neuerungseffekt ist Annahme)', 'check']]]] : []),
    ['Marktforschung', [['mafo', 'Marktforschungsbericht', `${fz(N.mafo ?? 0.1, 2)} MEUR`, 'check']]],
  ]],
  fertigung: ['Einkauf und Fertigung', [
    ['Einkauf', [['einkauf', 'Einsatzstoffe/Teile', 'Einheiten', 1000]]],
    ['Fertigung', [['fertigung', 'Fertigungsmenge', 'Stück', 500]]],
    ['Fertigungsanlagen', 'anlagen'],
    ['Desinvestitionen', 'desinv'],
    ['Umweltanlagen und Personal', [['umwelt', 'Investition in Umweltanlagen', 'MEUR', 0.5], ['po', 'Prozessoptimierung', 'MEUR', 0.5],
      ['pers_fe', 'Fertigungspersonal (Einstellungen/Entlassungen)', 'Anzahl, negativ = Entlassung', 10], ['training', 'Training pro Mitarbeiter', 'EUR', 100], ['pnk', 'Personalnebenkosten', '%', 1]]],
  ]],
  finanzen: ['Finanzen und Planwerte', [
    ['Finanzen', [['kurz', 'Kurzfristiger Kredit', 'MEUR', 1], ['lang', 'Langfristiger Kredit', 'MEUR', 1], ['wp', 'Kauf von Wertpapieren', 'MEUR', 1], ['div', 'Dividende absolut', 'MEUR', 0.5]]],
    ['Planwerte', [['plan_absatz', 'Angenommener Absatz Copy Classic Markt 1', 'Stück', 500], ...(N.markt2 ? [['plan_absatz2', 'Angenommener Absatz Copy Classic Markt 2', 'Stück', 100]] : []), ['plan_ekr', 'Geplante Eigenkapitalrendite', '%', 0.5], ['plan_ocf', 'Geplanter Operativer Cashflow', 'MEUR', 0.5]]],
  ]],
  annahmen: ['Annahmen', null],
};
const VP = { preis: stand.vorperiode.preis, werbung: stand.vorperiode.werbung, vertrieb: stand.vorperiode.vertrieb, ci: stand.vorperiode.ci };

function feldHtml([k, l, u, step, vpk]) {
  if (step === 'check') return `<div class="feld"><label>${l} <span class="einh">${u}</span></label><input type="checkbox" data-f="${k}" ${F[k] ? 'checked' : ''}></div>`;
  const anders = +F[k] !== +F0[k];
  return `<div class="feld"><label for="f_${k}">${l}<br><span class="einh">${u}</span></label>
    <input type="number" id="f_${k}" data-f="${k}" step="${step}" value="${F[k]}" class="${anders ? 'geaendert' : ''}" title="TOPSIM-Vorbelegung: ${fz(F0[k], 2)}">
    ${vpk ? `<div class="vp">P${stand.periode}: ${fz(VP[vpk], 2)}${stand.markt[vpk] ? ` · Ø Konkurrenz P${stand.periode}: ${fz(avgK(vpk), 2)}` : ''}</div>` : ''}</div>`;
}
const avgK = k => { const a = stand.markt[k].slice(1); return a.reduce((s, x) => s + x, 0) / a.length; };

function formular() {
  let h = `<div class="ftabs">${Object.entries(FELDER).map(([k, [t]]) => `<button data-ftab="${k}" class="${k === fTab ? 'akt' : ''}">${t}</button>`).join('')}</div><div class="fbody">`;
  if (fTab === 'annahmen') h += annahmenHtml();
  else FELDER[fTab][1].forEach(([titel, felder]) => {
    h += `<div class="fgruppe"><h3>${titel}</h3>`;
    if (felder === 'anlagen') {
      h += `<div class="typen"><span></span><span class="kopf">Typ A</span><span class="kopf">Typ B</span><span class="kopf">Typ C</span>`;
      [['inv', 'Investition (Anz. neue Anlagen)', 1], ['rat', 'Budget Rationalisierung (MEUR)', 0.5], ['ih', 'Instandhaltung pro Anlage (MEUR)', 0.1]].forEach(([g, l, st]) => {
        h += `<span>${l}</span>` + ['A', 'B', 'C'].map(t => `<input type="number" step="${st}" min="0" data-g="${g}" data-t="${t}" value="${F[g][t]}">`).join('');
      });
      h += `</div><div class="klein" style="margin-top:4px">Preise P${PLAN}: A ${fz(N.anlagen_preis.A)} · B ${fz(N.anlagen_preis.B)} · <b>C ${fz(N.anlagen_preis.C, 1)} MEUR${N.anlagen_text ? ' (Sonderangebot)' : ''}</b></div>`;
    } else if (felder === 'desinv') {
      h += `<div class="typen" style="grid-template-columns:1fr 60px 90px 60px"><span class="kopf" style="text-align:left">Anlage</span><span class="kopf">RLZ</span><span class="kopf">Restbuchwert</span><span class="kopf">Verkauf?</span>`;
      stand.anlagen.forEach(a => { const id = a.typ + a.nr;
        h += `<span>Typ ${a.typ} Nr. ${a.nr}</span><span style="text-align:center">${a.rlz}</span><span style="text-align:center">${fz(a.rbw, 2)}</span><input type="checkbox" data-desinv="${id}" ${F.desinv.includes(id) ? 'checked' : ''} style="justify-self:center">`; });
      h += `</div>`;
    } else h += felder.map(feldHtml).join('');
    h += `</div>`;
  });
  h += `<div class="knoepfe"><button class="knopf" id="reset">Alles auf TOPSIM-Vorbelegung</button><button class="knopf" id="planueb">Planwerte = Basis-Simulation</button></div>
    <p class="klein">Orange hinterlegt = abweichend von der Vorbelegung im TOPSIM-Formular. Eingaben bleiben in diesem Browser gespeichert.</p></div>`;
  $('formular').innerHTML = h;
}

function annahmenHtml() {
  const gruppen = [
    ['Nachfrage und Konkurrenz', ['absatz_fix', 'wachstum', 'wachstum_pess', 'wachstum_opt', 'konk_preis', 'konk_preis_spanne', 'konk_werbung', 'konk_vertrieb', 'konk_tech', 'konk_tech_plus', 'eigenfaktor', 'vorsicht', 'neuerung', 'spillover']],
    ...(N.markt2 ? [['Markt 2 und Relaunch', ['absatz2_fix', 'm2_faktor', 'm2_konk_preis', 'm2_konk_werbung', 'm2_konk_vertrieb', 'm2_skala', 'relaunch_wirkung']]] : []),
    ['Personal und Produktivität', ['fluk_fe', 'fehl', 'motiv', 'quali', 'lern', 'fluk_ek', 'fluk_vw', 'fluk_fue', 'fluk_vt']],
    ['Material und Fertigung', ['wa_index', 'nacharbeit']],
  ];
  let h = `<p class="klein" style="margin-top:10px">Hier stehen alle Werte, die nicht im Formular stehen, aber das Ergebnis beeinflussen. Vorschläge kommen aus den Berichten und Wirtschaftsnachrichten. Prozentwerte als Dezimalzahl (0,08 = 8 %).</p>`;
  gruppen.forEach(([t, ks]) => {
    h += `<div class="fgruppe ann"><h3>${t}</h3>`;
    ks.forEach(k => { const [l, u, s, hw] = M.ANNAHMEN[k]; const anders = String(A[k]) !== String(A0[k]);
      h += `<div class="feld"><i class="dot ${s === 'ein' ? 'dein' : 'd' + M.STUFE[s]}"></i><label for="a_${k}">${l} <span class="einh">${u}</span></label>
        <input type="number" step="any" id="a_${k}" data-a="${k}" value="${A[k] === '' ? '' : +(+A[k]).toFixed(5)}" class="${anders ? 'geaendert' : ''}" placeholder="Modell">
        <div class="hinw">${hw}${A0[k] !== '' ? ` · Vorschlag: ${+(+A0[k]).toFixed(4)}` : ''}</div></div>`; });
    h += `</div>`;
  });
  h += `<div class="knoepfe"><button class="knopf" id="areset">Annahmen auf Vorschlag</button></div>`;
  return h;
}

$('formular').addEventListener('input', ev => {
  const el = ev.target;
  if (el.dataset.f) { F[el.dataset.f] = el.type === 'checkbox' ? el.checked : (el.value === '' ? 0 : +el.value); el.classList.toggle('geaendert', el.type !== 'checkbox' && +F[el.dataset.f] !== +F0[el.dataset.f]); }
  else if (el.dataset.g) F[el.dataset.g][el.dataset.t] = el.value === '' ? 0 : +el.value;
  else if (el.dataset.desinv) { const id = el.dataset.desinv; F.desinv = F.desinv.filter(x => x !== id); if (el.checked) F.desinv.push(id); }
  else if (el.dataset.a) { const k = el.dataset.a; A[k] = el.value === '' ? (k === 'absatz_fix' ? '' : A0[k]) : +el.value; el.classList.toggle('geaendert', String(A[k]) !== String(A0[k])); }
  else return;
  speichern(); rechnen();
});
$('formular').addEventListener('click', ev => {
  const t = ev.target;
  if (t.dataset.ftab) { fTab = t.dataset.ftab; formular(); }
  else if (t.id === 'reset') { if (confirm('Alle Eingaben auf die TOPSIM-Vorbelegung zurücksetzen?')) { F = structuredClone(F0); speichern(); formular(); rechnen(); } }
  else if (t.id === 'areset') { A = structuredClone(A0); speichern(); formular(); rechnen(); }
  else if (t.id === 'planueb') { planUebernehmen(); }
});
function planUebernehmen() {
  const b = sz.basis;
  F.plan_absatz = Math.round((b.v('absatz') + b.v('ga_lief')) / 100) * 100; if (N.markt2) F.plan_absatz2 = Math.round(b.v('absatz2') / 100) * 100; F.plan_ekr = +b.v('ekr').toFixed(2); F.plan_ocf = +b.v('ocf').toFixed(2);
  speichern(); formular(); rechnen();
}

// =============================================================================================
// Rechnen und Anzeigen
// =============================================================================================
function rechnen() {
  sz = M.szenarien(stand, N, F, A); res = sz.basis;
  kacheln(); hinweise(); tabs();
}

function kacheln() {
  const K = [
    ['absatz', 'Absatz Markt 1'], ...(N.markt2 ? [['absatz2', 'Absatz Markt 2']] : []), ['umsatz', 'Umsatz'], ['be', 'Betriebsergebnis'], ['pue', 'Periodenüberschuss'], ['kasse', 'Kasse Ende P' + PLAN],
    ['ekr', 'EK-Rendite'], ['ocf', 'Operativer Cashflow'], ['ausl_anl', 'Auslastung Anlagen'], ['ausl_pers', 'Auslastung Personal'], ['pq', 'Planungsqualität'],
  ];
  $('kacheln').innerHTML = K.map(([k, l]) => {
    const e = res.E[k], p = sz.pess.v(k), o = sz.opt.v(k);
    const spanne = Math.abs(o - p) > 1e-6 ? `pess. ${fv(e, p)} · opt. ${fv(e, o)}` : 'in allen Szenarien gleich';
    let cls = '';
    if (k === 'ausl_pers' || k === 'ausl_anl') cls = e.v > 100.0001 ? 'warn' : e.v >= 95 ? 'ok' : 'mittel';
    if (k === 'kasse') cls = res.v('ueberz') > 0 ? 'warn' : '';
    if (k === 'pue') cls = e.v < 0 ? 'warn' : '';
    const ist = IST && vgl[k] != null ? `<div class="s" style="color:var(--text)"><b>Ist P${PLAN}: ${fv(e, vgl[k])}</b></div>` : '';
    return `<div class="kachel ${cls}" data-rw="${k}"><div class="l">${dotE(e)}${l}</div><div class="w">${fv(e)}</div><div class="s">${spanne}</div>${ist}</div>`;
  }).join('');
}

function hinweise() {
  const H = [], v = res.v, add = (c, t) => H.push([c, t]);
  const verfM1 = v('verfuegbar') - v('ga_lief');
  if (v('fert') < +F.fertigung) { const mA = v('fert_max_anl'), mP = v('fert_max_pers'), ue = (N.regeln && N.regeln.ueberstunden != null ? N.regeln.ueberstunden : 0.1) > 0, grund = mA < mP ? `die Anlagen (${fz(mA)} Stück; Personal würde bis ${fz(mP)} reichen)` : mP < mA ? `das Personal (${fz(mP)} Stück; die Anlagen würden bis ${fz(mA)} reichen)` : `Anlagen und Personal (je ${fz(mA)} Stück)`;
    add('rot', `Fertigung ${fz(F.fertigung)} geht nicht: Maximum ${ue ? 'mit Überstunden' : '(Überstundensperre, keine Überstunden)'} ${fz(v('fert'))} Stück. Begrenzt durch ${grund}.`); }
  if (v('k_schicht') > 0) add('rot', `Auslastung über 100 % → Zusatzschicht 2,50 MEUR, mehr Nacharbeit, Überstundenzuschlag. Anlagen ${fz(v('ausl_anl'), 1)} %, Personal ${fz(v('ausl_pers'), 1)} %.`);
  if (v('ueberz') > 0) add('rot', `Kasse reicht nicht: automatischer Überziehungskredit ${M.fm(v('ueberz'))} zu ${fz(v('zins_ueberz'), 1)} %. Ein kurzfristiger Kredit kostet nur ${fz(v('zins_kurz'), 1)} %.`);
  if (sz.pess.v('ungedeckt') > 0) add('gelb', `Nachfrage übersteigt das Angebot schon im pessimistischen Fall (${fz(sz.pess.v('nachfrage'))} vs. ${fz(verfM1)} Stück; Basis ${fz(v('nachfrage'))}). Ungedeckte Nachfrage geht zu 80 % an die Konkurrenz und kann die Kundenzufriedenheit senken. Optionen: Preis erhöhen (Basis-Nachfrage = Angebot bei ca. ${fz(M.preisFuerMenge(stand, N, F, A, verfM1))} €), Fertigung/Kapazität ausbauen.`);
  else if (v('ungedeckt') > 0) add('gelb', `Im Basis-Szenario bleiben ${fz(v('ungedeckt'))} Stück Nachfrage ungedeckt.`);
  if (sz.opt.v('fe_lager_end') > 0 && v('fe_lager_end') > 0) add('gelb', `Lagerendbestand ${fz(v('fe_lager_end'))} Fertiggeräte (100 €/Stück Lagerkosten, Altgeräte senken die Kundenzufriedenheit).`);
  if (v('es_nachl') > 0) add('gelb', `${fz(v('es_nachl'))} Einheiten Einsatzstoffe werden automatisch nachgeliefert (${fz(N.es_preise[0] * 1.2)} € statt ${fz(v('es_preis'))} €). Besser mehr bestellen.`);
  const naechst = [30000, 50000, 70000].find(s => s > +F.einkauf);
  if (naechst && v('es_bedarf') + 3000 > naechst) add('info', `Einkauf: Ab ${fz(naechst)} Einheiten gilt die nächste Preisstaffel. Der Bedarf liegt bei ${fz(v('es_bedarf'))}; Restbestand fließt in die nächste Periode.`);
  if (v('es_end') > 15000) add('gelb', `Hoher Endbestand Einsatzstoffe: ${fz(v('es_end'))} Einheiten (${fz(v('es_end') * 50 / 1e6, 2)} MEUR Lagerkosten, Kapitalbindung ${M.fm(v('es_end_wert'))}).`);
  if (v('ausl_pers') < 92) add('gelb', `Personalauslastung nur ${fz(v('ausl_pers'), 1)} % (Handbuch: ca. 98 % gilt als motivationsförderlich).`);
  if (v('kasse') > 10 && v('ueberz') === 0) add('info', `Kasse Ende P${PLAN} ${M.fm(v('kasse'))}: Liquidität wird nicht gebraucht. Optionen: Wertpapiere (Zins ${fz(N.zins_wp * 100, 1)} %, Schätzung), Dividende (max. ${M.fm(stand.bilanz.gewinnvortrag[0])}), Investitionen.`);
  if (+F.kurz > 0 && sz.pess.v('kasse') - +F.kurz > 1) add('info', `Der kurzfristige Kredit (${M.fm(+F.kurz)}) wäre laut Rechnung auch im pessimistischen Fall nicht nötig und kostet ${M.fm(res.v('zinsen'))} Zinsen.`);
  if (v('umw_ind') < 100) add('info', `Umweltindikator ${fz(v('umw_ind'), 2)} → Abgabe ${M.fm(v('k_umw'))}. Neue Anlagen (B 105, C 110) oder Verkauf der alten A1 (83) heben den Anlagenschnitt.`);
  const pa = Math.abs((v('absatz') + v('ga_lief')) / (+F.plan_absatz || 1) - 1), pe = Math.abs(v('ekr') - +F.plan_ekr), po = Math.abs(v('ocf') - +F.plan_ocf);
  if (pa > 0.02 || pe > 1 || po > 1) add('gelb', `Planwerte weichen von der Basis-Simulation ab (Absatz ${fz(+F.plan_absatz)} vs. ${fz(v('absatz') + v('ga_lief'))}, EKR ${fz(+F.plan_ekr, 1)} vs. ${fz(v('ekr'), 1)} %, OCF ${fz(+F.plan_ocf, 1)} vs. ${fz(v('ocf'), 1)} MEUR). Erwartete Planungsqualität ${fz(v('pq'), 1)} Punkte. Knopf „Planwerte = Basis-Simulation“ links.`);
  if (+F.aus_preis > 0) add('info', `Ausschreibung: Gebot ${fz(+F.aus_preis)} € wirkt erst in P${PLAN + 1} (Lieferung ${fz(N.ausschreibung_menge)} Stück und Zahlung). Siehe Reiter „Ausschreibung P${PLAN + 1}“.`);
  if (+F.tech < 35) add('gelb', `Weniger F&E-Personal: Technologieindex kann sinken. Aktuell ${fz(stand.markt.technologie[0], 2)} (Konkurrenz bis ${fz(Math.max(...stand.markt.technologie), 2)}). Wirkung auf die Nachfrage ist im Modell nicht enthalten.`);
  if (+F.tech2 > 0) add('info', `Neuentwicklung Gen. 2: ${fz(+F.tech2)} zusätzliche F&E-Mitarbeiter kosten ca. ${fz(+F.tech2 * N.gehalt.fue * (1 + F.pnk / 100 + 0.05) / 1e6, 2)} MEUR Personal je Periode. Technologieindex Gen. 2 danach ca. ${fz(v('g2_tech'), 1)} (Gen. 1: ${fz(W0(stand.fertigung.tech_index), 1)}; Schätzung). Siehe Reiter „Neuentwicklung Gen. 2“.`);
  if (!(+F.preis > 0)) add('rot', 'Preis fehlt oder ist 0: die Nachfrage ist dann nicht berechenbar.');
  else if (Math.abs(+F.preis / stand.vorperiode.preis - 1) > 0.05) add('rot', `Preis ${fz(+F.preis)} € liegt ${fz(Math.abs(+F.preis / stand.vorperiode.preis - 1) * 100, 1)} % ${+F.preis > stand.vorperiode.preis ? 'über' : 'unter'} dem Vorperiodenpreis (${fz(stand.vorperiode.preis)} €). Das Formular erlaubt nur ±5 %.`);
  if (+F.kurz > W0(stand.bilanz.eigenkapital)) add('gelb', `Kurzfristiger Kredit ${M.fm(+F.kurz)} übersteigt das Eigenkapital (${M.fm(W0(stand.bilanz.eigenkapital))}). Handbuch: der Basiszins gilt „bis zur Höhe des Eigenkapitals“, darüber ist der Zins unbekannt, das Modell rechnet mit dem gleichen Satz.`);
  if (+F.preis > stand.vorperiode.preis) add('info', `Preiserhöhung um ${fz(+F.preis - stand.vorperiode.preis)} €: Laut Handbuch bevorzugen Kunden konstante Preise (Kundenzufriedenheit). Das Modell rechnet nur die Preiselastizität.`);

  // ---- Markt 2, Relaunch, Neueinführung, Instandhaltung: alles, was das Modell nur schätzen kann
  if (N.markt2) {
    const kursP = Math.round(+F.preis / N.markt2.wechselkurs);
    if (N.pro) add('info', `<b>COPY Pro:</b> Entwicklung in P${PLAN} möglich, Markteinführung erst P${PLAN + 1}, Classic hat bei Engpässen Priorität. Das Modell bildet Pro noch nicht ab (Daten unter Wirtschaftsnachrichten).`);
  if (N.gen2_text && stand.produkt && stand.produkt.gen2) add('info', `<b>Gen. 2 am Markt:</b> ${N.gen2_text} Technologieindex Ende P${stand.periode}: ${fz(W0(stand.fertigung.tech_index), 1)}.`);
  if (F.m2 && !(+F.preis2 > 0)) add('gelb', `Markt 2 ist angehakt, aber der Preis ist 0 → kein Absatz Markt 2. Zum Vergleich: Markt-1-Preis ${fz(+F.preis)} € entspricht ${fz(kursP)} FCU bei Kurs ${fz(N.markt2.wechselkurs, 2)}.`);
    if (res.m2on) {
      const lo = sz.pess.v('absatz2'), hi = sz.opt.v('absatz2'), ohne = M.rechne(stand, N, { ...F, m2: false }, A), dPue = v('pue') - ohne.v('pue');
      add('info', `<b>Markt 2 (${stand.markt2 ? 'Modell an P' + stand.periode + ' kalibriert; Konkurrenz weiter geschätzt' : 'geschätzt, nicht gemessen'}):</b> erwartet ${fz(v('absatz2'))} Stück (pess. ${fz(lo)} · opt. ${fz(hi)}), Umsatz ${M.fm(v('umsatz_m2'))}; gegenüber „nicht aktiv“ ${dPue >= 0 ? '+' : '−'}${fz(Math.abs(dPue), 2)} MEUR Periodenüberschuss. Grundlage: Marktvolumen ${fz(N.markt2.anteil * 100, 0)} % von Markt 1 (≈ ${fz(v('m2_vol'))} Stück), unser Anteil ${fz(v('m2_anteil'), 1)} %.`);
      add('gelb', `<b>Nicht bestimmbar bei Markt 2:</b> (1) Preisniveau der Konkurrenz in FCU (angenommen ${fz(A.m2_konk_preis)} FCU); (2) unser Anteil als neuer Anbieter ohne Bekanntheit (Faktor ${fz(A.m2_faktor, 2)} auf das faire Sechstel); (3) Wirkung von Werbung und Vertrieb im kleinen Markt (Skalierung ${fz(A.m2_skala, 1)}); (4) ob „ca. 10 %“ sich auf die Vor- oder die Planperiode bezieht; (5) Zahlungsziel (hier wie Markt 1: 80 % sofort) und Kursänderungen; (6) Zusatzkosten wie Zoll oder Verpackung (nur 75 € Transport). Alle Werte stehen im Reiter Annahmen und lassen sich dort ändern.`);
      if (res.v('fe_lager_end') === 0 && v('absatz2') < v('nachfrage2')) add('gelb', `Markt 2: Nachfrage ${fz(v('nachfrage2'))} Stück, aber nur ${fz(v('absatz2'))} lieferbar, weil Markt 1 und Großabnehmer Vorrang haben.`);
    }
    if (!F.m2 && (+F.werb2 > 0 || +F.vertr2 > 0)) add('gelb', 'Werbung/Vertrieb Markt 2 sind eingetragen, aber Markt 2 ist nicht aktiv: das Modell rechnet sie nicht mit.');
  }
  if (N.relaunch) {
    const r0 = M.rechne(stand, N, { ...F, relaunch: false }, A), r1 = M.rechne(stand, N, { ...F, relaunch: true }, A), K = N.relaunch.kosten;
    const brutto = r1.v('be') + K - r0.v('be'), be = brutto > 1e-6 ? K / brutto * A.relaunch_wirkung : Infinity;
    add(F.relaunch ? 'gelb' : 'info', `<b>Relaunch Gen. 1:</b> kostet ${fz(K, 1)} MEUR einmalig. Mit der <i>geratenen</i> Wirkung von +${fz(A.relaunch_wirkung * 100, 1)} % Nachfrage ändert er das Betriebsergebnis um ${sgn(r1.v('be') - r0.v('be'))} MEUR (inkl. der Kosten). Break-even erst bei ca. ${Number.isFinite(be) ? '+' + fz(be * 100, 1) + ' %' : '– (keine zusätzlichen Verkäufe möglich, Kapazität/Lager ist die Grenze)'} Nachfrage. Die echte Wirkung steht nirgends; die Nachricht sagt nur „fängt besser auf“.`);
    if (F.relaunch && F.neu) add('rot', 'Relaunch und Neueinführung Gen. 2 gleichzeitig: laut Wirtschaftsnachricht gibt es den Relaunch nur, solange Gen. 2 nicht eingeführt ist.');
  }
  if (F.neu && stand.neuentwicklung) {
    const nw = stand.neuentwicklung, g1 = [W0(stand.fertigung.tech_index), W0(stand.fertigung.oeko_index), W0(stand.fertigung.wa_index)], g2 = [v('g2_tech'), v('g2_oeko'), v('g2_wa')];
    const okI = g2.every((x, i) => x > g1[i]);
    add('rot', `<b>Neueinführung Gen. 2 angehakt:</b> Gen. 2 läge laut Schätzung bei Technologie ${fz(g2[0], 1)} / Ökologie ${fz(g2[1], 1)} / Wertanalyse ${fz(g2[2], 2)} gegenüber Gen. 1 ${fz(g1[0], 1)} / ${fz(g1[1], 1)} / ${fz(g1[2], 2)} → Voraussetzung ${okI ? 'laut Schätzung erfüllt' : 'NICHT erfüllt (Umsatzeinbruch droht)'}. Unklar, ob die Indizes zu Beginn oder am Ende der Periode zählen. Produktion von Gen. 2 (50 Stück je MA, 0,9 Kapazitätseinheiten je Gerät, Einsatzstoffe, Betriebsstoffe) ist im Modell. Die Nachfragewirkung (Neuerungseffekt) ist eine <b>Annahme</b> (Reiter Annahmen), kein gemessener Wert.`);
  } else if (+F.tech2 > 0 && v('g2_tech') != null && stand.neuentwicklung) {
    const g1 = [W0(stand.fertigung.tech_index), W0(stand.fertigung.oeko_index), W0(stand.fertigung.wa_index)], g2 = [v('g2_tech'), v('g2_oeko'), v('g2_wa')];
    if (g2.every((x, i) => x > g1[i])) add('info', `Gen. 2 läge nach P${PLAN} laut Schätzung bei allen drei Indizes über Gen. 1 (${g2.map((x, i) => fz(x, i === 2 ? 2 : 1) + ' vs. ' + fz(g1[i], i === 2 ? 2 : 1)).join(' · ')}): Neueinführung wäre ab dann möglich. Die Schätzung beruht auf je einer Beobachtung (P3).`);
  }
  res.anlagen.forEach(a => { if (!a.weg && a.kap < a.norm * 0.9) add('rot', `Instandhaltung Typ ${a.typ} Nr. ${a.nr}: nur ${fz(a.ih, 2)} MEUR → Verfügbarkeit ${fz(a.vg * 100, 0)} % (${fz(a.kap)} statt ${fz(a.norm)} Stück). Die TOPSIM-Vorbelegung steht bei Typ C auf 0.`); });
  if (+A.vorsicht !== 0) add('info', `Die Nachfrage enthält einen <b>Vorsichtsabschlag von ${fz(A.vorsicht * 100, 1)} %</b> (Reiter Annahmen), weil die Schätzung in P3 zu hoch lag. Das ist Risikovorsorge, keine Messung: die Rückwärtstests streuen (P2 zu niedrig, P3 zu hoch).`);
  if (RUECK) H.unshift(['info', `<b>Rückblick:</b> Periode ${PLAN} ist schon gelaufen. Das Formular enthält eure tatsächlichen Entscheidungen, die Kacheln zeigen zusätzlich das Ist, die Tabellen haben eine Spalte „${VGL_L}“. Eingaben hier ändern nichts an P${NEUESTE}.`]);
  if (!H.length) add('gruen', 'Keine Auffälligkeiten.');
  const ic = { rot: '⛔', gelb: '⚠️', info: 'ℹ️', gruen: '✓' };
  $('hinweise').innerHTML = H.map(([c, t]) => `<li class="${c}"><span>${ic[c]}</span><span>${t}</span></li>`).join('');
}

// =============================================================================================
// Reiter
// =============================================================================================
const TABS = [['guv', 'GuV'], ['liq', 'Liquidität'], ['bilanz', 'Bilanz'], ['kosten', 'Kosten'], ['lager', 'Lager'], ['kap', 'Kapazität & Personal'], ['nachfrage', 'Nachfrage'],
  ['wirkung', 'Wirkung je Entscheidung'], ['plan', 'Planwerte'], ...(N.markt2 ? [['markt2', 'Markt 2']] : []), ['aus', `Ausschreibung P${PLAN + 1}`], ...(stand.neuentwicklung && N.gen2 ? [['gen2', 'Neuentwicklung Gen. 2']] : []), ['backtest', `Backtest P${BTP}`], ['news', 'Wirtschaftsnachrichten']];
function tabs() {
  $('tabs').innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'akt' : ''}">${l}</button>`).join('');
  $('tabinhalt').innerHTML = ({ guv, liq, bilanz, kosten, lager, kap, nachfrage: nachfrageTab, wirkung, plan, markt2: markt2Tab, aus, gen2, backtest, news })[tab]();
}
$('tabs').addEventListener('click', ev => { if (ev.target.dataset.tab) { tab = ev.target.dataset.tab; tabs(); } });

// Tabelle mit klickbaren Zeilen; Spalten pess / Basis / opt
function tabelle(zeilen, opt = {}) {
  const sc = opt.szen !== false;
  let h = `<table><tr><th>${opt.titel || 'Position'}</th>${sc ? '<th>pessimistisch</th><th>Basis</th><th>optimistisch</th>' : '<th>Wert</th>'}${opt.vp ? `<th>${VGL_L}</th>` : ''}</tr>`;
  zeilen.forEach(z => {
    if (typeof z === 'string') { h += `<tr class="zwischen"><td colspan="${(sc ? 4 : 2) + (opt.vp ? 1 : 0)}">${z}</td></tr>`; return; }
    const [k, l, cls, vz] = z, e = res.E[k]; if (!e) return;
    const w = x => fv(e, vz ? -x : x);
    h += `<tr class="klick ${cls || ''}" data-rw="${k}"><td>${dotE(e)}${l || e.t}</td>${sc ? `<td>${w(sz.pess.v(k))}</td><td><b>${w(e.v)}</b></td><td>${w(sz.opt.v(k))}</td>` : `<td>${w(e.v)}</td>`}${opt.vp ? `<td class="klein">${opt.vp[k] != null ? fv(e, opt.vp[k]) : ''}</td>` : ''}</tr>`;
  });
  return h + '</table>';
}
const IST_B = perioden[BTP].ist;   // Ist-Werte der Backtest-Periode
const IST_V = perioden[PLAN - 1]?.ist || null;   // Ist der Vorperiode (für Planungsqualität etc.)
const vgl = {};
if (VGL) {
  const I = VGL;
  Object.assign(vgl, { umsatz: I.umsatz, bestv: I.bestv, g_mat: I.k_es + I.k_bs, g_pers: I.k_lohn + I.k_eek + I.k_sozial + I.k_pnk + I.k_pens, g_afa: I.k_afa_geb + I.k_afa_anl + I.k_afa_umw,
    g_sonst: I.k_fix + I.k_ih + I.k_po + I.k_umw + I.k_nach + I.k_lager + I.k_werb + I.k_fue + I.k_transp + I.k_schicht + (I.k_verkverl || 0), be: I.be, zinsen: I.zinsen, gvst: I.gvst, steuern: I.steuern, pue: I.pue, ekr: I.ekr, ocf: I.ocf,
    kasse: I.kasse, ueberz: I.ueberz, ez_sum: I.ez_sum, az_sum: I.az_sum, az_pers: I.az_pers, az_mat: I.az_mat, bi_ford: I.ford, es_end_wert: I.es_wert, fe_end_wert: I.fe_wert, bi_masch: I.maschinen, bi_ek: I.ek, bi_aktiva: I.bilanzsumme,
    absatz: I.absatz, umsatz_m1: I.umsatz, fert: I.fertigung, hk_stk: I.hk_stk, ausl_anl: I.ausl_anl, ausl_pers: I.ausl_pers, pq: I.pq, kap_anl: I.kap_anl, fe_end: I.pers_end_fe, fe_fluk: I.fluk_fe, fe_fehl: I.fehl,
    fe_einsetzbar: I.einsetzbar, produktivitaet: I.produktivitaet, umw_ind: I.umw_ind, k_sozial: I.k_sozial, lk_es: I.k_lager, k_lager: I.k_lager });
  ['k_es', 'k_bs', 'k_lohn', 'k_eek', 'k_pnk', 'k_pens', 'k_afa_geb', 'k_afa_anl', 'k_afa_umw', 'k_fix', 'k_ih', 'k_po', 'k_umw', 'k_nach', 'k_lager', 'k_werb', 'k_fue', 'k_transp', 'k_schicht'].forEach(k => { vgl[k] = I[k]; });
}
const vp1 = vgl;

function guv() {
  return `<p class="klein">Gesamtkostenverfahren wie TNB11. Jede Zeile anklicken für den Rechenweg. Spalten: Nachfrage-Szenarien (die Kosten ändern sich nur, wenn sich der Absatz ändert).</p>` + tabelle([
    ['absatz', 'Absatz Markt 1 (Stück)'], ...(N.markt2 ? [['absatz2', 'Absatz Markt 2 (Stück)']] : []), ['ga_lief', 'Lieferung Großabnehmer (Stück)'], 'Erträge',
    ['umsatz_m1'], ...(N.markt2 ? [['umsatz_m2']] : []), ['umsatz_ga'], ['umsatz', 'Umsatzerlöse', 'summe'], ['bestv'], 'Aufwand',
    ['g_mat'], ['g_pers'], ['g_afa'], ['g_sonst'], ['be', 'Betriebsergebnis', 'summe'],
    ['wp_ertrag'], ['zinsen', 'Zinsen Kredite'], ['zins_ue', 'Zinsen Überziehung'], ['gvst', 'Gewinn vor Steuern', 'summe'], ['steuern', 'Steuern'], ['pue', 'Periodenüberschuss', 'summe'],
    'Kennzahlen', ['ekr'], ['ur'], ['hk_stk'], ['sk_stk'],
  ], { vp: vp1 });
}
function liq() {
  return `<p class="klein">Liquiditätsrechnung wie TNB12. Der kurzfristige Kredit aus P${stand.periode} (${M.fm(stand.bilanz.kredit_kurz[0])}) wird in P${PLAN} automatisch zurückgezahlt.</p>` + tabelle([
    'Einzahlungen', ['ez_akt'], ['ez_vp'], ['wp_ertrag'], ['ez_desinv'], ['ez_kredit'], ['ueberz'], ['ez_sum', 'Summe Einzahlungen', 'summe'],
    'Auszahlungen', ['az_mat'], ['az_pers'], ['az_sonst'], ['az_tilg'], ['zinsen'], ['az_inv'], ['F_wp', 'Kauf Wertpapiere'], ['az_div'], ['steuern'], ['zins_ue'], ['az_sum', 'Summe Auszahlungen', 'summe'],
    ['kasse', 'Kassenendbestand', 'summe'],
  ], { vp: vp1 }) + `<p class="klein">Kassenanfangsbestand: ${M.fm(stand.bilanz.kasse[0])} (TNB15 P${stand.periode}).</p>`;
}
function bilanz() {
  return `<div class="zwei"><div><h2>Aktiva</h2>${tabelle([['bi_grund'], ['bi_masch'], ['es_end_wert'], ['fe_end_wert'], ['bi_ford'], ['F_wp', 'Wertpapiere'], ['kasse'], ['bi_aktiva', 'Bilanzsumme', 'summe']], { vp: vp1 })}</div>
    <div><h2>Passiva und Kennzahlen</h2>${tabelle([['bi_ek', 'Eigenkapital'], ['bi_fk', 'Fremdkapital inkl. Pensionen'], ['ekq'], ['ocf'], ['bi_diff']])}</div></div>`;
}
function kosten() {
  return `<p class="klein">Kostenarten wie TNB07. Rechte Spalte: ${VGL_L} zum Vergleich.</p>` + tabelle([
    'Material', ['k_es'], ['k_bs'], 'Personal', ['k_lohn'], ['k_eek'], ['k_sozial'], ['k_pnk'], ['k_pens'], 'Abschreibungen', ['k_afa_geb'], ['k_afa_anl'], ['k_afa_umw'],
    'Sonstige', ['k_fix'], ['k_ih'], ['k_po'], ['k_umw'], ['k_nach'], ['k_lager'], ['k_werb'], ['k_fue'], ['k_transp'], ['k_schicht'], ['k_verkverl'],
    'Je Stück', ['hk', 'Herstellkosten gesamt'], ['hk_stk'], ['sk_stk'],
  ], { vp: vp1 });
}
function lager() {
  const v = res.v, L = stand.lager;
  const z = (l, m, w, k, cls = '') => { const e = res.E[k];
    return `<tr class="klick ${cls}" data-rw="${k}"><td>${e ? dotE(e) : ''}${l}</td><td>${fz(m)}</td><td>${m ? fz(w * 1e6 / m, 2) + ' €' : '–'}</td><td>${fz(w, 2)}</td></tr>`; };
  const kopf = '<table><tr><th>Position</th><th>Menge</th><th>€ je Stück</th><th>MEUR</th></tr>';
  let h = `<p class="klein">Aufbau wie TNB05 (Basis-Szenario). Jede Zeile anklicken für den Rechenweg.</p><div class="zwei"><div><h2>Einsatzstoffe/Teile</h2>${kopf}
    ${z('Lageranfangsbestand', v('es_anf'), v('es_anf_wert'), 'es_anf_wert')}
    ${z('+ Zugang vom Lieferanten', +F.einkauf, v('es_zugang'), 'es_zugang')}
    ${z('+ Nachlieferung (Expresszuschlag 20 %)', v('es_nachl'), v('es_nachl_wert'), 'es_nachl_wert')}
    ${z('− Abgang an Fertigung', v('es_bedarf'), v('k_es'), 'k_es')}
    ${z('= Lagerendbestand', v('es_end'), v('es_end_wert'), 'es_end_wert', 'summe')}</table>
    <p class="klein">Bewertung mit dem Durchschnittswert ${fz(v('es_avg'), 2)} €/Einheit. Bedarf = Fertigung ${fz(v('fert'))} / Wertanalyseindex ${fz(v('wa_eff'), 3)}.</p></div>
    <div><h2>Fertigprodukte Copy Classic</h2>${kopf}
    ${z('Lageranfangsbestand', v('fe_lager_anf'), v('fe_anf_wert'), 'fe_anf_wert')}
    ${z('+ Zugang von Fertigung', v('fert'), v('hk'), 'hk')}
    ${z('− Abgang Markt 1', v('absatz'), v('absatz') * v('fe_avg') / 1e6, 'absatz')}
    ${N.markt2 ? z('− Abgang Markt 2', v('absatz2'), v('absatz2') * v('fe_avg') / 1e6, 'absatz2') : ''}
    ${z('− Abgang Großabnehmer', v('ga_lief'), v('ga_lief') * v('fe_avg') / 1e6, 'ga_lief')}
    ${z('= Lagerendbestand', v('fe_lager_end'), v('fe_end_wert'), 'fe_end_wert', 'summe')}</table>
    <p class="klein">Bewertung mit dem Durchschnittswert ${fz(v('fe_avg'), 2)} €/Stück. Endbestand in den Szenarien: pess. ${fz(sz.pess.v('fe_lager_end'))} · Basis ${fz(v('fe_lager_end'))} · opt. ${fz(sz.opt.v('fe_lager_end'))} Stück.</p></div></div>`;
  h += `<h2 style="margin-top:12px">Lagerkosten und Bestandswirkung</h2>` + tabelle([['lk_es'], ['lk_fe'], ['k_lager', 'Lagerkosten gesamt', 'summe'], ['bestv'], ['fe_abg_wert']], { vp: VGL ? vgl : null });
  // Bestellhilfe
  const st = [0, 30000, 50000, 70000], bed = v('es_bedarf'), anf = v('es_anf'), noetig = Math.max(0, bed - anf);
  const opts = [...new Set([+F.einkauf, Math.ceil(noetig / 100) * 100, 30000, 50000, 70000])].filter(x => x >= 0).sort((a, b) => a - b);
  h += `<h2 style="margin-top:12px">Bestellhilfe Einsatzstoffe</h2>
    <p>Bedarf P${PLAN} ${fz(bed)} Einheiten, Lagerbestand ${fz(anf)} → mindestens <b>${fz(noetig)}</b> bestellen, sonst Nachlieferung zu ${fz(N.es_preise[0] * 1.2)} €. Preisstaffel P${PLAN}: ${N.es_preise.map((p, i) => `${i ? 'ab ' + fz(st[i]) : 'bis 29.999'}: ${fz(p)} €`).join(' · ')}.</p>
    <table><tr><th>Bestellmenge</th><th>Preis/Einheit</th><th>Nachlieferung</th><th>Endbestand</th><th>Lagerkosten</th><th>Δ PÜ P${PLAN}</th><th>Δ Kasse P${PLAN}</th></tr>
    ${opts.map(m => { const r2 = M.rechne(stand, N, { ...F, einkauf: m }, A);
      return `<tr${m === +F.einkauf ? ' style="font-weight:600;background:#fff6e0"' : ''}><td>${fz(m)}</td><td>${fz(r2.v('es_preis'))} €</td><td>${fz(r2.v('es_nachl'))}</td><td>${fz(r2.v('es_end'))}</td><td>${fz(r2.v('lk_es'), 2)}</td><td>${sgn(r2.v('pue') - v('pue'))}</td><td>${sgn(r2.v('kasse') - v('kasse'))}</td></tr>`; }).join('')}</table>
    <p class="klein">Ein höherer Endbestand belastet P${PLAN} (Lagerkosten 50 €/Einheit, Kasse), senkt aber den Einkauf in P${PLAN + 1}. Die Einkaufspreise der Folgeperiode sind vorher nicht bekannt.</p>`;
  return h;
}

function kap() {
  const v = res.v, max = Math.max(sz.opt.v('nachfrage'), v('kap_anl_ue'), v('kap_pers_ue'), +F.fertigung) * 1.05;
  const bar = (l, a, b, farbe, txt, k) => `<div class="zeile"${k ? ` data-rw="${k}" style="cursor:pointer"` : ''}><span>${l}</span><div class="spur"><div class="b" style="left:${a / max * 100}%;width:${Math.max(0.4, (b - a) / max * 100)}%;background:${farbe}"></div></div><span class="wert">${txt}</span></div>`;
  let h = `<h2>Engpass: Nachfrage gegen Kapazität</h2><div class="balken">
    ${bar('Nachfrage (pess.–opt.)', sz.pess.v('nachfrage'), sz.opt.v('nachfrage'), '#e3a3a0', `${fz(sz.pess.v('nachfrage') / 1000, 1)}–${fz(sz.opt.v('nachfrage') / 1000, 1)} T`, 'nachfrage_modell')}
    ${bar('Nachfrage Basis', 0, v('nachfrage'), '#c8382e', fz(v('nachfrage')), 'nachfrage_modell')}
    ${bar('Anlagen (mit Überstunden)', 0, v('kap_anl_ue'), '#b9d3ea', fz(v('kap_anl_ue')), 'kap_anl_ue')}
    ${bar('Anlagen (normal)', 0, v('kap_anl'), '#0b5fa5', fz(v('kap_anl')), 'kap_anl')}
    ${bar('Personal (mit Überstunden)', 0, v('kap_pers_ue'), '#c9e3d3', fz(v('kap_pers_ue')), 'kap_pers_ue')}
    ${bar('Personal (normal)', 0, v('kap_pers'), '#2e8b57', fz(v('kap_pers')), 'kap_pers')}
    ${bar('Fertigung geplant', 0, +F.fertigung, '#e08a00', fz(+F.fertigung), 'fert')}
    ${bar('Verfügbar für Markt 1', 0, v('verfuegbar') - v('ga_lief'), '#6b7684', fz(v('verfuegbar') - v('ga_lief')), 'absatz')}
  </div>`;
  const brauch = m => Math.ceil(m / (res.v('produktivitaet') * (1 - A.fehl)));
  h += `<div class="hinweisbox">Für 100 % Personalauslastung bei ${fz(+F.fertigung)} Stück braucht ihr rechnerisch ${fz(brauch(+F.fertigung))} Fertigungsmitarbeiter am Periodenende (bei ${fz(res.v('produktivitaet'), 2)} Stück/MA und ${fz(A.fehl * 100, 1)} % Fehlzeiten). Aktuell geplant: ${fz(v('fe_end'))}.
    Für 98 % (motivationsförderlich laut Handbuch): ${fz(brauch(+F.fertigung / 0.98))} MA.</div>`;
  h += `<div class="zwei"><div><h2>Fertigungspersonal</h2>${tabelle([['fe_anf'], ['F_pers_fe', 'Einstellungen/Entlassungen'], ['fe_fluk'], ['fe_end'], ['fe_fehl'], ['fe_einsetzbar'], ['fe_neuquote'], ['idx_einarb'], ['idx_po'], ['A_motiv', 'Motivationsindex'], ['produktivitaet'], ['kap_pers'], ['ausl_pers'], ['fe_ot']], { szen: false })}</div>
    <div><h2>Anlagen</h2>${tabelle(res.anlagen.filter(a => !a.weg).map(a => ['anl_' + a.typ + a.nr]).concat([['kap_anl'], ['ausl_anl'], ['k_schicht'], ['umw_anl'], ['umw_verb'], ['umw_ind'], ['k_umw']]), { szen: false })}
    ${res.anlagen.some(a => a.weg) ? `<p class="klein">Verkauft: ${res.anlagen.filter(a => a.weg).map(a => `${a.typ}${a.nr} (Resterlös ${M.fm(a.resterloes)})`).join(', ')}</p>` : ''}</div></div>`;
  h += `<h2 style="margin-top:14px">Personal aller Abteilungen</h2><table><tr><th>Abteilung</th><th>Anfang</th><th>Fluktuation</th><th>Einst.</th><th>Entl.</th><th>Ende</th><th>Gehalt</th><th>Personalkosten</th></tr>
    ${[['ek', 'Einkauf'], ['vw', 'Verwaltung'], ['fe', 'Fertigung'], ['fue', 'F&E'], ['vt', 'Vertrieb']].map(([j, nm]) => { const p = res.PZ[j];
      return `<tr class="klick" data-rw="p_${j}_end"><td>${dotE(res.E['p_' + j + '_end'])}${nm}</td><td>${fz(p.anf)}</td><td>${fz(p.fl)}</td><td>${fz(p.einst)}</td><td>${fz(p.entl)}</td><td><b>${fz(p.ziel)}</b></td><td>${fz(p.geh)} €</td><td>${fz(p.sum, 2)}</td></tr>`; }).join('')}</table>`;
  return h;
}

function nachfrageTab() {
  const ms = res.ms, mk = stand.markt, nb = res.nb;
  if (!ms) return `<div class="warnbox">Im Marktforschungsbericht P${stand.periode} hatten alle 6 Unternehmen identische Werte. Daraus lässt sich keine Preis- oder Werbewirkung schätzen. Das Modell nutzt hier nur die Handbuchwerte (Werbung +2.000 Stück je MEUR, Vertrieb +2.000 je 10 MA) und eine geschätzte Preiselastizität von −2,5.</div>
    ${tabelle([['A_wachstum', 'Marktwachstum (Wirtschaftsnachrichten)'], ['A_konk_preis'], ['M_konkpreis'], ['F_preis', 'Unser Preis'], ['nachfrage_modell'], ['nachfrage_pess'], ['nachfrage_opt'], ['absatz'], ['ungedeckt']], { szen: false })}
    ${IST ? `<p>Tatsächlich: potentieller Absatz ${fz(perioden[PLAN].ist.absatz)} Stück verkauft (siehe Backtest).</p>` : ''}`;
  let h = `<div class="warnbox"><b>Hier ist die größte Unsicherheit.</b> Die Nachfrage hängt davon ab, was die Konkurrenz in P${PLAN} macht, und das kann niemand vorhersagen. Das Modell ist eine begründete Schätzung, keine Spielregel.</div>
  <h2>1. Wie das Modell entsteht</h2>
  <p>Der Marktforschungsbericht P${stand.periode} (TNB02) zeigt für alle 6 Unternehmen Preis, Werbung, Vertrieb und den <i>potentiellen</i> Absatz (Nachfrage ohne Lieferengpässe). Daraus wird per Regression geschätzt, wie stark Preis, Werbung und Vertrieb die Nachfrage verschieben:</p>
  <div class="formel">ln(Nachfrage) = ${fz(ms.c, 3)} ${ms.e < 0 ? '−' : '+'} ${fz(Math.abs(ms.e), 2)} × ln(Preis / Ø-Preis) + ${fz(ms.w, 4)} × (Werbung − Ø) + ${fz(ms.v, 5)} × (Vertrieb − Ø)${ms.mitTech ? ` + ${fz(ms.t, 2)} × ln(Technologie / Ø-Technologie)` : ''}</div>
  <ul>
    <li><b>Preis:</b> 1 % teurer als der Marktdurchschnitt ≈ ${fz(-ms.e, 1)} % weniger Nachfrage (± ${fz(ms.se_e, 1)}). Das ist deutlich stärker als „reaktionsarm“ klingt.</li>
    <li><b>Werbung:</b> +1 MEUR über dem Schnitt ≈ +${fz(ms.w_stk)} Stück (± ${fz(ms.se_w / ms.w * ms.w_stk)}; Handbuch: ca. +2.000).</li>
    <li><b>Vertrieb:</b> +1 Mitarbeiter über dem Schnitt ≈ +${fz(ms.v_stk)} Stück (± ${fz(ms.se_v / ms.v * ms.v_stk)}; Handbuch: ca. +200). Statistisch kaum von 0 zu unterscheiden.</li>
    ${ms.mitTech ? `<li><b>Technologie:</b> 1 % höherer Technologieindex als der Marktdurchschnitt ≈ +${fz(ms.t, 2)} % Nachfrage (± ${fz(ms.se_t, 2)}). Seit P4 ziehen U2 bis U5 mit Technologie 126 bis 136 davon (wir 111,9). Wer nicht investiert, verliert relativ jede Periode Nachfrage, auch wenn der eigene Index gleich bleibt.</li>` : ''}
  </ul>
  <p class="klein">Geschätzt über ${ms.perioden} Periode${ms.perioden > 1 ? 'n gemeinsam' : ''} (${ms.n * ms.perioden} Datenpunkte, Reststreuung ${fz(ms.sigma * 100, 1)} %). Eine einzelne Periode allein schwankt stark (P2 allein: Preiselastizität −1,3 statt −3,6, weil die Preise fast gleich waren). Der Rückwärtstest (P1-Modell → P2) lag je Firma im Mittel 5 % daneben, bei uns 9 % zu niedrig. Deshalb gibt es das ±${fz(+A.prognose_fehler * 100, 0)} %-Band. Technologie, Ökologie, Bekanntheit und Kundenzufriedenheit stecken nur indirekt drin (im „Eigenfaktor“). Das Modell kennt nur den <i>relativen</i> Preis zu den anderen; wie der Gesamtmarkt auf ein gemeinsames Preisniveau reagiert, steckt im Wachstum.</p>
  <table><tr><th>Unternehmen</th><th>Preis</th><th>Werbung</th><th>Vertrieb</th><th>Technologie</th><th>potentieller Absatz</th><th>Modell</th><th>Abweichung</th><th>tatsächlich</th></tr>
  ${mk.firmen.map((u, i) => `<tr${i === 0 ? ' style="font-weight:600"' : ''}><td>${u}</td><td>${fz(mk.preis[i])}</td><td>${fz(mk.werbung[i], 1)}</td><td>${fz(mk.vertrieb[i])}</td><td>${fz(mk.technologie[i], 2)}</td><td>${fz(mk.potentiell[i])}</td><td>${fz(ms.fit[i])}</td><td>${sgn(ms.rest[i] * 100, 1)} %</td><td>${fz(mk.tatsaechlich[i])}</td></tr>`).join('')}
  <tr class="summe"><td>Markt</td><td>${fz(ms.pq)}</td><td>${fz(ms.wq, 2)}</td><td>${fz(ms.vq, 1)}</td><td></td><td>${fz(ms.summe)}</td><td></td><td></td><td>${fz(mk.tatsaechlich.reduce((s, x) => s + x, 0))}</td></tr></table>
  <p class="klein">U1 hat in P${stand.periode} ${fz(mk.tatsaechlich[0])} verkauft, obwohl die eigene Nachfrage nur ${fz(mk.potentiell[0])} war: Die ${fz(mk.tatsaechlich[0] - mk.potentiell[0])} Stück kamen von U2/U3, die nicht liefern konnten. Darauf kann man nicht planen (Annahme „Spillover“ = 0).</p>
  <h2>2. Rechnung für P${PLAN}</h2>
  ${tabelle([['A_wachstum', 'Marktwachstum (Wirtschaftsnachrichten)'], ['A_konk_preis', `Ø-Preis Konkurrenz P${PLAN} (Annahme)`], ['M_konkpreis'], ['F_preis', 'Unser Preis'], ['F_werbung', 'Unsere Werbung'], ['A_konk_werbung'], ['F_vertrieb', 'Unser Vertrieb'], ['A_konk_vertrieb'], ['A_eigenfaktor'], ['nachfrage_modell'], ['nachfrage_pess'], ['nachfrage_opt'], ['absatz'], ['ungedeckt']], { szen: false })}
  <h2 style="margin-top:14px">3. Preis gegen Nachfrage (Basis, alles andere wie eingegeben)</h2>`;
  const preise = []; for (let p = 2900; p <= 3400; p += 50) preise.push(p);
  const verfM1 = res.v('verfuegbar') - res.v('ga_lief');
  h += `<table><tr><th>Preis</th><th>Nachfrage pess.</th><th>Basis</th><th>opt.</th><th>Absatz Basis</th><th>Umsatz Markt 1</th><th>PÜ (Basis)</th></tr>` + preise.map(p => {
    const F2 = { ...F, preis: p }, r2 = M.rechne(stand, N, F2, A), d = s => M.nachfrage(stand, A, F2, res.ms, s).N;
    return `<tr${p === +F.preis ? ' style="font-weight:600;background:#fff6e0"' : ''}><td>${fz(p)} €</td><td>${fz(d('pess'))}</td><td>${fz(d('basis'))}</td><td>${fz(d('opt'))}</td><td>${fz(r2.v('absatz'))}</td><td>${fz(r2.v('umsatz_m1'), 2)}</td><td>${fz(r2.v('pue'), 2)}</td></tr>`;
  }).join('') + `</table><p class="klein">Verfügbar für Markt 1 bei eurer Fertigung: ${fz(verfM1)} Stück. Basis-Nachfrage = Angebot bei ca. ${fz(M.preisFuerMenge(stand, N, F, A, verfM1))} €. Nicht eingerechnet: Preiserhöhungen senken die Kundenzufriedenheit (Handbuch S. 15), Preissprünge über ±5 % zum Markt verlassen den reaktionsarmen Bereich.</p>`;
  return h;
}

function wirkung() {
  const v0 = res;
  const T = [
    ['Preis +50 €', { preis: +F.preis + 50 }, 'Kundenzufriedenheit sinkt bei Preiserhöhungen (nicht gerechnet).'],
    ['Preis −50 €', { preis: +F.preis - 50 }, 'Lohnt nur, wenn die Menge auch gefertigt werden kann.'],
    ['Werbung +1 MEUR', { werbung: +F.werbung + 1 }, 'Wirkt laut Handbuch auch in Folgeperioden nach (nicht gerechnet).'],
    ['Vertrieb +10 MA', { vertrieb: +F.vertrieb + 10 }, ''],
    ['Corporate Identity +1 MEUR', { ci: +F.ci + 1 }, 'Nur Kosten gerechnet. Wirkung auf Bekanntheit/Absatz ist langfristig und nicht bezifferbar (Handbuch empfiehlt ca. 3 MEUR).'],
    ['F&E-Technologie +5 MA', { tech: +F.tech + 5 }, 'Nur Kosten gerechnet. Höherer Technologieindex verbessert den Marktanteil, erhöht aber Nacharbeit.'],
    ['Fertigung +1.000 Stück', { fertigung: +F.fertigung + 1000 }, ''],
    ['Fertigungspersonal +20', { pers_fe: +F.pers_fe + 20 }, 'Viele Neueinstellungen senken Einarbeitungs- und Motivationsindex.'],
    ['Einkauf +10.000 Einheiten', { einkauf: +F.einkauf + 10000 }, `Rest bleibt auf Lager (50 €/Einheit, bindet Kapital), wird in P${PLAN + 1} verbraucht.`],
    ['Anlage C kaufen (Sonderpreis)', { inv: { ...F.inv, C: (+F.inv.C || 0) + 1 }, ih: { ...F.ih, C: F.ih.C || F.ih.A } }, 'Kapazität nützt nur mit genug Personal. Läuft 15 Perioden. Instandhaltung wie Typ A angesetzt.'],
    ['Anlage A1 verkaufen', { desinv: [...new Set([...F.desinv, 'A1'])] }, 'Spart Fixkosten und Instandhaltung, erhöht den Umweltschnitt, kostet 7.760 Kapazität.'],
    ...(N.markt2 ? [['Vertrieb Markt 2 +5 Personen', { m2: true, vertr2: (+F.vertr2 || 0) + 5, preis2: +F.preis2 || Math.round(+F.preis / N.markt2.wechselkurs) }, 'Wirkung je Mitarbeiter auf Markt 2 unbekannt (Annahme: wie Markt 1).'], ['Werbung Markt 2 +1 MEUR', { m2: true, werb2: (+F.werb2 || 0) + 1, preis2: +F.preis2 || Math.round(+F.preis / N.markt2.wechselkurs) }, 'Wirkung je MEUR auf Markt 2 unbekannt (Annahme: wie Markt 1, ggf. viel stärker).']] : []),
    ...(N.relaunch ? [['Relaunch Gen. 1 (2 MEUR)', { relaunch: true }, 'Wirkung auf die Nachfrage ist nur geschätzt (Annahme), nicht bekannt.']] : []),
    ['Großabnehmer +1.000 Stück', { ga: Math.min(N.ga_max, +F.ga + 1000) }, 'Hat Vorrang vor Markt 1. Lohnt nur, wenn die Geräte sonst nicht verkauft würden.'],
    ['Umweltanlagen +1 MEUR', { umwelt: +F.umwelt + 1 }, 'Senkt die Umweltabgabe, wirkt positiv auf Kundenzufriedenheit und Fehlzeiten (nicht gerechnet).'],
    ['Prozessoptimierung +1 MEUR', { po: +F.po + 1 }, 'Wirkung geschätzt (Handbuch: 2,5 MEUR ≈ +4 %). Erhöht laut Handbuch die Fehlzeiten.'],
    ['Training +200 €/MA', { training: +F.training + 200 }, 'Nur Kosten gerechnet. Wirkung auf Produktivität/Fehlzeiten nicht bekannt.'],
    ['Personalnebenkosten +2 %-Punkte', { pnk: +F.pnk + 2 }, 'Nur Kosten gerechnet. Senkt Fluktuation, Fehlzeiten und Nacharbeit (nicht beziffert).'],
    ['Kurzfristiger Kredit +5 MEUR', { kurz: +F.kurz + 5 }, ''],
    ['Wertpapiere +5 MEUR', { wp: +F.wp + 5 }, 'Zinssatz geschätzt.'],
    ['Paket: Anlage C + 150 MA + Fertigung 46.000 + Einkauf 50.000', { inv: { ...F.inv, C: (+F.inv.C || 0) + 1 }, ih: { ...F.ih, C: F.ih.C || F.ih.A }, pers_fe: +F.pers_fe + 150, fertigung: 46000, einkauf: 50000 }, 'Beispiel für Kapazitätsausbau. Viele Neueinstellungen senken die Produktivität (Einarbeitung); Motivation durch schnelles Wachstum nicht gerechnet.'],
  ];
  let h = `<p class="klein">Jede Zeile ändert genau eine Eingabe gegenüber eurem aktuellen Formular und zeigt die Veränderung im Basis-Szenario. Rechts steht, was das Modell dabei <b>nicht</b> berücksichtigt.</p>
  <table><tr><th>Änderung</th><th>Δ Absatz</th><th>Δ Umsatz</th><th>Δ Betriebsergebnis</th><th>Δ PÜ</th><th>Δ Kasse</th><th>Ausl. Anlagen</th><th>Ausl. Personal</th><th style="text-align:left">nicht im Modell</th></tr>`;
  T.forEach(([l, d, nicht]) => {
    const r2 = M.rechne(stand, N, { ...F, ...d }, A), D = k => r2.v(k) - v0.v(k), c = x => x > 0.005 ? 'pos' : x < -0.005 ? 'neg' : '';
    h += `<tr><td>${l}</td><td class="${c(D('absatz'))}">${sgn(D('absatz'), 0)}</td><td class="${c(D('umsatz'))}">${sgn(D('umsatz'))}</td><td class="${c(D('be'))}">${sgn(D('be'))}</td><td class="${c(D('pue'))}"><b>${sgn(D('pue'))}</b></td><td class="${c(D('kasse'))}">${sgn(D('kasse'))}</td><td>${fz(r2.v('ausl_anl'), 1)} %</td><td>${fz(r2.v('ausl_pers'), 1)} %</td><td class="klein" style="text-align:left">${nicht}</td></tr>`;
  });
  return h + '</table>';
}

function plan() {
  const b = sz.basis, rows = [['Absatz (Markt 1 + Großabnehmer)', 'absatz', b.v('absatz') + b.v('ga_lief'), sz.pess.v('absatz') + sz.pess.v('ga_lief'), sz.opt.v('absatz') + sz.opt.v('ga_lief'), +F.plan_absatz, 0],
    ...(N.markt2 ? [['Absatz Markt 2', 'absatz2', b.v('absatz2'), sz.pess.v('absatz2'), sz.opt.v('absatz2'), +F.plan_absatz2, 0]] : []),
    ['Eigenkapitalrendite (%)', 'ekr', b.v('ekr'), sz.pess.v('ekr'), sz.opt.v('ekr'), +F.plan_ekr, 2], ['Operativer Cashflow (MEUR)', 'ocf', b.v('ocf'), sz.pess.v('ocf'), sz.opt.v('ocf'), +F.plan_ocf, 2]];
  return `<p>Die Planwerte gehen in die <b>Planungsqualität</b> (TNB17) ein: 50 % Absatz, 25 % EK-Rendite, 25 % operativer Cashflow. Sie beeinflusst Rating und Aktienkurs. Am besten trägt man die Werte der Basis-Simulation ein.</p>
  <table><tr><th>Planwert</th><th>pessimistisch</th><th>Basis</th><th>optimistisch</th><th>euer Planwert</th></tr>
  ${rows.map(([l, k, bv, pv, ov, ein, d]) => `<tr class="klick" data-rw="${k}"><td>${l}</td><td>${fz(pv, d)}</td><td><b>${fz(bv, d)}</b></td><td>${fz(ov, d)}</td><td>${fz(ein, d)}</td></tr>`).join('')}</table>
  <p>Erwartete Planungsqualität mit euren Planwerten: <b>${fz(b.v('pq'), 1)} Punkte</b> ${IST ? `(tatsächlich: <b>${fz(IST.pq, 2)}</b>)` : (IST_V ? `(P${PLAN - 1}: ${fz(IST_V.pq, 2)})` : '')}. <button class="knopf voll" id="planueb2">Planwerte = Basis übernehmen</button></p>
  <div class="hinweisbox">Wenn der Absatz durch die Fertigung begrenzt ist (wie bei der aktuellen Vorbelegung), ist der Absatz-Planwert fast sicher. Unsicher bleiben dann vor allem Kosten in Personal und Material, also EKR und OCF in kleinem Umfang.</div>
  <h2 style="margin-top:12px">Auslastungsziele (bewertete Aufgabe)</h2>
  <p>Erwartete Auslastung Anlagen <b>${fz(b.v('ausl_anl'), 2)} %</b>, Personal <b>${fz(b.v('ausl_pers'), 2)} %</b>. Die Anlagenauslastung ist eine reine Spielregel-Rechnung (Fertigung / Kapazität) und damit exakt, solange ihr die Fertigung vorgebt. Die Personalauslastung hängt an Fluktuation, Fehlzeiten und Produktivität. Im Backtest P${BTP} lag das Modell dort ${fz(Math.abs(bt().r.v('ausl_pers') - IST_B.ausl_pers), 1)} %-Punkte daneben (Reiter „Backtest P1“).</p>`;
}
document.addEventListener('click', ev => { if (ev.target.id === 'planueb2') planUebernehmen(); });

function aus() {
  if (!N.ausschreibung_menge) return `<p>In Periode ${PLAN} gab es keine Ausschreibung.</p>`;
  const b = res, gebot = +F.aus_preis, Q = N.ausschreibung_menge, stf = [0, 30000, 50000, 70000];
  const tot = b.v('es_bedarf') + Q, ti = stf.reduce((i, x, j) => tot >= x ? j : i, 0);
  const es = N.es_preise[ti] / b.v('wa_eff'), lohnStk = N.gehalt.fe * (1 + F.pnk / 100 + 0.05) / b.v('produktivitaet');
  const varK = es + N.betriebsstoff + lohnStk + b.v('nach_stk');
  const hk = b.v('hk_stk');
  const techR = stand.markt.technologie.filter(x => x > stand.markt.technologie[0]).length;
  const frei = b.v('kap_anl') - b.v('fert');
  const mio = x => fz(x * Q / 1e6, 2);
  return `<p>${N.ausschreibung_text}. Transportkosten trägt bei Ausschreibungen der Kunde (Handbuch S. 14).</p>
  <div class="warnbox">Ob ihr den Zuschlag bekommt, hängt nur von den Geboten der anderen ab: nicht vorhersagbar. Bei gleichem Preis entscheidet die Produktqualität (unser Technologieindex ${fz(stand.markt.technologie[0], 2)}: ${techR === 0 ? 'der höchste' : techR + ' Konkurrenten liegen darüber'}). ${stand.markt.ausschreibung_gebote ? `Zur Orientierung: In der Ausschreibung aus P${PLAN - 1} boten ${stand.markt.firmen.map((f, i) => stand.markt.ausschreibung_gebote[i] > 0 ? `${f} ${fz(stand.markt.ausschreibung_gebote[i])} €` : '').filter(Boolean).join(', ')} (TNB02); der niedrigste Preis gewinnt. Die jetzige Ausschreibung hat eine andere Menge, die Gebote lassen sich also nicht übertragen.` : ''}</div>
  <table><tr><th>Größe (Schätzung für die Lieferung in P${PLAN + 1}, Preise P${PLAN})</th><th>je Stück</th><th>${fz(Q)} Stück</th></tr>
  <tr><td>Einsatzstoffe (${fz(N.es_preise[ti])} € bei Gesamtbezug ${fz(tot)} Einheiten / WA-Index ${fz(b.v('wa_eff'), 2)})</td><td>${fz(es, 0)} €</td><td>${mio(es)} MEUR</td></tr>
  <tr><td>Betriebsstoffe</td><td>${fz(N.betriebsstoff)} €</td><td>${mio(N.betriebsstoff)} MEUR</td></tr>
  <tr><td>Fertigungslohn inkl. PNK und Pension (${fz(N.gehalt.fe)} € × ${fz(1 + F.pnk / 100 + 0.05, 2)} / ${fz(b.v('produktivitaet'), 1)} Stk)</td><td>${fz(lohnStk, 0)} €</td><td>${mio(lohnStk)} MEUR</td></tr>
  <tr><td>Nacharbeit</td><td>${fz(b.v('nach_stk'), 0)} €</td><td>${mio(b.v('nach_stk'))} MEUR</td></tr>
  <tr class="summe"><td>Variable Kosten (Untergrenze, wenn Kapazität frei ist)</td><td>${fz(varK, 0)} €</td><td>${mio(varK)} MEUR</td></tr>
  <tr><td>Herstellkosten je Stück P${PLAN} (inkl. Fixkosten, Basis)</td><td>${fz(hk, 0)} €</td><td></td></tr>
  <tr><td>Selbstkosten je Stück P${PLAN} (Basis)</td><td>${fz(b.v('sk_stk'), 0)} €</td><td></td></tr>
  ${gebot > 0 ? `<tr class="summe"><td>Euer Gebot ${fz(gebot)} € → Deckungsbeitrag über variable Kosten</td><td>${fz(gebot - varK, 0)} €</td><td>${mio(gebot - varK)} MEUR</td></tr>` : ''}
  </table>
  <p class="klein">Zum Vergleich: Großabnehmer zahlt in P${PLAN} ${fz(N.ga_preis)} €, Markt 1 rund ${fz(+F.preis)} € (minus 25 € Transport). Kapazität: In P${PLAN} sind bei der aktuellen Eingabe ${fz(Math.max(0, frei))} Stück Anlagenkapazität frei. Die ${fz(Q)} Stück haben in P${PLAN + 1} Vorrang vor Markt 1 und brauchen ${frei >= Q ? 'keine zusätzliche Anlage' : `etwa ${fz(Q - Math.max(0, frei))} Stück zusätzliche Kapazität (Typ C: ca. 20.900 Stück je Anlage bei 1,0 MEUR Instandhaltung, Kauf ${fz(N.anlagen_preis.C, 1)} MEUR; Typ A: ca. 11.000–13.000 Stück)`}, sonst fehlen sie am Markt 1. Außerdem wirkt die 35-Stunden-Woche: mehr Personal je Stück (${fz(b.v('produktivitaet'), 1)} Stück je MA). Ein Gebot nahe den variablen Kosten lohnt nur mit freier Kapazität.</p>`;
}

function gen2() {
  const nw = stand.neuentwicklung, G = N.gen2, b = res, t2 = +F.tech2 || 0;
  const mj = nw.mannjahre[0], proMJ = nw.pro_mj ? nw.pro_mj[0] : (nw.tech_ziel - nw.tech[0]) / mj;
  const gen1T = stand.fertigung.tech_index[0], gen1O = stand.fertigung.oeko_index[0], gen1W = stand.fertigung.wa_index[0];
  const zielT = Math.max(nw.tech_ziel, gen1T), bedMA = Math.max(0, Math.ceil((zielT + 0.01 - nw.tech[0]) / proMJ));
  const kostMA = N.gehalt.fue * (1 + F.pnk / 100 + 0.05);
  const gen1 = { es: N.es_preise[2] / b.v('wa_eff'), bs: N.betriebsstoff, lohn: N.gehalt.fe * (1 + F.pnk / 100 + 0.05) / 45 };
  const gen2 = { es: G.es_preise[2] / G.es_einheiten, bs: G.betriebsstoff, lohn: N.gehalt.fe * (1 + F.pnk / 100 + 0.05) / G.ma_prod };
  const s1 = gen1.es + gen1.bs + gen1.lohn, s2 = gen2.es + gen2.bs + gen2.lohn;
  return `<p>${N.gen2_text}</p>
  <div class="warnbox"><b>Im Modell ist nur der Aufwand der Entwicklung</b> (Personal, Ökologie, Wertanalyse Gen. 2). Der Markteffekt der Einführung (Neuerungseffekt, Wegfall von Gen. 1, Verschrottung des Lagers) ist nicht berechenbar. Die Fortschrittsrechnung unten ist eine lineare Schätzung aus einer einzigen Angabe.</div>
  <h2>Stand und Anforderung</h2>
  <table><tr><th></th><th>Gen. 2 jetzt</th><th>Gen. 1 jetzt</th><th>nötig für Einführung</th></tr>
  <tr><td>Technologieindex</td><td>${fz(nw.tech[0], 2)}</td><td>${fz(stand.fertigung.tech_index[0], 2)}</td><td>mind. ${fz(nw.tech_ziel, 0)} und über Gen. 1 (Gen. 1 steigt weiter)</td></tr>
  <tr><td>Ökologieindex</td><td>${fz(nw.oeko[0], 1)}</td><td>${fz(stand.fertigung.oeko_index[0], 2)}</td><td>über Gen. 1</td></tr>
  <tr><td>Wertanalyseindex</td><td>${fz(nw.wa[0], 2)}</td><td>${fz(stand.fertigung.wa_index[0], 2)}</td><td>über Gen. 1</td></tr></table>
  <h2>Aufwand und Dauer (Schätzung)</h2>
  <table><tr><th>Größe</th><th>Wert</th></tr>
  <tr><td>Entwicklungsleistung</td><td>${fz(proMJ, 3)} Punkte je F&E-Mitarbeiter und Periode (${nw.pro_mj ? 'beobachtet in P3: 150 MA → +15,65' : 'Textwert: 170–180 Mannjahre für 80 → 100'}; bei vielen Mitarbeitern eher weniger)</td></tr>
  <tr><td>Technologie fehlt bis über Gen. 1 (${fz(zielT, 2)})</td><td>${fz(Math.max(0, zielT - nw.tech[0]), 2)} Punkte, also etwa ${fz(bedMA)} F&E-Mitarbeiter in einer Periode</td></tr>
  ${nw.oeko_je_meur ? `<tr><td>Ökologie fehlt bis über Gen. 1 (${fz(gen1O, 2)})</td><td>${fz(Math.max(0, gen1O - nw.oeko[0]), 2)} Punkte, also etwa ${fz(Math.max(0, gen1O + 0.01 - nw.oeko[0]) / nw.oeko_je_meur[0], 1)} MEUR (P3: 9 MEUR → +21,45)</td></tr>` : ''}
  ${nw.wa_je_meur ? `<tr><td>Wertanalyse fehlt bis über Gen. 1 (${fz(gen1W, 2)})</td><td>${fz(Math.max(0, gen1W - nw.wa[0]), 3)}, also etwa ${fz(Math.max(0, gen1W + 0.005 - nw.wa[0]) / nw.wa_je_meur[0], 1)} MEUR (P3: 4 MEUR → +0,13)</td></tr>` : ''}
  <tr><td>Personalkosten je Periode für ${fz(t2 || 88)} MA (${fz(N.gehalt.fue)} € × ${fz(1 + F.pnk / 100 + 0.05, 2)})</td><td>${fz((t2 || 88) * kostMA / 1e6, 2)} MEUR (+ ${fz((t2 || 88) * N.einstellung / 1e6, 2)} MEUR Einstellung einmalig)</td></tr>
  ${t2 > 0 ? `<tr class="summe"><td>Euer Formular: Gen. 2 am Ende P${PLAN} (Schätzung): Technologie / Ökologie / Wertanalyse</td><td>${fz(b.v('g2_tech'), 1)} / ${b.E.g2_oeko ? fz(b.v('g2_oeko'), 1) : '–'} / ${b.E.g2_wa ? fz(b.v('g2_wa'), 2) : '–'}</td></tr>` : ''}</table>
  <h2>Gen. 1 gegenüber Gen. 2 (Variable Kosten je Stück, grob)</h2>
  <table><tr><th></th><th>Gen. 1</th><th>Gen. 2</th></tr>
  <tr><td>Kapazitätseinheiten je Gerät</td><td>1,0</td><td>${fz(G.kap_einheiten, 1)} (ca. +11 % Stück je Anlage)</td></tr>
  <tr><td>Fertigung je Mitarbeiter</td><td>45</td><td>${fz(G.ma_prod)} (ohne Einarbeitungs- und Lerneffekte)</td></tr>
  <tr><td>Einsatzstoffe je Stück (Preisstufe 50.000–69.999)</td><td>${fz(gen1.es, 0)} €</td><td>${fz(gen2.es, 0)} €</td></tr>
  <tr><td>Betriebsstoffe</td><td>${fz(gen1.bs)} €</td><td>${fz(gen2.bs)} €</td></tr>
  <tr><td>Fertigungslohn inkl. PNK und Pension</td><td>${fz(gen1.lohn, 0)} €</td><td>${fz(gen2.lohn, 0)} €</td></tr>
  <tr class="summe"><td>Summe variable Kosten</td><td>${fz(s1, 0)} €</td><td>${fz(s2, 0)} € (${fz(s2 - s1, 0)} €)</td></tr></table>
  <p class="klein">Wichtig für die Ausschreibung Easy-Lease: Wird Gen. 2 in der Lieferperiode eingeführt, muss die Ausschreibung mit Gen. 2 beliefert werden (laut Text). Wann die Neuentwicklung sinnvoll ist, hängt vor allem am Markteffekt, den das Spiel nicht vorab nennt.</p>`;
}

let _bt;
function bt() { if (!_bt) { const p = perioden[BTP]; const AB = { ...M.standardAnnahmen(standB, p.nachrichten), absatz_fix: p.ist.absatz }; _bt = { r: M.rechne(standB, p.nachrichten, p.entscheidung, AB), A: AB }; } return _bt; }
const BT_GRUND = {
  1: { fe_fluk: 'Fluktuationsrate P0 (6,0 %) statt P1 (5,6 %)', fe_fehl: 'Fehlzeitenquote P0 (5,5 %) statt 4,5 %', produktivitaet: 'Motivationsindex war Ende P0 noch 1,000; P1 dann 1,013', ausl_pers: 'Folge von Fehlzeiten und Produktivität', k_es: 'Wertanalyseindex: aus P0 nicht absehbar, dass er auf 1,02 steigt', k_lohn: 'Personalbestand 3 MA daneben', k_nach: 'Nacharbeit je Stück stieg von 30,75 € auf 34,57 €', k_lager: 'Folge des Einsatzstoffverbrauchs' },
  3: { fe_fluk: 'Fluktuationsrate P2 (5,1 %) statt P3 (5,5 %)', fe_end: 'Folge der Fluktuation', fe_fehl: 'Fehlzeitenquote P2 (3,5 %) statt P3 (3,7 %); Personalaufbau um 40 % erhöht sie, nicht beziffert', fe_einsetzbar: 'Folge von Fluktuation und Fehlzeiten', produktivitaet: 'Motivationsindex fiel von 1,025 auf 1,016; Einarbeitung (39,8 % neue MA) aus 4 Punkten, der letzte nur aus P3 selbst', ausl_pers: 'Folge von Fehlzeiten und Produktivität', p_ek_end: 'Höherer Technologieindex verlangt mehr Einkaufspersonal (Handbuch S. 25), nicht beziffert', k_lohn: 'Folge der Personalbestände', hk_stk: 'Folge von Lohn und Nacharbeit', k_nach: 'Nacharbeit je Stück: Basis + 51,6 € × Anteil neuer MA, aus P1–P3 kalibriert (P3 selbst ist darin enthalten, also kein unabhängiger Test)' },
  2: { fe_fluk: 'Fluktuationsrate P1 (5,6 %) statt P2 (5,1 %)', fe_end: 'Folge der Fluktuation', fe_fehl: 'Fehlzeitenquote P1 (4,5 %) statt P2 (3,5 %): ließ sich nicht vorhersehen', fe_einsetzbar: 'Folge von Fluktuation und Fehlzeiten', produktivitaet: 'Motivationsindex war Ende P1 1,013, in P2 dann 1,025', ausl_pers: 'Folge von Fehlzeiten und Produktivität', p_ek_end: 'Höherer Technologieindex verlangt mehr Einkaufspersonal (Handbuch S. 25), nicht beziffert: +2 MA', k_lohn: 'Folge der Personalbestände (Fertigung −4, Einkauf −2)', k_eek: 'Folge der Personalbewegungen', k_pnk: 'Folge der Löhne', k_nach: 'Nacharbeit je Stück stieg von 34,57 € auf 39,77 € (Modell: Anstieg der Vorperiode fortgeschrieben)', hk_stk: 'Folge von Lohn und Nacharbeit', umw_ind: 'Folge des Verbrauchs und der Ökologie' },
}[BTP] || {};
function backtest() {
  const { r } = bt(), I = IST_B, G = BT_GRUND, pv = BTP - 1;
  const Z = [['absatz', 'absatz', 'vorgegeben (Ist)'], ['fert', 'fertigung'], ['kap_anl', 'kap_anl'], ['fe_fluk', 'fluk_fe'], ['fe_end', 'pers_end_fe'], ['fe_fehl', 'fehl'],
    ['fe_einsetzbar', 'einsetzbar'], ['produktivitaet', 'produktivitaet'], ['ausl_anl', 'ausl_anl'], ['ausl_pers', 'ausl_pers'], ['p_ek_end', 'pers_ek'], ['p_vw_end', 'pers_vw'], ['umw_ind', 'umw_ind'],
    ['umsatz', 'umsatz'], ['k_es', 'k_es'], ['k_lohn', 'k_lohn'], ['k_eek', 'k_eek'], ['k_pnk', 'k_pnk'], ['k_pens', 'k_pens'], ['k_afa_anl', 'k_afa_anl'], ['k_verkverl', 'k_verkverl'], ['k_afa_umw', 'k_afa_umw'], ['k_fix', 'k_fix'], ['k_ih', 'k_ih'],
    ['k_umw', 'k_umw'], ['k_nach', 'k_nach'], ['k_lager', 'k_lager'], ['k_werb', 'k_werb'], ['k_fue', 'k_fue'], ['k_transp', 'k_transp'], ['hk_stk', 'hk_stk'],
    ['be', 'be'], ['zinsen', 'zinsen'], ['steuern', 'steuern'], ['pue', 'pue'], ['kasse', 'kasse'], ['bi_ford', 'ford'], ['es_end_wert', 'es_wert'], ['bi_masch', 'maschinen'], ['bi_ek', 'ek'], ['bi_aktiva', 'bilanzsumme'], ['ocf', 'ocf'], ['ekr', 'ekr'], ['pq', 'pq']];
  return `<p>So wird geprüft, ob man dem Modell trauen kann: Es startet mit dem <b>Stand Ende P${pv}</b>, bekommt eure <b>echten Entscheidungen aus P${BTP}</b> und nur das Wissen, das Ende P${pv} da war. Einzige Ausnahme: der Absatz wird auf den Ist-Wert ${fz(I.absatz)} gesetzt, weil die Nachfrage nicht rückwirkend prüfbar ist (das Nachfragemodell braucht die P${BTP}-Marktdaten selbst).</p>
  <div class="hinweisbox"><b>Ergebnis:</b> Betriebsergebnis ${sgn(r.v('be') - I.be)} MEUR, Periodenüberschuss ${sgn(r.v('pue') - I.pue)} MEUR, Kasse ${sgn(r.v('kasse') - I.kasse)} MEUR daneben. Die Abweichungen stammen aus den gelben „abgeleiteten“ Werten (Fluktuation, Fehlzeiten, Produktivität, Nacharbeit, Einkaufspersonal). Die grünen Spielregel-Positionen (Umsatz, Material, Abschreibungen, Verkaufsverlust, Fixkosten, Instandhaltung, Werbung, Lager, Maschinen) treffen auf 0,01 MEUR genau.</div>
  <table><tr><th>Position</th><th>Modell</th><th>Ist P${BTP}</th><th>Abweichung</th><th style="text-align:left">Grund</th></tr>
  ${Z.map(([k, i, g]) => { const e = r.E[k], x = I[i] ?? 0, d = e.v - x, gross = Math.abs(d) > (e.u === 'MEUR' ? 0.03 : e.u === '%' ? 0.1 : e.u === 'EUR' ? 2 : 0.5);
    return `<tr><td>${dot(e.sg)}${e.t}</td><td>${fv(e)}</td><td>${fv(e, x)}</td><td class="${gross ? 'neg' : ''}">${sgn(d, e.u === 'MEUR' || e.u === '%' || e.u === 'EUR' || e.u === 'Stück/MA' ? 2 : e.u === 'Index' ? 2 : 0)}</td><td class="klein" style="text-align:left">${g || G[k] || ''}</td></tr>`; }).join('')}</table>
  <p class="klein">Für P${PLAN} sind die gelben Werte bereits auf die letzten Ist-Werte aktualisiert (Annahmen-Reiter links). Die Bilanz des Modells geht immer exakt auf (Probe: Aktiva − Passiva = ${fz(r.v('bi_diff'), 6)}).</p>`;
}


function markt2Tab() {
  const m = N.markt2, v = res.v;
  if (!res.m2on) return `<p>Markt 2 ist ${F.m2 ? 'angehakt, aber ohne Preis (FCU): kein Absatz' : 'nicht aktiv (Haken „Aktiv auf Markt 2“ im Formular)'}.</p><div class="warnbox">${m.text}</div>`;
  return `<p>${m.text}</p>
  <div class="warnbox"><b>Alles auf dieser Seite ist geschätzt.</b> Für Markt 2 gibt es noch keinen Marktforschungsbericht. Das Modell nimmt: Gesamtmarkt = ${fz(m.anteil * 100, 0)} % des potentiellen Absatzes von Markt 1, unser Anteil = ${fz(A.m2_faktor, 2)} × ein Sechstel, Preis-, Werbe- und Vertriebswirkung wie auf Markt 1. Die Szenarien streuen ±${fz(40, 0)} % zusätzlich zum Marktwachstum. Zeilen anklicken für den Rechenweg.</div>` +
  tabelle([['m2_vol'], ['m2_anteil'], ['nachfrage2'], ['absatz2'], ['umsatz_m2'], ['k_transp', 'Transportkosten (Markt 1 + Markt 2)'], ['F_vertr2', 'Vertrieb Markt 2 (MA)'], ['F_werb2', 'Werbung Markt 2 (MEUR)']]) +
  `<p class="klein">Erlös je Gerät ${fz(+F.preis2 * m.wechselkurs)} € (${fz(+F.preis2)} FCU × ${fz(m.wechselkurs, 2)}), Transport ${fz(m.transport)} € je Gerät, Zahlung wie Markt 1 angenommen (80 % sofort, 20 % Forderung). Markt 1 hat Lieferpriorität: Reicht die Menge nicht, fällt zuerst Markt 2 aus${sz.opt.v('absatz2') < sz.opt.v('nachfrage2') ? ` (im optimistischen Fall verkauft Markt 1 alles, Markt 2 bekommt nur ${fz(sz.opt.v('absatz2'))} Stück)` : ''}.</p>`;
}

function news() {
  const z = [['Marktwachstum', N.wachstum_text, `Szenarien ${N.wachstum.map(x => fz(x * 100) + ' %').join(' / ')}`],
    ['Einsatzstoffe', N.es_text || '', `Staffel ${N.es_preise.map(fz).join(' / ')} €; Nachlieferung ${fz(N.es_preise[0] * 1.2)} €`],
    ['Löhne', N.gehalt_text || '', Object.entries(N.gehalt).map(([k, x]) => `${k.toUpperCase()} ${fz(x / 1000)} T€`).join(', ')],
    ['Einstellungskosten', '', `${fz(N.einstellung)} € je Einstellung (auch Ersatz der Fluktuation)`],
    ['Zinsen', N.zins_text || '', `kurz ${fz(res.v('zins_kurz'), 1)} %, lang ${fz(res.v('zins_lang'), 1)} %, Überziehung ${fz(res.v('zins_ueberz'), 1)} % (inkl. Ratingeffekt ${stand.rating[0]})`],
    ['Wertpapiere', N.zins_wp_text || '', fz(N.zins_wp * 100, 1) + ' %'],
    ['Betriebsstoffe', N.betriebsstoff_text || '', fz(N.betriebsstoff) + ' €/Stück'],
    ['Großabnehmer', '', N.ga_max ? `bis ${fz(N.ga_max)} Stück à ${fz(N.ga_preis)} €, Zahlung sofort, kein Transport` : 'keiner'],
    ['Ausschreibung', N.ausschreibung_text || '', N.ausschreibung_menge ? `Reiter „Ausschreibung P${PLAN + 1}“` : 'keine'],
    ['Arbeitszeit', N.grundprod_text || '', N.grundprod ? `Grundproduktivität ${fz(N.grundprod)} Stück je Mitarbeiter statt 50` : ''],
    ['Sozialplan', N.sp_text || '', N.sp_ab_erster ? 'Sozialplankosten in der Fertigung ab der ersten Entlassung (mind. 15.000 € je Entlassung angenommen)' : ''],
    ['Markt 2', N.markt2 ? N.markt2.text : '', N.markt2 ? `Reiter „Markt 2“ (Nachfrage geschätzt, nicht gemessen); Kurs ${fz(N.markt2.wechselkurs, 2)}, Transport ${fz(N.markt2.transport)} € je Gerät` : ''],
    ['Relaunch Gen. 1', N.relaunch ? N.relaunch.text : '', N.relaunch ? `${fz(N.relaunch.kosten, 1)} MEUR Kosten; Wirkung nur als Annahme (+${fz(A.relaunch_wirkung * 100, 1)} % Nachfrage)` : ''],
    ['Neuentwicklung Gen. 2', N.gen2_text || '', N.gen2_text ? 'Produktion modelliert; Markteffekt nur als Annahme (Neuerungseffekt)' : ''],
    ['Anlagen', N.anlagen_text || '', `A ${fz(N.anlagen_preis.A)} / B ${fz(N.anlagen_preis.B)} / C ${fz(N.anlagen_preis.C, 1)} MEUR`],
    ['Konjunktur', N.konj_text || '', '']].filter(r => r[1] || r[2]);
  return `<table><tr><th>Thema</th><th style="text-align:left">Wirtschaftsnachricht P${PLAN}</th><th style="text-align:left">so im Modell</th></tr>${z.map(([a, b, c]) => `<tr><td>${a}</td><td style="text-align:left">${b}</td><td style="text-align:left">${c}</td></tr>`).join('')}</table>`;
}

// =============================================================================================
// Rechenweg-Panel
// =============================================================================================
let pfad = [];
const SN = ['Spielregel / Ist-Wert', 'aus Berichten abgeleitet', 'Schätzung'];
const SE = { ein: 'Eingabe im Formular', ist: 'Ist-Wert aus dem Bericht', regel: 'Spielregel / Wirtschaftsnachricht', kalib: 'aus Berichten abgeleitet', schaetz: 'Schätzung' };
function zeigeRw(k, neu = true) {
  const e = res.E[k]; if (!e) return;
  if (neu) pfad = [k]; else if (pfad[pfad.length - 1] !== k) { const i = pfad.indexOf(k); pfad = i >= 0 ? pfad.slice(0, i + 1) : [...pfad, k]; }
  $('rwtitel').textContent = e.t;
  const p = sz.pess.E[k], o = sz.opt.E[k];
  let h = pfad.length > 1 ? `<div class="pfad">${pfad.map((x, i) => i < pfad.length - 1 ? `<a data-rwp="${x}">${res.E[x].t}</a>` : res.E[x].t).join(' › ')}</div>` : '';
  h += `<div class="rw-wert">${fv(e)}</div>`;
  if (p && o && Math.abs(p.v - o.v) > 1e-9) h += `<div class="klein">pessimistisch ${fv(e, p.v)} · optimistisch ${fv(e, o.v)}</div>`;
  h += `<div style="margin-top:8px"><span class="badge">${e.s === 'ein' ? '<i class="dot dein"></i>' : dot(M.STUFE[e.s])}Dieser Schritt: ${SE[e.s]}</span><span class="badge">${dot(e.sg)}Gesamt: ${SN[e.sg]}</span></div>`;
  if (e.f) h += `<div class="rw-abschnitt"><h4>Rechnung</h4><div class="formel">${e.f}</div></div>`;
  if (e.q) h += `<div class="rw-abschnitt"><h4>Quelle / Regel</h4><div>${e.q}</div></div>`;
  if (e.n) h += `<div class="rw-abschnitt"><h4>Hinweis</h4><div>${e.n}</div></div>`;
  if (e.d.length) h += `<div class="rw-abschnitt"><h4>Setzt sich zusammen aus</h4><table>${e.d.filter(d => res.E[d]).map(d => { const x = res.E[d];
    return `<tr class="klick" data-rwz="${d}"><td>${dotE(x)}${x.t}</td><td>${fv(x)}</td></tr>`; }).join('')}</table></div>`;
  const genutzt = Object.values(res.E).filter(x => x.d.includes(k));
  if (genutzt.length) h += `<div class="rw-abschnitt"><h4>Fließt ein in</h4><div class="klein">${genutzt.slice(0, 12).map(x => `<a data-rwz="${x.k}" style="color:var(--blau);cursor:pointer">${x.t}</a>`).join(' · ')}</div></div>`;
  $('rwbody').innerHTML = h;
  $('rw').classList.add('offen'); $('rwhg').classList.add('offen');
}
const zu = () => { $('rw').classList.remove('offen'); $('rwhg').classList.remove('offen'); };
$('rwzu').onclick = zu; $('rwhg').onclick = zu;
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') zu(); });
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-rw],[data-rwz],[data-rwp]'); if (!t) return;
  if (t.dataset.rw) zeigeRw(t.dataset.rw, true);
  else if (t.dataset.rwz) { pfad.push(t.dataset.rwz); zeigeRw(t.dataset.rwz, false); }
  else zeigeRw(t.dataset.rwp, false);
});

formular();
// ---- Werte teilen: Export in die Zwischenablage / Import aus eingefügtem Text
{
  const bar = document.createElement('div'); bar.className = 'umschalter'; bar.style.marginLeft = '8px';
  bar.innerHTML = '<a href="#" id="expKnopf">Werte kopieren</a><a href="#" id="impKnopf">Werte einfügen</a>';
  document.querySelector('header').insertBefore(bar, document.querySelector('header .legende'));
  const kopiere = async text => { try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* */ } t.remove(); return ok; } };
  $('expKnopf').onclick = async ev => { ev.preventDefault();
    const b = res, erg = {}; ['absatz', 'absatz2', 'ga_lief', 'umsatz', 'be', 'pue', 'kasse', 'ueberz', 'ausl_anl', 'ausl_pers'].forEach(k => { try { erg[k] = +(+b.v(k)).toFixed(3); } catch (e) { /* */ } });
    const text = 'TOPSIM-SPIELWIESE ' + JSON.stringify({ periode: PLAN, stand: new Date().toISOString().slice(0, 16), F, A, basis: erg });
    if (await kopiere(text)) alert('Kopiert. Jetzt im Chat einfügen (Strg+V).'); else prompt('Automatisches Kopieren ging nicht. Text markieren, kopieren (Strg+C):', text); };
  $('impKnopf').onclick = ev => { ev.preventDefault();
    const t = prompt('Text einfügen, der mit „Werte kopieren“ erzeugt wurde:'); if (!t) return;
    try { const d = JSON.parse(t.slice(t.indexOf('{')));
      if (d.periode !== PLAN) { alert(`Die Werte sind für Periode ${d.periode}, ihr seid in Periode ${PLAN}.`); return; }
      F = { ...F, ...d.F }; A = { ...A, ...d.A }; speichern(); formular(); rechnen(); } catch (e) { alert('Der Text konnte nicht gelesen werden.'); } };
}

rechnen();
