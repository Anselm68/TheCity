# Geld: Unterhalt, Lehnsherr, Feste & Stiftungen, Verbrauchsgüter

Stand: 25.12.2026. Modul `server/geld.ts` (Klasse `Geld`, `sim.geld`), Stellschrauben in `GELD` und `KONSUM` am Anfang der Datei.
Client: `client/geld.ts` (Reiter „Kasse“ in der Übersicht, Waren im Personen- und Hausfenster, Gott-Knöpfe „Kasse & Lehnsherr“), `client/three/geld3d.ts` (Verfall, Stiftungen, Festschmuck, Zelte der Knechte).
Noch **nicht live**: getestet offline und auf einem eigenen Testserver (Port 8498, Kopie der Welt).

Auftrag des Besitzers: Sind alle Großprojekte gebaut, wächst die Gemeinschaftskasse ohne Ende (60 000–110 000 Taler nach 12 Jahren), und auch die Geldbeutel der Leute werden immer voller. Es fehlen Ausgaben, die jedes Jahr wiederkehren.

Alle Haken in gemeinsamen Dateien tragen den Kommentar `[Geld]`.

## Woher das Geld kommt (Messung im alten Code)

Ein Jahr der Basis (Seed 1, Kasse mit Zuordnung jeder Buchung zur Quellzeile):

| Posten | Taler im 1. Jahr |
|---|---|
| Verkauf von Überschuss (Holz, Bretter, Stein … über der Lagergrenze, `economy.daily`, 0,2 Taler je Stück) | +8 983 |
| Spenden und Hauskäufe (`life.ts`) | +5 233 |
| Steinbruch (`land.ts`) | +765 |
| Erbe ohne Erben (`drama.ts`) | +600 |
| Marktzoll | +46 |
| Kornkäufe | −2 736 |
| Großprojekte und Löhne | −3 084 |
| Steuereintreiber (Zufallsereignis) | −1 435 |

Die Wochenabgabe stand die ganze Zeit auf 0 %. Die Kasse wächst also vor allem durch den Verkauf von Überschuss und durch Spenden – beides wächst mit dem Dorf.

## 1. Unterhalt

Jeder fertige Bau des Rats kostet Unterhalt aus der Kasse:
- alle Großprojekte aus `entwicklung.ts` außer dem Ackerland,
- die alten Ratsbauten aus `drama.ts` (Brunnen, Kornspeicher, Brücke, Palisade),
- die Stiftungen (außer der Armenstiftung).

**Bauwert** = Taler + Material (Grundpreise) + Arbeitsminuten × 0,025. **Jahresunterhalt** = Bauwert × Satz × (0,7 + 0,3 × Einwohner/200, höchstens ×1,3) × `unterhaltMult`.
Gezahlt wird jeden Monat (Tag 12 jedes 30-Tage-Abschnitts) ein Zwölftel; 30 % davon gehen als Lohn an Handwerker im Dorf.

| Bau | Satz | Bau | Satz |
|---|---|---|---|
| Laternen (Talg, Öl) | 12 % | Spital (Pflege) | 8 % |
| Badehaus (Feuerholz) | 7 % | Palisade | 6 % |
| Schulhaus, Wassermühle | 5 % | Wasserleitung, Bücherei, Rathaus, Brücke | 4 % |
| Kornhaus, Gerberei, Steinwege, Marktplatz, Stadtmauer, Brunnen, Kornspeicher | 3 % | Steinbrücke | 2 % |
| Stiftungen | 1,5 % | | |

**Zustand** (0–100 %):
- bezahlt: +1 % im Monat (bis 100 %),
- nicht bezahlt (Kasse leer): −7 % im Monat, Chronik „Die Kasse ist leer …“,
- Schäden: je Bau und Monat 1,2 % Chance, bei Sturm 2 % je Tag; ein Schaden kostet 15–35 %.

**Wirkung:** ab 70 % voll, darunter linear weniger, bei 10 % keine mehr (`geld.eff(id)`). Die Hebel der Großprojekte (`entw.recalc`) werden damit potenziert; die alten Ratsbauten (Brücke, Brunnen, Palisade) wirken unter 50 % nicht mehr. Verfallene Laternen leuchten nachts schwächer (`fx.lit`).

**Chronik:** unter 50 % „zeigt deutliche Spuren des Verfalls“ (mit Text je Bau, z. B. „Viele Laternen bleiben nachts dunkel“), unter 20 % „verfällt“ (alle erfahren es, Ärger).

**Reparatur:** unter 70 % Zustand. Kosten = Bauwert × 0,4 × (1 − Zustand).
- Bis 60 Taler bestellt der Rat die Handwerker ohne Abstimmung (wenn die Kasse das Dreifache hat).
- Darüber stimmt der Rat ab (Ext-Antrag `geld_reparatur`, unter 35 % mit Vorrang 4). Dafür sind Handwerker, Gemeinsinnige und alle bei voller Kasse.
- 40 % der Reparaturkosten bleiben bei Handwerkern im Dorf.
- Abgelehnt: frühestens nach 60 Tagen wieder.

**3D:** abgenutzte Gebäude des Rats bekommen Schutthaufen, umgefallene Bretter und Moosflecken; eine verfallende Mauer Schutt entlang des Rings; verfallende Steinwege Grasbüschel und Löcher.

## 2. Lehnsherr und Zins

Ein Lehnsherr von außen (zufällig: Graf, Freiherr oder Landgraf von Falkenau, Rabenstein, Wolfsegg, Hohenwart, Eichberg, Lindenfels, Schwarzach oder Greifenhain) verlangt jedes Jahr am Tag 283 (nach der Ernte) den **Martinszins**:

Zins = (120 + 5 × Einwohner + 8 % der Kasse + 2 % des Vermögens der Leute) × 1,5 als Stadt × (1 − 0,12 × Gunst) × 6/7 mit Privileg „Zinsnachlass“ × 1,25 im Jahr nach einer Pfändung; in 12 % der Jahre kommt eine **Bede** für den Krieg des Lehnsherrn dazu (+40 %).

Ablauf:
1. Der **Vogt** kommt als sichtbarer Gast (wohnt im Gasthaus, rotes Wams, geht zum Rathaus oder Markt) und verliest die Forderung: Chronik, Frist 12 Tage.
2. Der Rat stimmt ab (Ext-Antrag `geld_zins`, Vorrang 5): **zahlen?** Dafür: Obrigkeitssinn, Angst, volle Kasse, Knechte im Dorf; dagegen: Sturheit, leere Kasse, ein früherer Beschluss „Abgabe verweigern“ (`drama.rules.refuseTax`). **Erinnerung:** Jeder Strafzins und jede Pfändung der letzten 3 Jahre (höchstens 2 zählen) macht die Ratsleute bereiter zu zahlen bzw. zu feilschen (+0,25 je Fall) – ohne das schaukelte sich der Streit mit dem Lehnsherrn in den Tests jedes Jahr weiter auf.
3. Nein → zweite Abstimmung (`geld_zins2`): **feilschen statt verweigern?**
   - Feilschen: Der Bürgermeister (sonst der Stadtschreiber oder ein angesehener Erwachsener) verhandelt. Erfolg 35 % + Geselligkeit × 0,3 + Gunst × 0,2 (+10 % mit Stadtschreiber): 55 % davon **Nachlass** (12–30 %), sonst **Aufschub** (60 Tage, +8 %). Misserfolg: Es wird voll gezahlt.
   - Verweigern: Gunst −0,3, ein Privileg geht verloren, nach 18–28 Tagen kommt der Vogt wieder.
4. Reicht die Kasse nicht, wird gezahlt, was da ist (50 Taler bleiben), der Rest wird für 60 Tage aufgeschoben (+8 %).
5. **Strafe** (nach Verweigerung oder abgelaufenem Aufschub): Strafzins ×1,5 (nach Aufschub ×1,25) und **Einquartierung**: 1 Knecht je 40 Einwohner (mindestens 3) für 25–40 Tage. Sie essen 1,6 Rationen am Tag, die Gastgeber-Haushalte haben −0,04 Stimmung, es gibt Streit, Diebstahl, Ärger (Chronik). Der Rat stimmt erneut ab.
6. Wird auch der Strafzins verweigert (oder ziehen die Knechte nach ihrer Zeit ab, ohne Geld): **Pfändung** – zuerst die Kasse, dann bis zu 25 % der Geldbeutel (die Reichsten zuerst), dann Korn (0,3 Taler je Scheffel). Gunst −0,2, im nächsten Jahr +25 % Zins.

**Gunst und Privilegien:** pünktlich +0,1, nach Feilschen +0,03, verspätet −0,05. Vor jeder neuen Forderung rückt die Gunst um 30 % zurück Richtung 0,1 (`gunstErholung`) – Groll verblasst, Wohlwollen auch. Nach mindestens 2 pünktlichen Jahren in Folge, mit Gunst ≥ 0,35 und frühestens 500 Tage nach dem letzten Privileg (Chance 50 %) gewährt der Lehnsherr ein Privileg:

| Privileg | Wirkung |
|---|---|
| Marktprivileg | Karawanen ×1,15, Preise ×1,05 |
| Holzrecht im Grafenwald | Holzschlag ×1,1 |
| Jagdrecht | Jagd ×1,2 |
| Zinsnachlass | Zins × 6/7 |
| Freizügigkeit | Zuzug ×1,1 |

Das alte Zufallsereignis „Steuereintreiber“ aus `drama.ts` kommt nicht mehr vom Schicksal; der Gott-Knopf „Steuereintreiber“ ruft jetzt den Vogt.

## 3. Feste und Stiftungen

**Rücklage** = 1 200 + 12 × Einwohner + die Hälfte der Kosten aller gerade möglichen Großprojekte (höchstens 3 000). Erst darüber gibt die Kasse Geld für Feste aus, damit Bauten Vorrang haben.

**Feste** (Ext-Antrag `geld_fest`, Vorrang 3):
- Vorgeschlagen, wenn die Kasse über 1,3 × Rücklage liegt, frühestens 35 Tage nach dem letzten Vorschlag, höchstens 4 im Jahr. Chance je Tag 4 % × (Kasse/Rücklage − 1): je reicher, desto öfter.
- **Pracht** = 0,8 + (Kasse/Rücklage − 1,3) × 0,6, zwischen 1 und 4. Kosten = (Grund + je Kopf × Einwohner) × Pracht.
- Nach dem Fest muss mindestens 0,8 × Rücklage bleiben.

| Fest | Grund + je Kopf | Jahreszeit | Besonderes |
|---|---|---|---|
| Jahrmarkt | 350 + 2,5 | Frühling–Herbst | lockt eine Händlerkarawane an |
| Kirmes | 250 + 1,5 | Sommer, Herbst | Gläubige sind eher dafür |
| Großes Erntefest | 300 + 2 | Herbst | Festmahl (1,6 Rationen je Kopf), Bauern dafür |
| Schützenfest | 250 + 1,5 | Frühling, Sommer | ein Schützenkönig (Ruf) |
| Lichtermarkt | 200 + 1,5 | Winter | jede Familie bekommt Kerzen |

Wirkung: Freude (Freude-Speicher aus `life.ts`, mit Pracht stärker), 20 Tage +0,015 × Pracht^0,3 Stimmung, Spannung im Dorf sinkt, `festivalUntil` (Tanz, Gespräche über das Fest), Essen aus dem Lager.
Geld: 40 % bleiben im Dorf (Wirt 45 %, Bäcker 30 %, gesellige Spielleute 25 %), der Rest geht an fahrende Leute. Dazu geben die Leute selbst aus (bis 4 % ihres Geldes).
3D: Wimpelketten und ein Bänderbaum auf dem Platz, solange das Fest läuft.

**Stiftungen** (Ext-Antrag `geld_stiftung`, je einmal): ab 2,2 × Rücklage, frühestens 150 Tage nach dem letzten Vorschlag. Kosten × (1 + Einwohner/300).

| Stiftung | Taler (Grund) | braucht | Wirkung | 3D |
|---|---|---|---|---|
| buntes Kirchenfenster | 1 200 | Kirche | Stimmung +0,006, Gewissensunruhe −0,08 | Rosenfenster, leuchtet nachts |
| neue Kirchenglocke | 1 000 | Kirche | +0,004, −0,05 | Glockenstuhl neben der Kirche |
| Denkmal auf dem Platz | 1 500 | – | +0,006, ehrt den angesehensten Toten | Bronzefigur auf Sockel |
| Brunnen mit Figur | 800 | – | +0,005 | Brunnenbecken mit Figur |
| Uhr am Rathaus | 1 400 | Rathaus | +0,003, Fleiß ×1,02 | Uhr an der Rathausfront |
| Armenstiftung | 1 500 | – | Fonds: jede Woche bis 5 Taler an die 12 Ärmsten | – |

Der Antragsteller (Pfarrer bei kirchlichen Stiftungen, sonst Bürgermeister oder ein Reicher) gewinnt Ruf.

## 4. Verbrauchsgüter

Händlerkarawanen verkaufen jetzt Waren, die Haushalte immer wieder kaufen (ersetzt den pauschalen „Luxuskauf“ der Reichen in `entw.marketDay`).

| Ware | Grundpreis | Verbrauch je Tag | Stimmung | Gesundheit | Gewohnheit |
|---|---|---|---|---|---|
| Salz | 0,5 | 0,025 je Kopf | +0,008 | Sterberisiko ×0,985 | schwach |
| Gewürze | 4 | 0,006 je Kopf | +0,02 | – | mittel |
| Zucker & Honig | 1,4 | 0,012 je Kopf | +0,016 | – | mittel |
| Rauchkraut | 1,2 | 0,025 je Raucher | +0,018 | ×1,03 | stark |
| Wein | 0,9 | 0,035 je Erwachsenem | +0,022 | ×1,01 | mittel |
| Kräutertee | 0,7 | 0,015 je Kopf | +0,006 | ×0,975 | schwach |
| Kerzen & Lampenöl | 0,45 | 0,12 je Haushalt (Winter ×1,8, Sommer ×0,5) | +0,016 (Winter ×1,8) | – | schwach |
| feine Seife | 1 | 0,008 je Kopf | +0,006 | ×0,975 | schwach |
| Tuch & Bänder | 9 | hält ~250 Tage | +0,015 | – | Ruf +0,03 |
| Schmuck | 70 | hält ~4 Jahre | +0,025 | – | Ruf +0,08, Neid |

**Wer was mag** (`like`, 0–1, fest je Person): aus Charakter und einem Zufallswert je Person.
- Salz und Kerzen braucht jeder.
- Gewürze: Neugier.
- Honig: Kinder.
- Rauchkraut: gesellige, furchtlose Erwachsene, nur etwa jeder Vierte.
- Wein: Geselligkeit (der Pfarrer weniger).
- Kräutertee: Ängstliche und Ältere.
- Seife: Eitelkeit und Gewissen.
- Bänder und Schmuck: **Eitelkeit** (aus Geselligkeit, wenig Gewissen und einem Zufallswert).

**Vorrat je Haushalt** (Wohnhaus): Jeden Tag wird verbraucht, was die Mitglieder mögen. Wer seine Ware hat, bekommt Stimmung und Gesundheit (summiert, Stimmung −0,06 bis +0,08 je Person), und die **Gewohnheit** wächst. Fehlt die Ware bei starker Gewohnheit, gibt es **Verlangen** (bis −0,05 Stimmung je Ware, Chronik „kaut nervös auf der kalten Pfeife“).

**Einkauf** (der Erwachsene mit dem meisten Geld zahlt aus dem eigenen Beutel):
- An jedem Markttag einer Karawane prüft jeder Haushalt alle Waren mit weniger als 14 Tagen Vorrat und kauft bis auf 45 Tage auf.
- Budget je Einkauf: 7 % + 8 % × Eitelkeit des Geldbeutels.
- Kaufchance aus Vorliebe, Gewohnheit, Preis gegenüber dem Grundpreis und Geldnot; Salz fast immer.
- **Qualität:** Wer mehr Geld hat, kauft feinere Ware: Preis × (0,6 + Geld/250, zwischen 0,7 und 3) × (0,85 + 0,3 × Eitelkeit). Feinere Ware bringt etwas mehr Stimmung. So wachsen die Ausgaben mit dem Wohlstand.
- Bänder und Schmuck kaufen Eitle mit genug Geld (Schmuck ab 220 Taler). Mit KI fragt das Modul Jeff für bis zu 2 Schmuckkäufe am Tag (70 % Jeff, 30 % Regel).

**Preise:** Jede Karawane bringt eigene Preise (×0,75–1,35 je Ware); sind bei mehr als 60 % der Haushalte die Vorräte knapp, verlangen die Händler 15 % mehr. Je mehr sie verkaufen, desto teurer wird es (Sättigung).

**Krämer:** Der reichste Händler des Dorfes wird Krämer (Chronik „richtet einen Krämerladen ein“). Bei jeder Karawane kauft er mit bis zu 45 % seines Geldes Ware für die Zeit dazwischen (85 % des Marktpreises). Alle 4 Tage (wenn keine Karawane da ist) verkauft er an die Haushalte mit 35 % Aufschlag. Sein Gewinn bleibt im Dorf; was er den Händlern zahlt, fließt ab.

**Wohin das Geld geht:** in den Geldbeutel der Händler. Ziehen sie weiter, verschwindet es aus dem Dorf.

## Oberfläche und Berichte

- **Übersicht → Reiter „Kasse“:**
  - Kasse, Rücklage, Unterhalt im Jahr,
  - Einnahmen und Ausgaben dieses Jahres (Wochenabgabe, Marktzoll, Verkauf von Überschuss, Spenden, Übriges / Bauten & Löhne, Unterhalt, Reparaturen, Zins, Strafen & Pfändung, Feste, Stiftungen, Korn, Armenhilfe, Ämter, Übriges) und die Summen des Vorjahres,
  - Lehnsherr (Gunst, pünktliche Jahre, Verweigerungen, offene Forderung mit Frist, Knechte, Vogt, Privilegien, Zahlungen der letzten Jahre),
  - Zustand und Unterhalt jedes Baus (Balken), Reparaturkosten,
  - Feste und Stiftungen,
  - Verbrauchsgüter (Ausgaben je Ware dieses und letztes Jahr, aktueller Preis, Krämer, Gewohnheiten).
- **Personenfenster:** „Im Haus“, „Mag“, „Gewohnheit“, „Besitzt“; beim Vogt ein Abzeichen.
- **Hausfenster:** Vorräte des Haushalts (z. B. „Salz 23 T. · Wein reichlich“); bei Ratsbauten Zustand, Unterhalt und Reparaturkosten.
- **Monats- und Jahresbericht** (`berichtItems`):
  - Rat: Zinsforderung, Zahlung, Feilschen, Verweigerung, Einquartierung, Pfändung, Privilegien, Festbeschlüsse,
  - Bauten: Verfall, Schäden, Reparaturen, Stiftungen,
  - Wirtschaft: Ausgaben der Kasse (Unterhalt, Reparaturen, Zins, Feste, Stiftungen), Verbrauchsgüter, Krämer,
  - Volk: Feste.
- **Zeitung:** „Der Vogt ist da“, „Der Zins wird verweigert“, „Knechte des Lehnsherrn einquartiert“, „Pfändung im Dorf!“, „Ein Privileg vom Lehnsherrn“, „Das Dorf feiert“, „Eine Stiftung für alle“, „Es bröckelt“, „Ein Krämerladen öffnet“.
- **Persona** (Jeff, Dialoge): Gewohnheiten, Schmuck, Einquartierung, der Vogt.
- **Gott-Modus**, Gruppe „Kasse & Lehnsherr“: Vogt des Lehnsherrn (bzw. nächste Stufe), Fest aus der Kasse, Sturmschaden.

## Speichern

`world.json` bekommt den Schlüssel `geld` (`GeldSave`, alle Felder optional). Alte Spielstände ohne `geld`:
- alle Bauten in gutem Zustand,
- ein neuer Lehnsherr, erste Forderung am nächsten Tag 283 (mindestens 20 Tage später),
- jeder Haushalt hat am ersten Tag 10–25 Tage Salz, Kerzen und Honig,
- keine Gewohnheiten.

Der Vogt ist ein normaler Gast mit Wohnort Gasthaus; ist er nach dem Laden nicht mehr da, wird er vergessen.

## Stellschrauben (`GELD` in `server/geld.ts`)

| Name | Wert | Bedeutung |
|---|---|---|
| `unterhalt`, `unterhaltStiftung`, `unterhaltMult` | s. Tabelle, 1,5 %, 1 | Jahresunterhalt als Anteil am Bauwert |
| `verfallMonat` / `pflegeMonat` | 0,07 / 0,01 | Zustand ohne / mit Unterhalt |
| `schadenMonat` / `schadenSturm` | 0,012 / 0,02 | Schadenschance je Monat / Sturmtag |
| `repAb` / `repFaktor` / `repKlein` | 0,7 / 0,4 / 60 | Reparatur ab, Kostenfaktor, ohne Abstimmung bis |
| `zinsTag` / `zinsFrist` | 282 / 12 | Tag der Forderung (0-basiert), Frist |
| `zinsGrund` / `zinsKopf` / `zinsKasse` / `zinsVermoegen` / `zinsStadt` | 120 / 5 / 0,08 / 0,02 / 1,5 | Zinsformel |
| `gunstErholung` | 0,3 | Gunst rückt je Jahr um diesen Anteil Richtung 0,1 |
| `strafe` / `aufschub` / `aufschubTage` | 1,5 / 1,08 / 60 | Strafzins, Aufschubzins |
| `knechtJe` / `knechtTage` | 40 / 25–40 | Einquartierung |
| `bedeChance` / `bedeAufschlag` | 0,12 / 0,4 | Sondersteuer |
| `ruecklageGrund` / `ruecklageKopf` | 1 200 / 12 | Rücklage |
| `festAb` / `stiftungAb` | 1,3 / 2,2 | Feste / Stiftungen ab Kasse ÷ Rücklage |
| `festAbstand` / `festProJahr` / `festPrachtMax` / `festLokal` | 35 / 4 / 4 / 0,4 | Feste |
| `stiftungAbstand` | 150 | Tage zwischen Stiftungsvorschlägen |
| `vorratZiel` / `vorratNach` | 45 / 14 | Vorrat in Tagen nach dem Kauf / Nachkauf darunter |
| `budget` / `budgetEitel` | 0,07 / 0,08 | Anteil des Geldbeutels je Einkauf |
| `qualGrund` / `qualTaler` / `qualMax` | 0,6 / 250 / 3 | Qualität (Preisfaktor) nach Geldbeutel |
| `kraemerAufschlag` / `kraemerTage` | 1,35 / 4 | Krämer |
| `moodMax` / `moodMin` | 0,08 / −0,06 | Stimmung aus Waren je Person |
| `jeffKaufTag` | 2 | KI-Fragen zu Schmuckkäufen pro Tag |

## Testergebnisse

Offline-Läufe ohne KI auf einer Kopie der Live-Welt (Jahr 15, Tag 292, 152 Bewohner, Kasse 11 602 Taler, Vermögen der Leute 38 949 Taler), je 5 Seeds × 12 Dorfjahre, alter Code (Basis) gegen neuen Code. Mittel über die Seeds, in Klammern Spannweite.

| Jahr | Kasse Basis | Kasse neu | Vermögen Basis | Vermögen neu | Einwohner B / N | Stimmung B / N | Nahrung B / N |
|---|---|---|---|---|---|---|---|
| 1 | 13 593 | 8 813 | 58 799 | 57 647 | 161 / 161 | 0,56 / 0,60 | 19 912 / 28 097 |
| 3 | 26 975 | 14 129 | 88 764 | 81 635 | 178 / 179 | 0,58 / 0,68 | 40 229 / 25 003 |
| 5 | 42 609 | 14 970 | 94 656 | 89 504 | 208 / 206 | 0,52 / 0,59 | 50 378 / 40 929 |
| 8 | 70 292 | 16 761 | 87 706 | 78 690 | 259 / 254 | 0,55 / 0,63 | 40 980 / 35 926 |
| 10 | 69 363 | 17 012 | 97 815 | 87 966 | 266 / 270 | 0,69 / 0,74 | 36 279 / 44 782 |
| 12 | 71 576 (61–86 k) | 14 548 (3,2–20 k) | 111 938 | 99 245 | 266 / 269 | 0,60 / 0,66 | 46 719 / 48 916 |

**Ergebnis:**
- Die **Kasse** pendelt sich ab Jahr 3 bei etwa 13–18 k Taler ein (Basis: wächst auf 70 k). Kein Seed ging pleite; der tiefste Stand war 365 Taler (Seed 2, Jahr 9, nach Strafzins und Pfändung), danach erholte sich die Kasse wieder.
- Das **Vermögen der Leute** liegt rund 10 % unter der Basis und wächst langsamer (Jahr 5→12: +11 % statt +18 %); pro Kopf 369 statt 421 Taler. Es wächst noch mit der Einwohnerzahl – ganz flach ist es nicht.
- **Stimmung** im Mittel höher als in der Basis (Feste, Waren), **Einwohner** und **Nahrung** gleich (im Rahmen des Rauschens).
- **Lehnsherr** in 12 Jahren je Seed: 2–4 Verweigerungen, 2–3 Einquartierungen, 0–1 Pfändungen, 3–8 Mal gefeilscht; Gunst am Ende −0,34 bis +0,08. Privilegien wurden in keinem Lauf erreicht (s. Lücken).
- **Zustand der Bauten:** im Mittel 96–98 %, das schlechteste Bauwerk am Ende 70–78 %.
- Ohne die „Erinnerung“ an Strafen (erste Testrunde) verweigerte der Rat 6–14 Mal, die Gunst sank überall auf −1 und Strafzinsen fraßen 8–13 k im Jahr – deshalb `pain()` und `gunstErholung`.

Ausgaben je Jahr (Mittel, Jahre 3–12 des Laufs): Unterhalt 400–970 Taler (wächst mit den Bauten), Reparaturen 0–260, Zins 3–7,4 k, Strafzins 0–4,3 k, Feste 5–8,3 k (das Maximum von 4 im Jahr wird ab Jahr 2 erreicht), Stiftungen 1,4–2,9 k in den Jahren 1–6 (danach ist alles gestiftet). Verbrauchsgüter: die Leute kaufen bei den Händlern 4,3–9,9 k und beim Krämer 3,9–10,3 k im Jahr; der Krämer kauft dafür 1,4–3,5 k bei den Händlern ein. 40 % der Festausgaben (1,8–4,2 k) und 30 % des Unterhalts bleiben als Lohn im Dorf.

Weitere Tests: Live-Welt-Kopie lädt (alter Spielstand ohne `geld`-Feld; der Lehnsherr wird neu angelegt), Speichern und Laden: `geld` ist nach dem Laden identisch, in allen 10 Läufen ohne Fehler; Typprüfung sauber; Screenshots unter `docs/geld-shots/`.

## Bekannte Lücken

- Privilegien sind sehr selten (Gunst ≥ 0,35 und 2 pünktliche Jahre in Folge wurden in den Tests nie erreicht). Bei Bedarf die Schwelle auf 0,25 senken.
- Das Vermögen der Leute wächst noch langsam mit der Einwohnerzahl.
- Die Zeile „Übriges“ im Kassenbuch ist ein Rest (alles, was keinem bekannten Zähler zugeordnet werden konnte).
- Drama-Bauten (Brunnen, Kornspeicher, Brücke, Palisade) verfallen in der Wirkung, zeigen im 3D aber keine Verfallsspuren.
- Die Lage der Fensterrose an der Kirche ist ungefähr.
