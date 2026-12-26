# Gilden und das „Kollegium im Nebel“

Stand: 22.12.2026. Modul `server/gilden.ts`, Client `client/gilden.ts`, `client/three/gilden3d.ts`, `client/three/models/kollegium.ts`.
Noch **nicht live**: getestet nur offline und auf einem eigenen Testserver (Port 8493, Kopie der Welt).

## Was es gibt

Sechs Gilden. Keine entsteht am ersten Tag, sie bilden sich über die nächsten Dorfmonate.
Jede Gilde hat:
- einen Namen,
- einen Meister mit eigenem Titel,
- Mitglieder,
- eine Kasse,
- einen Treffpunkt,
- einen Ruf im Dorf,
- bei geheimen Gilden ein Geheim-Flag.

Ob jemand gründet, beitritt oder etwas Unrechtes tut, fragt das Modul Jeff (`AIBrain.askNoul` / `askChoice`). Es nutzt dabei das gemeinsame Drama-Budget und hat zusätzlich eine eigene Obergrenze von 6 Fragen pro Tag. Ohne KI entscheiden Regeln: Temperament, Gewissen, Not, Beruf, Überzeugungen. Austritte entscheiden immer die Regeln.

| Gilde | Meister | Treffpunkt | Kern |
|---|---|---|---|
| Handwerksgilde | Zunftmeister/in | Zunftstube in der Schmiede | **Zunftpreis:** wöchentlicher Aufschlag für Mitglieder. **Qualität:** kleiner Fertigkeitszuwachs. **Lehrlinge** von Mitgliedern lernen schneller und werden „freigesprochen“ (Beitritt). **Zunftzeichen** am Haus (`look.sign`). **Zunftabend** einmal im Monat: Jeff wählt massvoll/hoch/streng. Ein **Pfuscher** kann ausgeschlossen werden (Streit, Ruf). |
| Händlergilde | Handelsherr/Handelsfrau | Kontor am Markt | **Kornwagen** (`land.ts` deliverGrain): +10 % Rationen gegen 5 % Provision aus der Gemeinschaftskasse. **Markttag** einmal im Monat. **Kornwucher** bei Knappheit: Aufschlag. Das führt zu Konflikt mit dem Glauben „Teilen“ und zum Ratsantrag „Höchstpreis“. **Preisstreit** mit der Handwerksgilde. **Bündnis** mit der Nachtwache. |
| Nachtwache | Wachhauptmann/Wachhauptfrau | Wachstube am Brunnen | Gegründet durch **Beschluss des Dorfrats** (Antrag `gilde_nachtwache`). Lohn: 4 Taler pro Wächter und Woche aus der Gemeinschaftskasse. Ist die Kasse leer, werden die Wächter unzufrieden. Wirkung: weniger Diebstahl (`theftMult` / `discAdd`), Feuer werden früher bemerkt (`fireWatch`), Ermittlungen gegen die Diebe. **Bestechlich.** **In 3D:** Laterne mit Licht. |
| Diebesgilde (geheim) | Schattenkönig/in | Keller des Gasthauses | **Kellertreffen** einmal pro Woche um 22:30. **Organisierte Einbrüche:** höchstens 6 pro Dorfjahr. **Hehlerei:** Waren verschwinden aus dem Lager. **Schutzgeld** von Händlern (Jeff pro Händler). **Bestechung** von Nachtwächtern (moralische Jeff-Frage). **Einbruch im Turm** des Kollegiums. 40 % der normalen Diebesbeute (`drama.ts`) gehen in die Kasse. Die Gilde **fliegt auf**, wenn: ein gefasster Dieb redet, ein reuiger Dieb **verrät**, oder die Nachtwache ermittelt. Dann folgen Chronik, Dorfgericht und Verbannungsantrag gegen den Anführer; die Gilde wird zerschlagen. Neugründung frühestens nach 200 Tagen. |
| Assassinengilde (geheim, sehr selten) | **Witwenmacher** | nachts auf dem Friedhof | **Gründung:** frühestens nach 150 Tagen, Chance 3 % pro Tag, nur ab 60 Einwohnern. Gründer: 22–60 Jahre, Gewissen < 0,28. **Auftrag** braucht drei Dinge: eine tiefe Fehde (Stufe ≥ 3, Groll ≥ 0,55), einen Auftraggeber mit Geld (≥ 90 Taler) und schwachem Gewissen (< 0,4). Dazu je eine moralische Jeff-Frage für Auftraggeber und Witwenmacher. **Ausführung:** der Auftraggeber kann kalte Füße bekommen. Der Anschlag kann misslingen (Verletzung, Chronik). Er kann auch gelingen: ein Tod, der wie ein Unglück aussieht. Ein Mord kann spät aufgeklärt werden; dann wird die ganze Gilde zerschlagen (Verbannung oder Flucht, 400 Tage Pause). |
| Kollegium im Nebel | Magister/Magistra (Mitglieder: Adept/in) | eigener Turm (`kind: "kollegium"`) | Siehe unten. |

### Harte Grenzen des Witwenmachers

`murderOk()` prüft diese Grenzen beim Angebot und noch einmal direkt vor dem Anschlag:
- **höchstens 1 Mord pro Dorfjahr** (`lastMurderYear`),
- **nie unter 60 Einwohnern**,
- **nie gegen Kinder:** Opfer müssen mindestens 18 sein. Die Vorgabe war 14; wir bleiben deutlich darüber.

Auch der Gott-Knopf „Auftrag an den Witwenmacher“ hält sich daran. Er wählt die tiefste Fehde, bevorzugt Auftraggeber mit schwachem Gewissen, nie den Pfarrer, und gibt dem Auftraggeber notfalls die 60 Taler.

### Kollegium im Nebel

**Gründung.** Ein neugieriger, ruhiger Gründer (zuerst Philosoph oder Rechenmeister) braucht Material und Geld:
- 40 Stein, 20 Bretter und 12 Holz aus dem Lager,
- 100 Taler,
- 1500 Arbeitsminuten, die die Mitglieder in ihrer Freizeit leisten.

Ist die Kasse knapp, gibt es einen Zuschussantrag im Rat.

**Der Turm.** Er steht auf 2×2 Feldern, 7–20 Felder vom Platz (Fallback: 5–30), möglichst auf einer Anhöhe nahe am Wasser. Während des Baus zeigt er Gerüst und Baufortschritt.

**Sitzungen** alle 2–4 Tage, abends um 20:40 oder im Morgengrauen um 05:10. Pro Sitzung gibt es höchstens 3 Handlungen, davon höchstens ein systematischer Versuch.

**Forschung**:
- `knowledge.test()` mit besseren Chancen: wahr 0,9 / falsch 0,06, mit einem Rechenmeister 0,97 / 0,03. Ohne Kollegium sind es 0,7 / 0,25.
- Nach 4 Versuchen (mit Rechenmeister 3) gilt die Sache als **bewiesen** und kommt ins Buch. Wissen im Buch stirbt nicht mehr mit dem letzten Wissenden (Hook in `knowledge.ts` onDeath).
- Oder sie gilt als **widerlegt**: Aberglaube verliert im Dorf an Überzeugung, „Hüter“ wehren sich.

**Magie** mit erfundenen Regeln, die durch Probieren gefunden werden:

| Zauber | wirkt nur … | Wirkung |
|---|---|---|
| Irrlicht rufen | in der Nacht | bläuliches Licht über dem Turm (3D) |
| Wachstumsspruch | bei Vollmond, im Frühling oder Sommer | Felder etwas ertragreicher |
| Heilende Hände | wenn der Zaubernde gefastet hat | heilt eine Verletzung |
| Nebelschleier | im Morgengrauen, im Herbst oder Winter | Nebelbank am Turm (3D); Diebe werden seltener entdeckt |
| Regenruf | bei Vollmond, wenn drei zusammen rufen | etwas besseres Wetter |
| Goldmachen, Liebestrank | nie | werden nach 8 Fehlversuchen aufgegeben |

Vollmond ist an den Tagen 14–16 eines 30-Tage-Zyklus. Jeder Zauber kostet Kraft (Energie).

**Fehlschläge:** etwa 60 % sind harmlos (versengte Augenbrauen, grüne Haare), etwa 30 % mäßig (Verletzung für ein paar Tage, Angst), selten schwer. Ein Tod durch Magie ist praktisch ausgeschlossen. Er ist nur möglich ab 60 Einwohnern, höchstens alle 3 Jahre, und auch dann nur mit 4 % Chance nach einem schweren Fehlschlag. In den Tests trat er nie auf.

**Konflikte:**
- **Pfarrer:** predigt gegen frische Zauberei (nur wenn in den letzten 14 Tagen gezaubert wurde). Er kann ein **Zauberverbot** im Rat beantragen.
- **Wesen:** grollt über die Konkurrenz, die nächsten Zauber misslingen.
- **Händler:** wollen Wissen kaufen (Jeff: verkaufen/verschenken/ablehnen).
- **Diebe:** brechen in den Turm ein.
- **Handwerker:** bekommen nützliches Wissen geschenkt.

## Chronik, Bericht, Zeitung

- **Chronik:**
  - Alles läuft über `story()` mit Abklingzeiten, Wichtiges über `addChron`.
  - Das Modul hat ein eigenes Budget: mindestens 4 Tage Abstand, 2 Tage bei wichtigen Ereignissen. Was das Budget verhindert, zählt `story_gespart`.
  - Geheime Gilden erscheinen nur im Beobachter-Log (Dashboard), bis sie auffliegen.
- **Monats- und Jahresbericht:** `berichtItems()` liefert Einträge für den Abschnitt „volk“. Die BIG-Regex ist um die Gildenwörter erweitert.
- **Zeitung:** `headline()` liefert eigene Schlagzeilen für Gildenmeldungen.

## Oberfläche

- **Übersicht → Tab „Gilden“:**
  - Eine Karte pro Gilde: Meister mit Titel, Mitglieder (klickbar), Kasse, Ruf, Treffpunkt, Gründung, Lage und die letzten Ereignisse.
  - Geheime Gilden haben einen gestrichelten Rahmen und die Marke **GEHEIM**. Aufgeflogene sind mit **AUFGEFLOGEN** markiert.
  - Dazu: Beziehungen zwischen den Gilden, Diebstähle pro Jahr, der Kasten des Kollegiums (Buch, Widerlegtes, Zauberregeln, Turmbau).
- **Personen-Panel, Reiter „Jetzt“:** farbige Marken mit Gilde und Titel. Geheime Mitgliedschaften sind gestrichelt und tragen „geheim“: Der Beobachter sieht sie immer, das Dorf nicht.
- **Gebäude-Panel:**
  - an Treffpunkten (Schmiede, Markt, Brunnen, Gasthaus, Friedhof) die Gilde, die sich dort trifft;
  - am Turm der Kasten des Kollegiums.
- **3D:**
  - Turm mit Kegeldach aus Schiefer und Messingstern, Anbau, beleuchteten Fenstern und weichen Nebelschwaden, die nachts dichter werden.
  - Nachtwächter tragen nachts im Freien eine Laterne: ein warmes PointLight mit Lichthof, das mit der Figur wandert. Ein fester Pool von 4 Lichtern, damit keine Shader neu übersetzt werden müssen.
  - Am Turm gibt es außerdem das Irrlicht, die Nebelbank und einen violetten Blitz bei Fehlschlägen.
- **Gott-Modus** (Gruppe „Gilden“, Passwortprüfung über die GODS-Liste):
  - „Gilde gründen“ (die nächste fehlende),
  - „Diebe auffliegen lassen“,
  - „Auftrag an den Witwenmacher“ (die Grenzen gelten),
  - „Kollegium: Durchbruch“ (Turm fertig, sonst eine Zauberregel, sonst ein Gesetz).

## Hook-Zeilen (alle mit `[Gilden]` markiert)

Backups der Originale liegen in `data/backup-pre-gilden/`.

**Server**
- `server/sim.ts`:
  - Import, `SaveState.gilden?`, Feld `gilden`;
  - in der Schleife: `preDecide`, `freeTime`, `step`, `daily`, `god`;
  - Ausgabe und Speicherstand: `stats.gilden`, `detail`, `save`, `load`.
- `server/drama.ts`:
  - Diebstahlneigung (`theftMult`), Entdeckungschance (`discAdd`);
  - `onCaught`, `onLoot`;
  - Feuerwache (`fireWatch`).
- `server/knowledge.ts`:
  - `test(a, id, odds?)` gibt jetzt `boolean` zurück;
  - in `onDeath` bleibt Wissen aus dem Buch erhalten.
- `server/land.ts`: deliverGrain, `grainExtra`.
- `server/ai/persona.ts`: `personaLine`. Die Person kennt auch ihre geheimen Mitgliedschaften.
- `server/main.ts`: `GILDEN_GODS` in der GODS-Liste.
- `server/monatsbericht.ts`: `berichtItems`, BIG-Regex.
- `server/newspaper.ts`: `headline`.

**Protokoll und Client**
- `shared/protocol.ts` (nur Ergänzungen):
  - BuildingKind `kollegium`;
  - `Stats.gilden?`, `GildeView`, `GildenView`, `AgentDetail.gilden?`;
  - 4 GodEvents.
- `client/ui3d.ts`:
  - Import, Gott-Gruppe, DASH_TABS, `drawGilden`, `updateGildenPanel`, `renderGilden`;
  - KIND/KIND_ICON `kollegium`.
- `client/index3d.html`: Tab-Knopf „Gilden“.
- `client/icons.ts`: Icon `kollegium`.
- `client/three/buildings.ts`: `buildKollegium`.
- `client/main3d.ts`: `GildenFx`.

**Speicherstand.** Alte `world.json`-Dateien ohne Gildendaten laden ohne Fehler. Die Gilden entstehen dann ab dem Laden im Lauf der nächsten Monate. Neue Felder haben alle Standardwerte. Abschalten für Vergleichsläufe: `sim.gilden.enabled = false`.

## Testergebnisse

Kopie der Live-Welt (Jahr 11, Tag 12, 138 Einwohner, davon 68 Kinder), KI aus, je 720 Dorftage (2 Dorfjahre).

**Gründung** (Tage nach dem ersten Laden):

| Gilde | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| Handwerk | 25 | 43 | 28 |
| Händler | 38 | 47 | 56 |
| Nachtwache | 46 | 40 | 31 |
| Kollegium | 64 (Turm fertig 69) | 56 (Turm 63) | 62 (Turm 68) |
| Diebe (erste Gründung) | 122 | 105 | 103 |
| Witwenmacher | 198 | 351 | 226 |

Die Diebesgilde fliegt in jedem Lauf nach 20–90 Tagen auf. Danach gründet sie sich 1–2 Mal neu, jeweils nach mindestens 200 Tagen Pause.

**Mitglieder** (Tag 90 / 180 / 360 / 540 / 720, Seed 1):
- Handwerk 20 / 22 / 20 / 19 / 21
- Händler 6 / 5 / 5 / 4 / 4
- Nachtwache 1 / 3 / 2 / 2 / 2
- Kollegium 8 / 9 / 9 / 9 / 9
- Diebe 0 / 0 / 0 / 4 / 4
- Witwenmacher 0 / 0 / 1 / 0 (zerschlagen) / 0

Die anderen Seeds verlaufen ähnlich.

**Diebstähle pro Jahr:**
- Vergleichslauf ohne Modul: 0 in beiden Jahren. Die bestehende Gelegenheitsdieberei löst in dieser Welt kaum aus; historisch waren es 21 in 11 Jahren.
- Mit Modul: 0–2 im ersten Jahr, 4–13 im zweiten (organisiert, vor der Obergrenze).
- Seitdem gilt die Obergrenze von 6 organisierten Einbrüchen pro Jahr. Zwei Kontrollläufe danach (Seeds 1 und 4, je 720 Tage): 0–1 Diebstahl im ersten Jahr, 7 im zweiten. Keine Fehler, Speichern und Laden ok, 0 Morde, 0 Tote durch Magie. Ø Stimmung 0,715 und 0,727.

**Morde:**
- In allen normalen Läufen: 0. Der Witwenmacher fand nie die nötige Fehde, das Geld und das schwache Gewissen zugleich. In einem Lauf löste sich die Gilde auf, weil ihr einziges Mitglied wegfiel.
- Belastungstest mit einem Gott-Auftrag **an jedem Tag**:
  - 720 Tage, 2 Seeds: höchstens 1 Mord pro Jahr. Insgesamt 1 und 2 Morde, die Opfer waren 49 und 44 Jahre alt, die Einwohnerzahl lag immer ≥ 134. Die übrigen Aufträge: misslungen, zurückgezogen oder aufgeflogen. 0 Verstöße.
  - Dorf auf 58 Einwohner verkleinert, 360 Tage: solange es unter 60 Einwohner hatte, gab es keinen Auftrag. Später kamen 4 Versuche hinzu (alle misslungen), 0 Morde, 0 Verstöße.

**Kollegium:**
- Turm fertig nach 63–69 Tagen.
- Nach 2 Jahren: 9 Gesetze im Buch (alle wahren), 18–19 Aberglauben widerlegt. Der Verlauf ist gestreckt: nach 1 Jahr erst 0–3 bewiesen und 1–5 widerlegt.
- Zauberregeln: 5–7 von 7 gefunden (Gold und Liebe als unmöglich aufgegeben).
- Fehlschläge in 2 Jahren: 39–69, davon etwa 60 % harmlos, etwa 30 % mäßig, 2–3 schwer, 0 Tote.

**Bevölkerung und Stimmung:**

| | Bevölkerung (Start → Ende) | Ø Stimmung |
|---|---|---|
| Mit Modul | 138 → 150 / 144 / 140 | 0,714 / 0,718 / 0,717 |
| Ohne Modul | 138 → 148 / 150 | 0,743 / 0,723 |

Die Stimmung liegt mit Modul etwa 0,015 niedriger (Wucher, Predigten, Schutzgeld, Fehlschläge). Das ist stabil, es gibt keine Einbrüche.

**Chronik:**
- Das Modul schreibt 45–49 Einträge im ersten Jahr und 56–68 im zweiten, bei insgesamt etwa 1100 Chronik-Einträgen pro Jahr. Das sind 4–6 %, also etwa einer alle 6 Tage.
- Das Budget hat zusätzlich 56–90 Meldungen unterdrückt.

**Speichern und Laden:**
- Nach jedem Lauf: `save()` → neue `Sim` → `load()` → 5 weitere Tage, ohne Fehler.
- Die alte `world.json` ohne Gildendaten lädt.
- `console.error` in allen Läufen: 0.

**Testserver** (Port 8493, eigene Datenkopie, eigenes Gott-Passwort, KI aus):
- Screenshots: Turm bei Nacht, Laterne eines Nachtwächters, Tab „Gilden“, Personen-Panel mit „Witwenmacher · GEHEIM“.
- 0 Seitenfehler (pageerror / console.error).
- Alle 4 Gott-Knöpfe über WebSocket ausgelöst; ein falsches Passwort wird abgelehnt.

## Bekannte Lücken

- Der Witwenmacher mordet ohne Gott-Knopf praktisch nie (0 Morde in 6 × 2 Jahren). Das ist gewollt selten, aber vielleicht zu selten für Drama.
- Nach etwa 2 Jahren hat das Kollegium alle Gesetze der Welt bearbeitet. Danach bleibt nur noch die Magie. Mehr Hypothesen in `knowledge.ts` würden helfen.
- Die Nachtwache schrumpft, wenn Nachtwächter sterben oder den Beruf wechseln. Neue Wächter kommen nur über die Berufswahl im Dorf dazu.
- Der Ruf des Kollegiums sinkt durch die Predigten langsam, bis etwa −0,6. Es gibt kaum positive Gegenkräfte (Heilungen).
- Die Laterne ist ein Licht mit Lichthof, kein eigenes Modell in der Hand. Bei mehr als 4 Wächtern draußen leuchten nur 4.
- KI-Lauf mit Jeff wurde nicht gemacht (nur Regel-Fallback getestet). Die Jeff-Fragen nutzen dasselbe Muster wie andere Module.
