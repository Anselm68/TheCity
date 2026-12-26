# Entwicklung: Wissensbaum, Großprojekte, Lehrlinge, Fremde, Stadtrecht

Stand: 24.12.2026. Modul `server/entwicklung.ts` (Klasse `Entwicklung`, `sim.entw`), Daten und Stellschrauben in `server/wissensbaum.ts`.
Client: `client/entwicklung.ts` (Reiter „Entwicklung“ in der Übersicht, Abzeichen im Personenfenster, Gott-Knöpfe), `client/three/entw3d.ts` (Steinwege, Laternen, Stadtmauer, Marktstände, Steinbrücke, Planwagen), `client/three/models/entw.ts` (Gebäudemodelle).
Noch **nicht live**: getestet offline und auf einem eigenen Testserver (Port 8497, Kopie der Welt).

Auftrag des Besitzers: „Das Dorf soll sich schneller entwickeln.“ Im Jahr 15 waren alle 6 echten Naturgesetze entdeckt, das Wissen stand still, 22 000 Vorräte und 11 600 Taler lagen ungenutzt herum, 78 von 152 Bewohnern waren Kinder.

Alle Haken in gemeinsamen Dateien tragen den Kommentar `[Entwicklung]`.

## 1. Wissensbaum

Die flache Gesetzesliste ist jetzt ein Baum. Die alten 6 Gesetze (und die 3 Kräutergesetze der Esoterikerin) sind Stufe 1.
Dazu kommen **40 neue wahre Gesetze** in den Stufen 2 bis 6 und **8 neue Irrtümer**.
Jedes Gesetz hat Voraussetzungen (`requires`). Erst wenn alle im Dorf entdeckt sind (`sim.discovered`), kann es überhaupt vermutet werden.

Das Entdecken bleibt ein Prozess wie bisher (`knowledge.ts`): beobachten → vermuten → ausprobieren → weitersagen → überzeugt sein → Chronik. Das Kollegium im Nebel kann Gesetze ins Buch schreiben, Irrtümer werden widerlegt.

Neu ist die **Reife** (`isRipe`, `dailyRipen`): Ein wahres Gesetz ab Stufe 2 mit erfüllten Voraussetzungen wird jeden Tag mit der Chance `√Forschung-Hebel × Hinweis / reifTage[Stufe]` „reif“. Erst dann kann es jemand beobachten. Das ist der Haupthebel fürs Tempo. Ideen von Wandergelehrten machen ein Gesetz der Stufen 2–3 sofort reif; jede wahre Idee von Reisenden (auch Händlergerede) verdreifacht 90 Tage lang die Reifechance. Irrtümer brauchen keine Reife: Aberglaube kommt schneller als Wissen.

Die Haken:
- `knowledge.observe`: nur Gesetze mit erfüllten Voraussetzungen, die reif sind; höhere Stufen werden zusätzlich seltener bemerkt (`TUNING.notice`).
- `figures.ts` (Unsinn der Figuren) und `gilden.ts` (Gott-Knopf „Durchbruch“): halten sich an die Voraussetzungen.

Neue Gesetze haben **kein** altes `effect`-Feld, damit sie die alten Zähler nicht verändern (Gefahr ×0,85 je Gesundheitsgesetz usw.). Ihre Wirkung läuft über **Hebel** (`mods`). Ein Hebel gilt, solange ein lebender Bewohner das Gesetz kennt (`knownLaws`) oder es im Buch des Kollegiums steht. Vergisst das Dorf ein Gesetz, verliert es auch dessen Wirkung.

### Hebel und wo sie wirken

| Hebel | Wirkung im Code |
|---|---|
| feld, wachstum | Ernteertrag (`economy.quality`) und Wachstum der Saat (`dailyFields`) |
| acker, muehle, backen, holz, saege, weben, vieh, ziegel, kalk, glas, fleiss | Arbeitsleistung in `economy.work` je Aufgabenart (`entw.workMult`) |
| leder | Gerberei (`entw.work`) |
| verderb | Verderb der Lebensmittel (`economy.step`) |
| gesund, kinder | Sterberisiko (`sim.daily`, Kinder unter 6 zusätzlich) |
| geburt | Geburtenchance |
| werkzeug | Werkzeugverschleiß (`smithy`) |
| fisch, sammeln, jagd | `land.addFood`, Jäger in `life.ts` |
| erkunden | Tagesbudget der Erkundung (`land.ts`) |
| lehre | Weitergabe des Wissens an Kinder und Lehrlinge (`knowledge.daily`), Fertigkeit der Lehrlinge |
| forschung | Reife und Bemerken neuer Gesetze |
| handel, karawane, zuzug | Preise der Händler, Abstand der Karawanen, Chance, dass ein Gast bleibt |
| bau | Fortschritt der Großprojekte |
| weg | Gehtempo auf Straßen (`sim.speedAt`) |
| nacht | Schutz bei Nacht (`life.nightWatch`, über `entw.nightBonus`) |
| laune | additiv zur Stimmung (höchstens +0,06) |

### Die Gesetze

| Stufe | Gesetz | braucht | eröffnet / Wirkung |
|---|---|---|---|
| 2 | Rüben vor Korn: Fruchtfolge | brache | Ernte ×1,1 |
| 2 | Holzasche düngt den Acker | brache | Ernte ×1,06 |
| 2 | Eichenlohe gerbt Häute | eichenrinde | **Gerberei** (Projekt), Beruf Gerber, Ware Leder |
| 2 | Luftige Speicher halten Korn | mondsaat | Verderb ×0,88; **Großer Kornspeicher** |
| 2 | Gefasstes Wasser bleibt rein | quellwasser | Sterberisiko ×0,95 |
| 2 | Abgekochtes Wasser für Kranke | fieberkraut | Sterberisiko ×0,95, Kinder ×0,92 |
| 2 | Reusen gegen die Strömung | blaupilz | Fischfang ×1,4 |
| 2 | Vor dem Regen an die Suhlen | quellwasser | Jagd ×1,3 |
| 2 | Buchenkohle macht zähes Eisen | eichenrinde | Verschleiß ×0,85 |
| 3 | Der schwere Wendepflug | fruchtfolge, buchenkohle | Feldarbeit ×1,3 |
| 3 | Fallendes Wasser treibt ein Rad | fischreuse | **Wassermühle** |
| 3 | Ledergriffe schonen das Werkzeug | gerben | Verschleiß ×0,85, Arbeit ×1,03 |
| 3 | Seife aus Asche und Talg | aschduenger, sudkessel | Sterberisiko ×0,92; **Badehaus** |
| 3 | Kalkmörtel bindet Stein | trockenspeicher | Kalk ×1,2, Bau ×1,1; **Steinwege** |
| 3 | Klee macht reiche Milch | fruchtfolge | Milch & Wolle ×1,3 |
| 3 | Der Trittwebstuhl | kleeweide | Weben ×1,5 |
| 3 | Nur die Alten schlagen | aschduenger | Holz ×1,3 |
| 3 | Kräuter im Dunkeln trocknen | fieberkraut, blaupilz | Sterberisiko ×0,95 |
| 3 | Kalter Rauch hält Fleisch | fischreuse | Verderb ×0,85 |
| 4 | Der Steinbogen trägt | kalkmoertel | Bau ×1,1; **Steinbrücke** |
| 4 | Tonröhren leiten Wasser | kalkmoertel, quellfassung | Sterberisiko ×0,96; **Wasserleitung** |
| 4 | Langsamer Brand für harte Ziegel | kalkmoertel | Ziegel ×1,4 |
| 4 | Farnasche macht klares Glas | seife, ziegelbrand | Glas ×1,5 |
| 4 | Saubere Hände im Kindbett | seife | Kinder ×0,78, Geburten ×1,1 |
| 4 | Das Wasserrad führt die Säge | wasserrad | Sägen ×1,6 |
| 4 | Talglichter brennen die Nacht | seife | Stimmung +0,01; **Laternen** |
| 4 | Dreifelderwirtschaft | fruchtfolge, schwerer_pflug | Ernte ×1,12, Wachstum ×1,05 |
| 4 | Die lange Sense | schwerer_pflug | Feldarbeit ×1,12 |
| 4 | Bienen am Klee | kleeweide | Ernte ×1,04, Stimmung +0,01 |
| 5 | Papier aus Lumpen | saegemuehle, trittwebstuhl | Lehre ×1,2; **Bücherei** |
| 5 | Galltinte verblasst nie | papier, gerben | Forschung ×1,2 |
| 5 | Rechnen auf Linien | papier | Verderb ×0,92, Handelspreise ×1,1, Betrug wird eher bemerkt |
| 5 | Der Nordstein weist den Weg | buchenkohle, papier | Erkundung ×1,5, Karawanen ×1,2 |
| 5 | Geschliffenes Glas vergrößert | pottasche, papier | Forschung ×1,15, Lehre ×1,1 |
| 5 | Rollen heben schwere Lasten | gewoelbe | Bau ×1,3 |
| 5 | Wunden rein halten | hebamme, kraeuterkunde | Sterberisiko ×0,9; **Spital** |
| 6 | Bewegliche Lettern | galltinte, linsen | Lehre ×1,4, Forschung ×1,1 |
| 6 | Das Hemmrad misst die Stunden | flaschenzug, nordstein | Arbeit ×1,06 |
| 6 | Wind mahlt auch im Winter | flaschenzug, wasserrad | Mühle ×1,25 |
| 6 | Bewässerungsgräben | tonroehren, dreifelder | Ernte ×1,1, Wachstum ×1,06 |

Irrtümer (werden geglaubt, getestet, widerlegt; keine Wirkung): Aderlass bei Vollmond, Neumondschar zieht leichter, Brot fürs Mühlrad, Gewitterleder reißt, Blaues Glas gegen Seuchen, Namen auf Papier locken das Böse, Erlöschendes Licht kündet Tod, Wacholderrauch gegen Seuchen.

### Zeitalter

Das Zeitalter folgt aus der Zahl der entdeckten wahren Gesetze und aus Schlüsselgesetzen. Ein Wechsel kommt in die Chronik (alle erfahren es), in den Bericht, in die Zeitung und in den Reiter „Entwicklung“.

| Nr. | Zeitalter | ab Gesetzen | Schlüssel | sichtbar |
|---|---|---|---|---|
| 1 | Zeit der Hütten | 0 | – | – |
| 2 | Zeit des Pfluges | 11 | Fruchtfolge | Gerberei, neue Äcker |
| 3 | Zeit der Mühlen | 17 | Wasserrad, Kalkmörtel | Wassermühle, Steinwege |
| 4 | Zeit der Steinbauten | 25 | Gewölbe | Laternen, Steinbrücke, Badehaus |
| 5 | Zeit der Schrift | 32 | Papier | Bücherei, Schulhaus |
| 6 | Zeit der Städte | 36 | Papier **und Stadtrecht** | Rathaus, Markt, Mauer |

Die 9 Gesetze, die die Welt schon kennt, zählen mit.

## 2. Der Dorfrat investiert (Großprojekte)

Etwa alle `projGap` (6) Tage schlägt jemand dem Rat ein Projekt vor: ein angesehener Erwachsener oder, in einer Stadt, der Bürgermeister. Der Antrag läuft über die vorhandene Abstimmung in `drama.ts` (Ext-Antrag `entw_projekt`; Jeff stimmt mit, wenn die KI an ist).
Wer wie stimmt, hängt ab von: Beruf, Neugier („Neues“), Teilen, Angst, Kinder im Haus, Haltung zum alten Wissen, Füllstand der Kasse, Freundschaft mit dem Bürgermeister.

Wie der Rat auswählt:
- Projekte werden nach Bedarf gewichtet, zum Beispiel neue Felder, wenn es wenige Felder pro Kopf gibt, oder ein Kornhaus bei großen Vorräten.
- Gleichzeitig laufen höchstens 1 Projekt, ab 140 Einwohnern 2, bei einer Kasse über 2500 Talern `projMax` (3).
- Ein abgelehntes Projekt kommt frühestens nach 60 Tagen wieder.

Ablauf eines Baus:
- Bei der Zusage zahlt die Kasse die Taler.
- Das Material kommt aus dem Dorflager. Was fehlt, wird als Bedarf gemeldet (`economy.need`). Nach 14 Tagen kauft der Rat den Rest von auswärts (Preis ×1,4).
- Gebäude werden wie die Werkstätten platziert (`transport.addBuilding`) und wachsen als Baustelle (`construction`).
- Bauen ist **echte Arbeit**:
  - Bauern, Holzfäller, Zimmerleute, Ziegler und andere arbeiten tagsüber gegen Lohn aus der Kasse im Gemeinwerk (0,025 Taler je Minute, Chance `bauChance`).
  - Gemeinschaftssinnige helfen in der Freizeit unbezahlt; das bringt ihnen Ruf.
  - Wandergesellen packen mit an.
- Der Fortschritt ist Arbeitsminuten × Bau-Hebel × Werkzeug × Alter.

| Projekt | Taler | Material | Arbeit (min) | Voraussetzung | Wirkung |
|---|---|---|---|---|---|
| Neues Ackerland (bis 4×) | 220 | 2 Werkzeug | 9 000 | Wiese neben Äckern | bis 36 neue Feldkacheln, Karte wird neu gesendet |
| Größeres Schulhaus | 400 | 60 Bretter, 40 Stein, 80 Nägel | 14 000 | ab 90 Einw. | Lehre ×1,6 |
| Großer Kornspeicher | 450 | 80 Bretter, 60 Stein, 60 Nägel | 16 000 | Trockenspeicher | Verderb ×0,7 |
| Gerberei | 260 | 40 Bretter, 20 Stein | 9 000 | Gerben | Beruf Gerber, Leder |
| Wassermühle | 700 | 100 Bretter, 80 Stein, 6 Eisen, 120 Nägel | 22 000 | Wasserrad | Mühle ×1,8, Sägen ×1,25 |
| Steinwege | 500 | 160 Stein, 20 Kalk | 18 000 | Kalkmörtel | Wege ×1,2, Stimmung; Pflaster in 3D |
| Badehaus | 380 | 50 Bretter, 40 Stein, 30 Ziegel | 12 000 | Seife | Sterberisiko ×0,9, Stimmung |
| Laternen an den Wegen | 300 | 4 Eisen, 12 Glas, 20 Bretter | 8 000 | Talglichter | Nachtschutz, Stimmung; Laternen in 3D |
| Wasserleitung | 600 | 120 Ziegel, 40 Kalk, 40 Stein | 20 000 | Tonröhren | Sterberisiko ×0,88, Kinder ×0,9 |
| Steinbrücke | 800 | 200 Stein, 50 Kalk | 26 000 | Gewölbe, nach Steinwegen | Karawanen ×1,5, Preise ×1,1; Steinbrücken in 3D |
| Bücherei | 500 | 60 Bretter, 40 Stein, 10 Glas | 14 000 | Papier | Lehre ×1,25, Forschung ×1,4 |
| Spital | 600 | 80 Ziegel, 30 Kalk, 50 Bretter | 18 000 | Wundpflege | Sterberisiko ×0,85 |
| Rathaus | 900 | 120 Ziegel, 40 Kalk, 80 Bretter, 12 Glas | 24 000 | Stadt | Zuzug ×1,3 |
| Marktplatz | 500 | 80 Bretter, 80 Stein, 10 Tuch | 14 000 | Stadt | Karawanen ×1,6, Preise ×1,15; Marktstände in 3D |
| Stadtmauer | 1 500 | 400 Stein, 80 Kalk | 40 000 | Stadt, nach Rathaus | Nachtschutz, Zuzug; Mauer in 3D |

Neue Gebäudearten (`BuildingKind`): `schulhaus`, `kornhaus`, `gerberei`, `wassermuehle`, `badehaus`, `buecherei`, `spital`, `rathaus` (dazu `steinbruecke` im Typ; die Brücke selbst wird als Effekt gezeichnet).
Neuer Beruf `tanner` (Gerber/in) mit Ware `leder`. Den Gerber gibt es im Arbeitsmarkt (`economy.MARKET`) nur, wenn eine Gerberei steht. Aus Holz macht er Leder; ab 5 Leder im Lager verschleißen Werkzeuge langsamer.

## 3. Lehrlinge

Die Lehre beginnt jetzt mit **12** statt 14 Jahren (`TUNING.lehrAb`; `life.dailyApprentices`). Die Lehrzeit ist weiter `max(1, 17 − Alter) × 0,5` Jahre.
- Lehrlinge unter 15 gehen werktags **vormittags (7:48–11:30) zur Schule** (`entw.preWork`) und arbeiten nachmittags beim Meister.
- Sie leisten 50 % (`lehrJung`), mit 15–16 Jahren 80 % (`lehrMid`). Das gilt für Produktion und Bau.
- Im Arbeitsmarkt zählen sie halb.
- Die Kindheit (Spielen, Schule, Erwachsenwerden mit 15 ohne Lehre) bleibt unverändert.

Wissen weitergeben (`knowledge.daily`):
- Lehrlinge unter 15 bekommen weiter Unterricht vom Lehrer.
- Der Meister lehrt den Lehrling selbst (Chance 0,2 × Lehre-Hebel).
- Der Lehre-Hebel (Schulhaus, Papier, Lettern, Bücherei) erhöht die Chance des Lehrers (0,35 × Lehre, höchstens 0,9) und der Eltern (0,12 × √Lehre) sowie den Fertigkeitszuwachs der Lehrlinge.

## 4. Fremde von außen

Alle `karawaneTage` (28–55) Tage kommt Besuch, geteilt durch den Karawanen-Hebel (höchstens `karawaneMax` = 2,2). Im Winter wird der Abstand ×1,6 länger, und mit 60 % Chance ist der Pass verschneit.

Arten:
- **Händlerkarawane** (55 %): 2–3 Händler, 1–3 Planwagen.
- **Wandergelehrte/r** (27 %).
- **Wandergesellen** (18 %): Handwerker auf der Walz.

Die Gäste sind echte, vorübergehende Bewohner:
- Sie wohnen im Gasthaus, laufen vom Kartenrand herein, reden mit den Leuten und haben eigene, oft extreme Charakterzüge.
- Nach `besuchTage` (3–6) Tagen ziehen sie weiter. Sie verschwinden dann mit der Ursache „weitergezogen“ und zählen nicht als Tote.

**Ideen aus der Fremde:**
- Händler und Gesellen erzählen nur von Gesetzen, die im Dorf schon reif sind; Gelehrte auch von noch nicht reifen der Stufen 2–3.
- Gelehrte bringen 1 (30 %: 2) Gesetze der nächsten Stufe mit (78 % wahr), Händler mit 30 % Chance eines (45 % wahr).
- Wahre Ideen von Gelehrten (Stufe 2–3) werden sofort reif; alle wahren Ideen gelten 90 Tage als Hinweis (×3).
- Falsche Ideen sind Gerüchte, die das Dorf erst widerlegen muss.
- Gelehrte halten Vorträge auf dem Dorfplatz und sprechen mit Gelehrten, Lehrer und Neugierigen.

**Handel in beide Richtungen** (an jedem Tag, an dem eine Karawane da ist):
- **Wer verkauft:** Bis zu 10 Bewohner bieten an, was ihr Beruf erzeugt: Korn, Rüben, Brot, Mehl, Tuch, Wolle, Werkzeug, Nägel, Spieße, Glas, Ziegel, Kalk, Leder, Fleisch, Bretter, Holzkohle, Holz, Käse.
- **Was verkauft werden darf:** nur der Überschuss über einer Reserve. Bei Lebensmitteln sind das `vorratTage` (100) Tage Rationen; dazu kommt Material für laufende und mögliche Projekte.
- **Ob jemand verkauft:** Das entscheidet eine Regel aus Geldnot, Preis gegenüber üblichem Preis, Geselligkeit, „Teilen“ (bei Lebensmitteln), Haltung zu Fremden und Angst. Mit KI fragt das Modul Jeff für bis zu 3 Verkäufer pro Tag (`askNoul`) und mischt Jeffs Antwort (70 %) mit der Regel (30 %).
- **Preis:** Grundpreis × Nachfrage der Karawane (zufällig 0,6–1,7 je Ware) × Sättigung (je mehr sie schon gekauft hat, desto weniger zahlt sie) × Handel-Hebel × Feilschen (Sturheit und Geselligkeit beider Seiten, 0,82–1,25) × Zunftpreis (+5 % für Mitglieder der Handwerksgilde).
- **Betrug:** 25 % der Karawanen haben falsche Gewichte und zahlen 20–45 % zu wenig. Wer neugierig ist, Händler ist oder das Rechenbrett kennt, bemerkt es eher. Dann gibt es Streit, einen Chronikeintrag und weniger Betrug.
- **Wohin das Geld geht:** in den eigenen Geldbeutel des Verkäufers. Die Ware verlässt das Dorflager; die Händler nehmen sie mit.
- **Marktzoll** (`zollStart` 8 %): Er geht von jedem Verkauf an die Gemeinschaftskasse.
  - Der Rat kann ihn in Stufen ändern (`zollStufen` 3/5/8/12/15 %, Ext-Antrag `entw_zoll`).
  - Den Antrag stellt ein Verkäufer, der ihn senken will, oder es geht um eine leere Kasse (unter 300 Taler), dann soll er steigen.
  - In der Stadt stoßen auch Streitigkeiten ihn an.
- **Schmuggel:** Bewohner mit Gewissen unter 0,4 versuchen den Zoll zu umgehen. Die Chance, erwischt zu werden, ist 25 %, mit Marktvogt +30 %, mit Wächter auf der Straße +10 %. Erwischt heißt: dreifacher Zoll als Strafe, schlechterer Ruf, Scham, Chronik und Bericht. Sonst bleibt nur eine Erinnerung.
- **Kauf bei den Händlern:** Wohlhabende kaufen bei den Händlern Luxus (das Geld fließt ab). Der Rat kauft Eisen, Werkzeug oder Glas, wenn das Dorf es braucht.
- **Sichtbar:** Verkäufer gehen mit der Ware zum Markt und feilschen (Aufgabe `entw_handel`). Planwagen stehen am Markt (3D).

**Jemand bleibt:** Beim Abschied bleibt mit der Chance `bleiben` (0,3) × Zuzug-Hebel × Art (Geselle ×1,6, Gelehrter ×0,8, Händler ×0,5) einer, der am besten Freunde gefunden hat. Bei Wohnungsnot sinkt die Chance auf ×0,35; hat der Rat Fremde verboten, ist sie 0.
Wer bleibt, bekommt ein leeres Haus oder das Lebensziel „Haus“. Nötigenfalls wechselt er den Beruf über den Arbeitsmarkt. Die Ankunft läuft durch `drama.onArrival`; danach gilt er als „Zugezogen“.

## 5. Stadtrecht

Wann es zur Abstimmung kommt:
- ab `stadtPop` (190) Einwohnern (ohne Gäste),
- ab Zeitalter `stadtEra` (3),
- wenn die Kasse ≥ `stadtGebuehr` + 100 (1 300) Taler hat.

Dann stellt der Rat die Frage „Stadtrecht erbitten?“ (Ext-Antrag `entw_stadtrecht`). Junge, Neugierige, Händler und Wirte sind dafür; Alte, Hüter des alten Wissens und Bauern sind dagegen. Nach einer Ablehnung kommt die Frage frühestens nach 90 Tagen wieder.

Mit der Urkunde:
- **Bürgermeisterwahl** alle 720 Tage: 3 Kandidaten nach Ruf, Geselligkeit, Obrigkeitssinn und Geld. Alle Erwachsenen wählen nach Beziehung und Ruf. Pfarrer, Figuren und Gäste stehen nicht zur Wahl.
- Der Bürgermeister bekommt 5 Taler pro Woche aus der Kasse und stellt künftig die Bauanträge.
- **Ämter:** Stadtschreiber (Lehrer, Gelehrter oder Rechenmeister), Marktvogt (Händler oder Wirt; fängt Schmuggler), Büttel (Wächter oder Jäger).
- **Konflikte** (Chance 4 % pro Tag):
  - Der Älteste fühlt sich übergangen (Fehde).
  - Die Handwerksgilde will Zunftrechte.
  - Verkäufer schimpfen auf den Marktvogt und den Zoll; daraus kann ein Antrag folgen.
  - Bauern murren über die Mauerfron.
  - Der Bürgermeister will bei leerer Kasse den Zoll erhöhen.
  - Ein schlechter Verlierer der Wahl beginnt eine Fehde mit dem Sieger.
- Neue Projekte: Rathaus, Marktplatz, Stadtmauer.
- Karawanen ×1,3, Zuzug ×1,5, Preise +5 %.
- Zeitalter 6 wird möglich.

## Oberfläche und Berichte

- **Übersicht → Reiter „Entwicklung“** zeigt:
  - Zeitalter, Fortschritt zum nächsten und aktive Hebel in Prozent,
  - Großprojekte mit Fortschrittsbalken und fehlendem Material, fertige und mögliche Projekte,
  - Fremde & Handel: aktueller Besuch, Verkäufe, Zoll dieses und letztes Jahr, Schmuggel, Betrug, letzte Besuche,
  - Stadt: Bürgermeister, Ämter, nächste Wahl; vor dem Stadtrecht den Fortschritt zur Schwelle,
  - Lehrlinge mit Meister,
  - den **Wissensbaum** nach Stufen (bekannt / vermutet / erreichbar / gesperrt, ✦ = Hinweis von Reisenden).
- **Personenfenster:** Abzeichen für Amt, Lehrling (mit Meister, „vormittags Schule“), Gast (mit Herkunft) und „Zugezogen“. Die Persona für Jeff und das Dialogmodell enthält dieselben Angaben.
- **Gott-Modus**, Gruppe „Entwicklung“:
  - Karawane schicken (bzw. Gäste ziehen lassen),
  - Nächste Entdeckung,
  - Großprojekt fertig (bzw. nächstes beginnen),
  - Stadtrecht (in einer Stadt: Wahl jetzt).
- **Monats- und Jahresbericht** (`berichtItems`):
  - Wissen: Entdeckungen, Zeitalter,
  - Rat und Bauten: Beschlüsse, Baubeginn, Fertigstellung, Stand,
  - Wirtschaft: Erlös der Bewohner, **Marktzoll für die Kasse**, Schmuggel,
  - Volk: Besuch, Zugezogene,
  - Ämter: Lehrlinge, Stadt, Wahlen.
  Neue Schlüsselwörter landen bei „Besonderes“.
- **Zeitung:** eigene Schlagzeilen, zum Beispiel „Eine neue Zeit bricht an“, „Stadtrecht für unser Dorf!“, „Händler am Markt“, „Schmuggel am Markt“.

## 3D

- **Steinwege:** Straßenkacheln im Umkreis von Mauerradius + 3 bekommen je 3×3 instanzierte Pflastersteine. Der Platz war schon gepflastert.
- **Laternen:** bis zu 60 Pfähle an den Straßen. Nachts leuchten die Köpfe, auf dem Boden liegt ein Lichtschein, dazu kommen 4 echte Punktlichter. Der Pool ist fest, damit keine Shader neu kompiliert werden.
- **Stadtmauer:** ein Ring um die Mitte (Radius aus dem 85. Perzentil der Hausabstände, höchstens 26). An Straßen stehen Tortürme, über Wasser gibt es Lücken. Im Bau ist sie niedrig und mit Gerüst, fertig hat sie Zinnen und Türme mit roten Dächern.
- **Marktplatz:** bis zu 8 Stände mit bunten Markisen am Rand des Platzes.
- **Steinbrücke:** steinerne Brüstungen, Deck und Bogen über den vorhandenen Brücken.
- **Karawane:** Planwagen mit Pferd neben dem Markt, so viele wie die Karawane Wagen hat. Die Händler selbst sind normale Figuren.
- **Gebäude** (`models/entw.ts`): Schulhaus (Glockentürmchen), Kornhaus (auf Steinpilzen), Gerberei (Lohgruben, Häute), Wassermühle (Mühle mit Mühlgraben), Badehaus (Dampf), Bücherei (Bogenfenster), Spital (Kreuz, Kräutergarten), Rathaus (Laubengang, Uhrtürmchen, Fahne). Unter 50 % Baufortschritt erscheint das gemeinsame Baustellenmodell, danach das Gebäude mit Gerüst.

## Speichern

`world.json` bekommt den Schlüssel `entw` (`EntwSave`, alle Felder optional).
Alte Spielstände ohne `entw`:
- Alles bisher Entdeckte gilt als bekannt gemacht (keine Flut alter Chronikmeldungen).
- Das Zeitalter wird aus den Entdeckungen bestimmt.
- Der erste Besuch kommt in 6–20 Tagen.
- Der Zoll startet bei 8 %.

Gäste sind normale Agenten mit Wohnort Gasthaus. Wird nach dem Laden kein Gast mehr gefunden, wird der Besuch verworfen.

## Stellschrauben (`TUNING` in `server/wissensbaum.ts`)

| Name | Wert | Bedeutung |
|---|---|---|
| `reifTage` | [–, –, 330, 750, 1150, 1600, 2000] | mittlere Tage, bis ein Gesetz der Stufe 2…6 reif wird (Haupttempo) |
| `notice` | [–, –, 0,5, 0,45, 0,4, 0,35, 0,3] | Faktor beim Bemerken eines reifen Gesetzes |
| `lehrAb` | 12 | Lehrbeginn |
| `lehrJung` / `lehrMid` | 0,5 / 0,8 | Leistung unter 15 / mit 15–16 |
| `karawaneTage` | [28, 55] | Abstand der Besuche |
| `besuchTage` | [3, 6] | Dauer eines Besuchs |
| `zollStufen` / `zollStart` | 3/5/8/12/15 % / 8 % | Marktzoll |
| `stadtPop` / `stadtEra` / `stadtGebuehr` | 190 / 3 / 1 200 | Stadtrecht |
| `karawaneMax` | 2,2 | Obergrenze des Karawanen-Hebels |
| `bleiben` | 0,3 | Grundchance, dass ein Gast bleibt |
| `projMax` / `projGap` / `bauChance` | 3 / 6 / 0,2 | Projekte gleichzeitig, Tage zwischen Vorschlägen, Gemeinwerk-Chance |
| `vorratTage` | 100 | Lebensmittelreserve vor dem Verkauf |

Weitere Werte stehen im Code von `entwicklung.ts`: `PRICE` (Grundpreise je Ware), Lohn 0,025 Taler je Bauminute, Strafe = 3× Zoll, Amtslohn 5 Taler pro Woche, Wahl alle 720 Tage.

## Testergebnisse (offline, ohne KI, Start = Kopie der Live-Welt Jahr 15 Tag 292)

Läufe mit `run.ts` (Scratch-Verzeichnis), je eigener Seed, Schnappschuss pro Quartal, am Ende Speichern/Laden + 5 Tage.

**Basis (alter Code aus `data/backup-pre-entwicklung`, 5 Seeds × 10 Jahre):** Gesetze bleiben bei 9 (kein Fortschritt). Einwohner nach 5 Jahren 173–182, nach 10 Jahren 181–208 (Mittel 195). Kasse nach 10 Jahren 11 400–22 400 Taler, Vorräte 20 600–29 200.

**Tempo-Abstimmung des Wissensbaums** (Gesetze insgesamt, Start 9, Maximum 49):

| Lauf | Einstellung | Ergebnis |
|---|---|---|
| r1 (5 Seeds) | nur Bemerk-Faktoren, keine Reife | +8 bis +17 im ersten Halbjahr – viel zu schnell, abgebrochen |
| r2 (5 Seeds × 10) | Reife 500…850 Tage | Baum nach 4–5 Jahren leer (47–49) – zu schnell, abgebrochen |
| r3 (3 Seeds × 12) | Reife 600/1100/1700/2400/3000, Reisende nur für reife Gesetze | Jahr 1: 15–16, Jahr 2: 19–22, Jahr 5: 29–30, Jahr 10: 34–41, Jahr 12: 36/43/38 – nicht erschöpft, später nur 0–2 pro Jahr |
| aktuell | Reife 330/750/1150/1600/2000 (gleiche Regeln) | angespielt 2 Jahre: Jahr 2 = 23–26 Gesetze (≈ 7 pro Jahr am Anfang); 12-Jahres-Lauf auf Wunsch des Besitzers nicht mehr abgewartet. Erwartung zwischen r2 und r3: Erschöpfung nach etwa 10–14 Jahren |

**r3 im Detail (3 Seeds × 12 Jahre):**
- Zeitalter: Zeit des Pfluges nach 1–2 Jahren, Mühlen nach 2–3 Jahren; in Seed 2 und 3 am Ende Zeitalter 6 (Zeit der Städte), Seed 1 blieb bei 3 (Gewölbe fehlte).
- Stadtrecht in allen Seeds, nach 4–6 Jahren (bei 190 Einwohnern); 2–4 Bürgermeisterwahlen, Ämter besetzt.
- Großprojekte: 13–14 Bauten je Lauf (z. B. 4× Ackerland +144 Felder, Schulhaus, Kornspeicher, Gerberei, Wassermühle, Steinwege, Badehaus, Laternen, Marktplatz, Rathaus, Stadtmauer, Spital, Wasserleitung, Steinbrücke, Bücherei).
- Lehrlinge unter 17: am Anfang 30–31 (26 unter 15), danach 5–16.
- Besuche: 137–147 in 12 Jahren (≈ 278 Gäste), Zugezogene 52–63.
- Handel: 24 700–32 700 Taler Erlös der Bewohner, Marktzoll 1 400–1 700 Taler, Schmuggel 2–4 (davon 3–4 erwischt), bemerkter Betrug 16–31.
- Einwohner: Jahr 5 178–218, Jahr 10 262–273, Jahr 12 264–275 (Basis: 181–208 nach 10 Jahren).
- Vorräte 30 000–40 000, Kasse am Ende 63 000–112 000 Taler.
- Keine Fehler im Log; Speichern/Laden ok.

**Weitere Prüfungen:**
- Live-Welt-Kopie: lädt auf dem Testserver (Port 8497, `--no-ai`), Reiter „Entwicklung“ ohne Seitenfehler (Bild `entwicklung-shots/reiter-entwicklung-livekopie.png`); offline 40 Tage + Speichern/Laden, `entw` identisch, danach 5 Tage weiter.
- Typprüfung (`bunx tsc --noEmit -p .`) sauber.
- Bilder: `docs/entwicklung-shots/` (Steinwege, Marktstände und Planwagen, Stadtmauer mit Laternen bei Nacht, Reiter „Entwicklung“ in einer Stadt). Für die Bilder wurde eine Vorführwelt mit Gott-Ereignissen ausgebaut.
- Rechenzeit: pro Dorfjahr etwa 1,5× der alten (vor allem wegen ~35 % mehr Einwohnern).

## Bekannte Lücken

- Wenn alle Projekte gebaut sind, sammelt sich viel Geld in der Kasse (60 000–110 000 Taler nach 12 Jahren). Es gibt noch keine Ausgabe, die man wiederholen kann.
- Schmuggel kommt selten vor (wenige Bewohner mit Gewissen unter 0,4).
- Die Zahl der Lehrlinge sinkt nach der ersten Welle (alle 12- bis 14-Jährigen auf einmal) auf eine Kohorte pro Jahr.
- Gäste sind normale Figuren; Planwagen stehen nur am Markt und fahren nicht.
- Die Steinbrücke ist ein Effekt über den vorhandenen Brücken und kein eigenes Gebäude.
- Die Bilder zeigen Wintertage, weil der Testserver die Uhrzeit der Welt nutzt.

## Optik 2: Bürgerbauten, Einweihung, sichtbares Wissen (`[Optik2]`)

Stand 25.12.2026. Alle Haken in gemeinsamen Dateien tragen den Kommentar `[Optik2]`.

- **Eigener Stil** (`client/three/models/civic.ts`, Modelle in `models/entw.ts`): Alle Ratsbauten haben hellen Kalkputz über einem Werksteinsockel, rot gemalte Eckquader, ockerfarbene Gesimsbänder und Fensterfaschen mit Schlussstein, rote Läden und Türen sowie dunkle Schiefer-Walmdächer mit roten Traufbrettern und vergoldeten Knäufen. Häuser haben dagegen Fachwerk und rote Ziegel.
- **Kennzeichen:** Über dem Eingang sitzt ein Ziergiebel mit gemaltem Namensschild („Schulhaus“, „Kornspeicher“ …) und dem **Dorfwappen**: in Rot ein silberner Wellenbalken (der Bach), darüber eine goldene Ähre, darunter ein goldenes Mühlrad; die Dorffarben sind Rot und Gold. Schulhaus und Spital haben einen Dachreiter mit Glocke. Das Rathaus hat einen Glockenturm mit Wimpel, zwei Fahnenmasten mit der Dorffahne und Banner an der Fassade. Am Marktplatz stehen zwei Fahnenmasten. Die Gerberei hat zusätzlich ein Auslegerschild. Schrift, Wappen und Fahnen kommen aus einem Canvas-Atlas; die Fahnen wehen im Shader. Pro Gebäude sind das etwa 2 zusätzliche Draw Calls.
- **Ratsuhr** (Stiftung aus `geld.ts`): Sie sitzt jetzt am Rathausturm (`rathausClockSpot`). Bis zur Stiftung zeigt der Turm blinde Rundfenster.
- **Einweihung:** Ist ein Projekt fertig, plant `entwicklung.ts` ein Fest von 100 Dorfminuten. Endet der Bau nachts, beginnt das Fest um 9 bzw. 10 Uhr.
  - Zu Beginn kommen Leute, die in der Nähe herumstehen oder plaudern, sofort.
  - Danach schließen sich freie Bewohner im Umkreis von 30 Feldern an, bis zu 32 Leute (Aufgabe `entw_fest`).
  - Am Ende kommt eine Zeile in die Chronik, z. B. „Einweihung: 32 Leute versammelten sich, als die Gerberei … eingeweiht wurde – Ida Seidl hielt eine kleine Rede.“
  - Im 3D (`client/three/einweihung3d.ts`) stehen vor dem Gebäude mit Tannengrün umwundene Masten, dazu eine Girlande und Wimpelketten zur Traufe. Bauten ohne Gebäude bekommen diesen Schmuck gemeinsam auf dem Platz. Während des Fests rieseln Blüten und Konfetti. Der Schmuck verblasst über 7 Tage.
  - Protokoll: `EntwView.fx.einweihung` und `fx.fest`, beide optional.
- **Kameraflug:** Im Reiter „Entwicklung“ sind fertige und laufende Projekte anklickbar. Die Kamera fliegt hin, dreht sich zur Vorderseite und wählt das Gebäude aus. Steinwege, Laternen und Mauer zeigen auf den Platz, die Brücke auf die nächste Brücke, Ackerland auf die Felder.
- **Wissen sichtbar** (`client/three/wissen3d.ts`, aus `EntwView.tree`, Zustand bekannt oder vergessen):

  | Gesetz | sichtbar |
  |---|---|
  | Fruchtfolge | Rübenreihen auf jedem dritten Feldstreifen |
  | Dreifelderwirtschaft | Kleebrache auf einem weiteren Streifen |
  | schwerer Pflug | Furchen auf kahlen Feldern, Räderpflüge am Feldrand |
  | Bewässerungsgräben | Wassergräben an den Feldrändern |
  | Ledergriffe oder lange Sense | Geräteständer an Höfen und Schmiede, mit Sense ab „Sense“ |
  | Reusen | Fischreusen und eine Pfahlreihe im Fluss |
  | kalter Rauch | Räuchergestelle mit Fisch am Ufer |
  | Wildwechsel | Hochsitze am Waldrand |
  | Plenterschlag | Holzstöße und Stümpfe am Waldrand |
  | Klee | Kleeblüten auf den Wiesen |
  | Bienen | Strohkörbe auf Bänken |
  | Farnasche-Glas | Glanzlichter auf allen Fensterscheiben (Glas-Shader) |
  | Nordstein | Wegweiser mit Kompassnadel an den Ausfallstraßen |
  | Sägemühle | Bretterstapel an den Mühlen |
  | Tonröhren | Röhrenstapel an der Ziegelei |
  | Windrad | Turmwindmühle mit drehenden Flügeln auf einer Anhöhe |
  | Hemmrad | Uhrsäule am Platz |

- **Steinwege:** Statt 3×3 heller Platten liegen jetzt 4×4 kleinere, dunklere Pflastersteine im Versatz.
