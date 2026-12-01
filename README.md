# TOPSIM Spielwiese

Planungstool für TOPSIM „Mastering Business Operations“ (Unternehmen 1, Copy Classic, Markt 1). Oben im Kopf lässt sich die Periode umschalten: gelaufene Perioden als Rückblick (Formular = echte Entscheidungen, Vergleich mit dem Ist), die neueste als Planung. Direktlink: `#p1`, `#p2`, `#p3`.

Läuft über GitHub Pages ohne Build-Schritt. Lokal nur über einen Webserver (`python3 -m http.server`), nicht per Doppelklick.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html`, `app.js` | Oberfläche: Formular wie in TOPSIM, Kennzahlen, Hinweise, Reiter, Rechenweg-Panel |
| `modell.js` | Rechenmodell. Jede Größe wird mit Rechenweg, Quelle und Verlässlichkeit abgelegt |
| `daten/stand_p{n}.json` | Stand Ende Periode n (Ausgangslage für n+1), jeder Wert mit Fundstelle im Bericht. Aktuell p0, p1, p2 |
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
