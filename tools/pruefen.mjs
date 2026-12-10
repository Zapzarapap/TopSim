// Prüft das Modell: Backtest einer abgelaufenen Periode (Stand der Vorperiode + echte Entscheidungen, Absatz = Ist)
// und die Planperiode. Aufruf: node tools/pruefen.mjs [Backtest-Periode, Standard: neueste mit Ist] [Planperiode]
import fs from 'fs';
import * as M from '../modell.js';
const lade0 = f => JSON.parse(fs.readFileSync(new URL('../daten/' + f, import.meta.url)));
// Stand einer Periode samt früheren Marktberichten (für die gepoolte Regression), wie in der App
const lade = f => { const m = /^stand_p(\d+)\.json$/.exec(f); const s = lade0(f); if (m) s.markt_hist = Array.from({ length: +m[1] }, (_, i) => lade0(`stand_p${i}.json`).markt); return s; };
const per = lade0('perioden.json');
const nrn = Object.keys(per).filter(k => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
const BT = +process.argv[2] || Math.max(...nrn.filter(k => per[k].ist));
const PL = +process.argv[3] || nrn[nrn.length - 1];
export function backtest(sB, p) {
  const A = { ...M.standardAnnahmen(sB, p.nachrichten), absatz_fix: p.ist.absatz, absatz2_fix: p.ist.absatz2 ?? '' };
  return { r: M.rechne(sB, p.nachrichten, p.entscheidung, A), A };
}
const { r } = backtest(lade(`stand_p${BT - 1}.json`), per[BT]);
const ist = per[BT].ist;
const zeilen = [['absatz','absatz'],['absatz2','absatz2'],['umsatz_m2','umsatz_m2'],['k_restverl','k_restverl'],['fert','fertigung'],['kap_anl','kap_anl'],['fe_end','pers_end_fe'],['fe_fluk','fluk_fe'],['fe_fehl','fehl'],['fe_einsetzbar','einsetzbar'],['produktivitaet','produktivitaet'],['ausl_anl','ausl_anl'],['ausl_pers','ausl_pers'],['p_ek_end','pers_ek'],['p_vw_end','pers_vw'],['umw_ind','umw_ind'],
 ['umsatz','umsatz'],['k_es','k_es'],['k_bs','k_bs'],['k_lohn','k_lohn'],['k_eek','k_eek'],['k_pnk','k_pnk'],['k_pens','k_pens'],['k_afa_anl','k_afa_anl'],['k_verkverl','k_verkverl'],['k_afa_umw','k_afa_umw'],['k_fix','k_fix'],['k_ih','k_ih'],['k_umw','k_umw'],['k_nach','k_nach'],['k_lager','k_lager'],['k_werb','k_werb'],['k_fue','k_fue'],['k_transp','k_transp'],
 ['hk_stk','hk_stk'],['bestv','bestv'],['be','be'],['zinsen','zinsen'],['steuern','steuern'],['pue','pue'],['kasse','kasse'],['bi_ford','ford'],['es_end_wert','es_wert'],['bi_masch','maschinen'],['bi_ek','ek'],['bi_aktiva','bilanzsumme'],['ez_sum','ez_sum'],['az_sum','az_sum'],['az_pers','az_pers'],['az_mat','az_mat'],['ocf','ocf'],['ekr','ekr'],['pq','pq']];
console.log(`Backtest P${BT} (Stand Ende P${BT - 1} + echte Entscheidungen P${BT}, Absatz = Ist):`);
zeilen.forEach(([k,i]) => { const m = r.v(k), x = ist[i] ?? 0; console.log(`${r.E[k].t.padEnd(44)} ${M.fz(m,2).padStart(12)} ${M.fz(x,2).padStart(12)} ${M.fz(m-x,2).padStart(9)}`); });
console.log('Bilanzprobe', r.v('bi_diff').toFixed(6));
const sP = lade(`stand_p${PL - 1}.json`);
const AP = M.standardAnnahmen(sP, per[PL].nachrichten);
const sz = M.szenarien(sP, per[PL].nachrichten, per[PL].entscheidung, AP);
console.log(`\nPlan P${PL}: Annahmen`, AP, '\nMarkt', sz.basis.ms);
for (const [n, x] of Object.entries(sz)) console.log(n, 'Nachfrage', x.v('nachfrage'), 'Absatz', x.v('absatz'), 'Fertigung', x.v('fert'), 'PÜ', x.v('pue').toFixed(2), 'Kasse', x.v('kasse').toFixed(2), 'Überz', x.v('ueberz').toFixed(2), 'AuslA', x.v('ausl_anl').toFixed(2), 'AuslP', x.v('ausl_pers').toFixed(2), 'diff', x.v('bi_diff').toExponential(1));
