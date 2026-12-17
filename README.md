# TOPSIM Spielwiese

Planungstool für TOPSIM „Mastering Business Operations“ (Unternehmen 1, Copy Classic, Markt 1). Oben im Kopf lässt sich die Periode umschalten: gelaufene Perioden als Rückblick (Formular = echte Entscheidungen, Vergleich mit dem Ist), die neueste als Planung. Direktlink: `#p1`, `#p2`, `#p3`.

Läuft über GitHub Pages ohne Build-Schritt. Lokal nur über einen Webserver (`python3 -m http.server`), nicht per Doppelklick.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html`, `app.js` | Oberfläche: Formular wie in TOPSIM, Kennzahlen, Hinweise, Reiter, Rechenweg-Panel |
| `modell.js` | Rechenmodell. Jede Größe wird mit Rechenweg, Quelle und Verlässlichkeit abgelegt |
| `daten/stand_p{n}.json` | Stand Ende Periode n (Ausgangslage für n+1), jeder Wert mit Fundstelle im Bericht. Aktuell p0 bis p5 |
| `daten/perioden.json` | je Periode: Wirtschaftsnachrichten, Entscheidungen, Ist-Werte |
| `tools/pruefen.mjs` | Backtest der letzten gelaufenen Periode und Plan der neuesten auf der Konsole (`node tools/pruefen.mjs [Backtest-Periode] [Planperiode]`) |

## Verlässlichkeit

- grün: Spielregel aus dem Handbuch, Wirtschaftsnachricht oder Ist-Wert
- gelb: aus den Berichten abgeleitet (Fluktuation, Fehlzeiten, Produktivität, Nacharbeit, Wertanalyse, Umweltpunkte)
- rot: Schätzung, vor allem Nachfrage und Verhalten der Konkurrenz
- Eine Größe ist so unsicher wie ihre unsicherste Zutat.

## Neue Periode einpflegen (n = Periode des neuen Sammelberichts)

1. `daten/stand_p{n}.json` aus dem Sammelbericht anlegen (Aufbau wie `stand_p1.json`).
2. In `daten/perioden.json` bei Periode n die Ist-Werte und bei n+1 Wirtschaftsnachrichten und die Vorbelegung des Formulars ergänzen.
3. Die neueste Periode in `perioden.json` wird automatisch zur Planperiode; der Backtest-Reiter prüft automatisch die letzte gelaufene Periode (Stand der Vorperiode + echte Entscheidungen). Grund-Texte für Abweichungen stehen in `BT_GRUND` in `app.js`.
4. `node tools/pruefen.mjs`: Bilanzprobe muss 0 sein, Backtest-Abweichungen klären.


## Stand P3 (Besonderheiten der Wirtschaftsnachrichten)

- 35-Stunden-Woche: Grundproduktivität 45 statt 50 Stück je Fertigungsmitarbeiter (`N.grundprod`), Sozialplan in der Fertigung ab der ersten Entlassung (`N.sp_ab_erster`).
- Verlust aus Anlagenverkauf steht in der GuV unter Sonstigem Aufwand (nicht zahlungswirksam), im Cashflow-Statement als Abgang zum Buchwert.
- Annahmen ohne Beleg in den P3-Nachrichten (Marktwachstum, Einsatzstoffpreise, Zinsen, Anlagenpreis Typ C 30 MEUR, Lieferung der Ausschreibung in P4) sind in `perioden.json` als Text vermerkt und im Reiter Wirtschaftsnachrichten sichtbar.
- Neuentwicklung Gen. 2: Formularfelder (F&E-Personal, Ökologie, Wertanalyse Gen. 2), deren Kosten und ein Reiter mit Anforderung, Dauer (lineare Schätzung aus 170–180 Mannjahren) und Kostenvergleich Gen. 1/Gen. 2. Der Markteffekt der Einführung ist nicht im Modell.


## Bereinigung 03.12.2026 (Genauigkeit)
- **Nachfrage-Regression gepoolt:** P1 und P2 gemeinsam, je Periode eigener Achsenabschnitt (Marktwachstum), gemeinsame Steigungen mit Standardfehlern. Einzelperioden schwanken stark (Preiselastizität P1 −3,8, P2 −1,3 wegen fast gleicher Preise), gepoolt −3,6 ± 0,7. Frühere Marktberichte werden über `stand.markt_hist` geladen (App und Tests).
- **Prognoseband:** Pessimist/Optimist enthalten jetzt zusätzlich ±5 % (`prognose_fehler`, aus dem Rückwärtstest P1-Modell → P2: 5,2 % Ø-Abweichung, bei uns −9 %).
- **Marktwachstum P3** auf 3 / 6 / 8 % gesenkt (P2: Nachrichten +6–10 %, tatsächlich +5,8 %).
- **Wertanalyse-Index** hängt jetzt am Formularfeld: Index = Index Ende Vorperiode + 0,02 × MEUR (nur bei 1,0 MEUR beobachtet, sonst linear hochgerechnet und als Schätzung markiert). Die Nacharbeitswirkung höherer Wertanalyse ist weiterhin nicht modelliert.
- **Absicherung:** `interp` hängt nicht mehr bei NaN; Preis wird im Nachfragemodell auf 0,75–1,3 × Marktpreis begrenzt; Warnungen bei Preis außerhalb ±5 %, Preis 0 und kurzfristigem Kredit über Eigenkapital.
- **Tests:** `node tools/test.mjs` prüft Bilanz und Datenkonsistenz, Backtests mit Toleranzen, Richtung der Nachfragewirkung, Stressfälle (Exit-Code 1 bei Fehler).
- **Bekannte Lücken:** Einarbeitung bei sehr hohem Neuanteil (über ca. 17 %) ist extrapoliert; Ökologie/Technologie/Gen. 2 wirken nicht auf die Nachfrage; der Zins über Eigenkapital-Höhe ist unbekannt.


## P3 eingepflegt (07.12.2026)
- `stand_p3.json` aus dem Sammelbericht P3; `perioden.json`: echte Entscheidungen und Ist-Werte P3, Nachrichten und Vorbelegung P4 (`#p4`).
- **Kalibrierung mit P3:** Einarbeitungsindex jetzt als Tabelle über 4 Punkte (39,8 % neue MA → 0,933, Kurve flacht ab). Nacharbeit je Stück = Basis + 51,6 € × Anteil neuer MA (statt Trendfortschreibung). Planungsqualität: Abzug für EKR und Cashflow wächst überproportional. Marktforschungsbericht kostet 0,25 MEUR.
- **Backtest P3** (Stand P2 + echte Entscheidungen): Periodenüberschuss −2,72 statt −2,47 MEUR, Kasse exakt. Teile sind an P3 kalibriert, also nicht unabhängig.
- **Regression:** 3 Perioden gepoolt, Preiselastizität −3,0 ± 0,5. Unabhängiger Test P1+P2 → P3: Reststreuung 3,2 % je Firma, bei uns 4–5 % zu hoch (in P2 waren es 9 % zu niedrig, daher das ±5-%-Band).
- **Gen. 2:** Der Fortschritt wird aus P3 kalibriert (150 F&E-MA → Technologie +15,65, 9 MEUR → Ökologie +21,45, 4 MEUR → Wertanalyse +0,13).
- (erledigt am 09.12., siehe unten) Markt 2 und Relaunch waren zunächst nicht im Modell.


## P4-Formular eingebaut (09.12.2026)
- **Neue Felder** (nach Screenshot des TOPSIM-Formulars P4): Aktiv auf Markt 2, Preis Markt 2 (FCU), Werbung Markt 2, Vertrieb Markt 2, Relaunch, Neueinführung, Planwert Absatz Markt 2. Ausschreibung (EUR/Stück) und Großabnehmer waren schon da.
- **Markt 2** (`nachfrage2` in `modell.js`, Reiter „Markt 2“): Gesamtmarkt = 10 % des potentiellen Absatzes Markt 1 × (1 + Wachstum); unser Anteil = Faktor 0,5 × 1/6 × Preis-/Werbe-/Vertriebswirkung wie Markt 1. Erlös = Stück × FCU × 1,50 (Handbuch S. 33: FCU = EUR / Kurs), Transport 75 € je Gerät, Zahlung wie Markt 1 (80 % sofort). Markt 1 hat Lieferpriorität. Alles Annahme (Reiter Annahmen: `m2_faktor`, `m2_konk_preis`, `m2_skala`), Szenarien ±40 %.
- **Vertrieb Markt 2** zählt zum Vertriebspersonal (Handbuch S. 26: Umbesetzung Markt 1 → 2 ist keine Einstellung), Werbung Markt 2 zu den Werbekosten.
- **Relaunch Gen. 1:** 2 MEUR einmalig, Nachfrage-Wirkung geraten (+3 %, `relaunch_wirkung`); die Hinweise zeigen Netto-Effekt und Break-even.
- **Neueinführung Gen. 2:** nur Prüfung der Indizes (Schätzung) und Warnung, Wirkung nicht im Modell.
- **Vorsichtsabschlag** (`vorsicht`) steht seit 09.12. auf 0 (Team: Gen. 2 soll die Nachfrage erhöhen, das Modell kann diesen Effekt nicht schätzen). Der Hinweis erscheint nur, wenn er ungleich 0 ist.
- **Hinweisfeld:** listet alles, was nicht bestimmbar ist (Markt-2-Anteil, Konkurrenzpreis in FCU, Werbe-/Vertriebswirkung, Zahlungsziel, Relaunch-Wirkung, Gen.-2-Folgen); Warnung bei Instandhaltung, die die Kapazität senkt (TOPSIM-Vorbelegung hat Typ C = 0).
- **Startwerte P4** sind Platzhalter (nicht die TOPSIM-Vorbelegung, siehe `entscheidung.quelle`). `tools/test.mjs`: 102 Prüfungen.

## Gen. 2 im Modell (Neueinführung angehakt)

- Einkaufspreise Gen. 2 je Staffel (600/500/400/350 €), Betriebsstoffe 40 €/Stück, 1 Einheit Einsatzstoffe je Gerät.
- Fertigung: 50 Stück je Mitarbeiter als Basis der Produktivität (statt 50 × Gen.-1-Faktoren ersetzt nur die Grundleistung, die übrigen Faktoren bleiben).
- Kapazität der Anlagen: 0,9 Kapazitätseinheiten je Gerät.
- Gen.-1-Fertiglager geht in der Einführungsperiode als Restposten an Auslandskunden (80 % der Herstellkosten), der Rest wird verschrottet.
- Neuerungseffekt auf die Nachfrage Markt 1: +10 % (Annahme, Hebel im Reiter Annahmen). Die Nachricht sagt nur „deutlich höher“.
- Nicht gesetzt: Wirkung auf spätere Perioden.


## Stand P4 → Planung P5 (10.12.2026)

- Restposten Gen. 1 bei Einführung von Gen. 2: Erlös 80 % der Lagerbestandswerts als Sonstige Einzahlung (nicht Umsatz), Verlust 20 % als Abschreibung Fertigerzeugnisse im Sonstigen Aufwand (nicht zahlungswirksam). Bestandsveränderung = ganzer Endbestand.
- Steuern P4 = 45 % vom Ergebnis ohne Verlustvortrag (P3-Verlust ist im Gewinnvortrag aufgegangen, `verlustvortrag` = 0).
- Gen. 2 live (`stand.produkt.gen2`): Einkaufspreise 600/500/400/350, Betriebsstoffe 40 €, 0,9 Kapazitätseinheiten je Gerät, 50 Stück je MA, Wertanalyse +0,005 je MEUR. Neuerungseffekt nicht messbar, Standard 0.
- Markt 2 an P4 kalibriert (potentieller Absatz je Firma, Wachstum aus den Nachrichten). Konkurrenzverhalten bleibt Annahme.
- Lernkurve (Produktivitätsindex II) und Einarbeitung als Tabelle mit 4 bzw. 5 Punkten.
- COPY Pro: nur Daten in `perioden.json` (P5 `nachrichten.pro`), noch nicht im Formular oder Modell.
- Backtest P4: PÜ 16,40 (Modell) vs. 16,16 (Ist); Rest ist Nacharbeit (Gen.-2-Indizes) und Motivationsindex.


## Stand P5 → Planung P6 (17.12.2026)

- Sozialplan ab der ersten Entlassung in **allen** Abteilungen (nicht nur Fertigung); Satz nach Quote 15.000 / 20.000 / 25.000 €. In der Liquiditätsrechnung steht er unter Sonstigen Auszahlungen.
- Regeländerungen je Periode über `nachrichten.regeln` in `perioden.json` (überschreiben die Handbuchwerte in `R`): P6 Steuer 55 %, Zahlungseingang 75 %, Pension 6 %, Überstundensperre, Umweltindex 110, neue Anlagendaten (Typ A 25 MEUR / 15.000 / 0,8 / 108 …).
- Motivationsindex der Folgeperiode und Fluktuation Fertigung folgen aus der Mitarbeitermotivation Ende der Vorperiode (4 Berichte, monoton): 51,09 → 1,002 / 5,93 %; 68,07 → 1,033 / 4,69 %.
- Lernkurve um den Punkt 240.400 → 1,057 ergänzt; Wertanalyse Gen. 2 sättigt bei etwa 1,054 (weitere Ausgaben lohnen kaum).
- Nachfrage: Technologieindex (ln) als vierte Einflussgröße der gepoolten Regression (30 Beobachtungen P1 bis P5, Elastizität ca. 0,65 ± 0,25). Annahmen `konk_tech` und `konk_tech_plus` (Konkurrenz zieht weiter davon). Zuwachs Technologie je MEUR F&E aus P3 bis P5 (`KAL.tech`).
- Backtest P5: Periodenüberschuss Modell 8,87 vs. Ist 8,93. Der Ist-Überschuss enthält 21,18 MEUR Bestandsveränderung: ohne Lageraufbau läge das Betriebsergebnis bei etwa −3.
- Bilanz P5: Pensionsrückstellungen mit 26,32 statt 26,33 angesetzt (Rundungsausgleich, gerundete Berichtswerte lagen 0,01 über der Bilanzsumme).
