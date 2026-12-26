# Wohnen & Freizeit (server/wohnen.ts, server/freizeit.ts)

Anlass (Besitzer): „Ist den Leuten nicht langweilig? Und die Häuser sind extrem überfüllt.“
Scope-Änderung: keine Migration der 401er-Welt (Neustart mit ~50 Einwohnern geplant); alte Spielstände laden nur fehlerfrei.

## Wohnen (`sim.wohnen`, Klasse `Wohnen`)
- **Hausstufen** (`Building.stufe`): 1 Hütte (5 Plätze), 2 Fachwerkhaus (7), 3 Bürgerhaus zweistöckig (9), 4 Stadthaus dreistöckig (14); +1 mit Anbau, −1 bei Zustand < 0,3. `Building.capacity` wird mitgeschickt.
  Versorgung (kumulativ): Stufe 2 Brot/Kost + Kirche nah; Stufe 3 zusätzlich Markt (mit Händler), Schule (mit Lehrer), Kleidung (Weber oder `economy.has("tuch")`), Wirtshaus; Stufe 4 zusätzlich Brunnen nah, Heiler(in), Nachtwache.
  Fehlt Versorgung bei Stufe ≥ 3: Laune −0,04 je fehlendem Punkt (max −0,15). Über 120 Tage unversorgt + Zustand < 0,5 → Abstieg um eine Stufe (Chronik `abstieg:`).
  Aussehen: Stufe → `look.tier` (0..3), ab Stufe 3 zwei Stockwerke + Ziegeldach, Stufe 4 bekommt in `house.ts` ein drittes Stockwerk.
  Startwelt: Stufe aus dem Haushaltsvermögen (überwiegend 1–2); alte Spielstände: aus `look.tier/floors`.
- **Haushalte**: Paar + Kinder < 18. Wohnungsbedarf haben weitere Paare im Haus, Untermieter im Gasthaus, erwachsene Kinder (20+) in überfüllten Häusern, notfalls die Hauptfamilie selbst. Erst Umverteilung (leeres Haus, Kammer bei Verwandten/Freunden mit Platz), dann Entscheidung der Familie (Jeff `AIBrain.chooseLater`, Regel als Rückfall): Hütte bauen / Fachwerkhaus bauen / Dorfrat um Hilfe bitten / abwarten / fortziehen. „Fortziehen“ wird nur angeboten, wenn das Dorf eng ist (Belegung > 80 %), kein Bauland da ist oder nach 45 Tagen Wartezeit; höchstens ein Haushalt je 4 Tage, nie unter 40 Einwohner.
  Überfüllung: Laune −(0,05 + 0,04 je Person zu viel), Sterberisiko ×(1 + 0,06 je Person, max 1,6), Streit (`zank:`, 25 Tage Abstand).
- **Baustellen**: Neubau = neues Gebäude `kind: "baustelle"` (Bauplatz nahe den Häusern und einer Straße, kurzer Weg wird angelegt, einmal `init`); Ausbau/Instandsetzung = Haus mit `construction` (Gerüst). Fortschritt über Arbeitsminuten: Familie (55 % in der Freizeit), Freunde, Nachbarn bei Dorfrat-Bauten, Zimmerleute (60 % der Arbeitszeit), Holzfäller (25 %), Bauern im Winter (12 %). Material wird schrittweise aus dem Dorflager genommen (`economy.has/take`, bei Mangel `economy.need`), Anzahlung 40 % in Talern; ohne Lager wird alles vorab bezahlt. Fehlt Material 12 Tage (Stufe 3/4: 40 Tage), wird es zum doppelten Preis bei Händlern gekauft; nach 90 Tagen unter 30 % wird aufgegeben.
  Materialbedarf: Hütte 40 Holz; Fachwerkhaus 20 Holz, 40 Bretter, 30 Steine, 60 Nägel; Ausbau → 2: 30 Bretter, 20 Steine, 50 Nägel; → 3: 60 Ziegel, 20 Kalk, 8 Glas, 20 Bretter; → 4: 120 Ziegel, 40 Kalk, 16 Glas, 120 Nägel, 30 Bretter; Instandsetzung 10 Holz, 15 Bretter, 10 Steine, 30 Nägel.
  Ausbau-Entscheidungen alle 20–40 Tage je Haus (höchstens 2 neue Fragen am Tag, höchstens 2 + Einw./80 laufende Ausbauten). Fertig: Familie zieht ein, Richtfest (`addChron`), Lebensziel „haus“ erreicht.
- **Bevölkerungsregel** (`birthMult`, Haken in `daily`): Platz im eigenen Haus (×1,15 … ×0,06), Dorfbelegung (> 90 % ×0,75, > 100 % ×0,4), Essen je Kopf (< 4: ×0,3, < 10: ×0,7), Feld je Kopf (< 2,2: ×0,15, < 2,6: ×0,4, < 3: ×0,8, sonst ×1,15), Kinder unter 15 (0: ×1,5 … 4: ×0,3), Alter (> 35 ×0,8, > 38 ×0,5). Bauland gibt der Rat nur, solange Feldfläche/Kopf ≥ 2,5 (Felder neu roden erweitert also das Dorf). Zuzug (`life.ts`) bleibt aus, solange es eng ist.

## Freizeit (`sim.freizeit`, Klasse `Freizeit`)
- **Langeweile** `a.freizeit.boredom` 0..1: steigt im Wachsein (Neugierige schneller, Arbeit ×1,25), sinkt bei Gesprächen, Festen, Spielen, Erkunden; Freizeit-Aktivitäten senken sie nach Neuheit (dieselbe Sache mehrmals in 2/7 Tagen wirkt kaum oder erhöht sie). Laune −(b − 0,35)·0,35. Im Panel als Bedarfsbalken „Langeweile“; der alte Balken für `needs.curiosity` heißt jetzt „Wissensdurst“.
- **Aktivitäten**: Kegeln auf dem Anger, Musik & Tanz (Samstag-/Sonntagabend, Feste), Erzählabend im Wirtshaus (Ältere erzählen), Würfeln & Karten (kleine Einsätze wechseln den Besitzer), Spaziergang zum Fluss/zur Aussicht (Ehepartner kommt manchmal mit), Angeln (manchmal ein Fisch), Schnitzen/Sticken zu Hause, Markttag (Mittwochvormittag), Kirchenchor (Donnerstag-/Sonntagabend), Freunde besuchen; Kinder: Fangen, Verstecken, Murmeln, Seilspringen bei der Schule.
  Gruppen-Aktivitäten bilden je Art eine Runde mit festem Ort; Wer dazukommt, geht dorthin („3 sind schon dort“ zieht weitere an). Vorlieben (`like`) wachsen mit guten Erfahrungen.
- **Wahl**: Regeln gewichten Temperament, Alter, Zeit, Wochentag, Abwechslung, Vorliebe, Gruppengröße; die besten 4 Optionen. Jeff wählt (`AIBrain.choose`, mit kurzer Bedenkzeit), wenn jemand sehr gelangweilt ist (> 0,45) und mit 25 % – das bestehende `jevBudget` und die Geschwindigkeitsgrenze gelten.
- **Sichtbar**: Treffpunkte (Kegelbahn mit neun Kegeln und rollender Kugel, Bänderbaum mit Trommel beim Tanz, Kreidekreis mit Murmeln und Springseil) über `Stats.freizeit.gatherings` (`client/three/freizeit3d.ts`); Absicht im Panel („schiebt eine Kugel auf die Kegel“, „spielt die Fiedel zum Tanz“ …); Personenpanel: Freizeit jetzt / zuletzt / am liebsten, Wohnen-Zeile.
- **Chronik** nur über `story()`, Schlüssel `freizeit:*` (Kategorie höchstens 1×/Tag): Kegeln ab 5 Leuten (10 Tage), Kegelturnier sonntags ab 7 (20), Tanzabend ab 7 (9), Erzählabend ab 5 (12), Chor ab 5 (21), Würfeln (14), Markttag ab 10 (14), Kinderspiele ab 6 (18).

## Protokoll (additiv)
`BuildingKind "baustelle"`; `Building.stufe/capacity/unmet/nextNeeds/construction/wohnen` (`WohnSiteView`); `Needs.boredom?`; `Stats.wohnen?` (`WohnenView`), `Stats.freizeit?` (`FreizeitView`); `AgentDetail.wohnen?`, `AgentDetail.freizeit?`; Nachricht `{ type: "building"; building }` (Client ersetzt das Gebäude und baut nur dieses Modell neu). `SaveState.wohnen?`, `Agent.freizeit?` (beides optional, alte Spielstände laden).

## Haken in gemeinsamen Dateien (markiert mit `[Wohnen]` / `[Freizeit]`)
- `server/sim.ts`: Importe; `Agent.freizeit`; `SaveState.wohnen`; Felder `wohnen`, `freizeit`; `initFresh` → `wohnen.load()`; `decide`: `freizeit.childPlay` (Kinder), `wohnen.freeTime` (vor `life.freeTime`), `freizeit.freeTime` (vor `ai.leisure`); `workTask`: `wohnen.workTask`; `updateNeeds`: `freizeit.tick` und `− wohnen.moodMalus − freizeit.moodMalus` im Stimmungsziel; `daily`: `wohnen.daily(); freizeit.daily()`, `hz *= wohnen.hazardMult`, Geburten `× wohnen.birthMult`; `stats`, `state` (`needs.boredom`), `detail`, `save`, `load`.
- `server/life.ts` (3 Zeilen): Ziel „haus“ baut über `wohnen.buildTask` an der echten Baustelle; `houseDaily` startet Häuser nur noch über `wohnen.adoptHouseGoal` (nur bei echtem Bedarf; der alte unsichtbare Projektweg ist damit stillgelegt, laufende alte Projekte bleiben); `dailyArrivals` kein Zuzug, solange `wohnen.crowded()`.
- `shared/protocol.ts` (siehe oben). `client/main3d.ts`: `case "building"`, `FreizeitFx`. `client/three/buildings.ts`: Baustelle + Gerüst. `client/three/models/house.ts`: drittes Stockwerk bei Stufe 4. `client/ui3d.ts`: Import, Balken „Wissensdurst“/„Langeweile“, `freizeitHtml` im Personenpanel, `updateWohnenPanel` im Gebäudepanel, `KIND/KIND_ICON.baustelle`. `client/style3d.css`: Block `#bWohnen`.
- Neue Dateien: `server/wohnen.ts`, `server/freizeit.ts`, `client/wohnen.ts`, `client/three/models/baustelle.ts`, `client/three/freizeit3d.ts`.

## Tests
Alle offline ohne KI, frische Welt (`Sim.initFresh()`, 50 Einwohner, 20 Häuser), Skript `scratchpad/wohnen/fresh.ts <tage> <seed>`.

**360 Tage, Seed 42 (Endstand des Codes, bis auf die letzte Korrektur „Bauplatz-Limit zählt nur Neubauten“):**
| Tag | Einw. | Kinder < 15 | Häuser | max/Ø Belegung | Plätze | Stufen 1/2/3/4 | Geburten | Tote | fortgezogen (Pers.) | Ø Langeweile | Ø Stimmung |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 50 | 19 | 20 | 6 / 2,5 | 118 | 11/9/0/0 | – | – | – | – | 0,20 |
| 90 | 63 | 21 | 22 | 6 / 2,8 | 142 | 6/16/0/0 | 6 | 2 | 3 | 0,24 | 0,62 |
| 180 | 73 | 27 | 24 | 5 / 3,0 | 155 | 5/18/1/0 | 10 | 2 | 3 | 0,28 | 0,61 |
| 270 | 78 | 30 | 28 | 5 / 2,9 | 182 | 5/21/2/0 | 14 | 3 | 7 | 0,32 | 0,60 |
| 360 | 84 | 35 | 28 | 6 / 3,0 | 197 | 4/19/5/0 | 19 | 3 | 7 | 0,35 | 0,53 |
Gebaut: 8 Fachwerkhäuser neu, 4 Ausbauten zu Stufe 2, 5 zu Stufe 3, 1 Ausbau zu Stufe 4 läuft; 1 Instandsetzung. Zukauf bei fremden Händlern 1 532 Taler (Ziegel/Kalk/Glas fehlten im Lager). 7 Streite wegen Enge (Anfang).
Freizeit-Verteilung (begonnene Aktivitäten): Kinderspiele 12 835, Basteln 4 508, Spaziergang 4 088, Kegeln 3 827, Besuch 3 594, Würfeln 3 562, Angeln 3 176, Erzählabend 2 191, Tanz 1 093, Chor 518, Markttag 353.
Chronik: in den letzten 100 Tagen 7 Freizeit-Einträge (Erzählabend, Würfeln, Kinder, Tanzabend) + 3 Baueinträge – keine Wiederholungsflut.

**Zwei Jahre (720 Tage, Code-Stand vor den letzten kleinen Korrekturen):**
| Tag | Seed 7: Einw. / Häuser / Stufen / Geb. / Tote / fort | Seed 1337: Einw. / Häuser / Stufen / Geb. / Tote / fort |
|---|---|---|
| 180 | 67 / 25 / 7-18-0-0 / 7 / 8 / 2 | 74 / 26 / 11-15-0-0 / 7 / 4 / 1 |
| 360 | 77 / 25 / 7-16-2-0 / 19 / 10 / 6 | 83 / 26 / 10-12-4-0 / 15 / 5 / 2 |
| 540 | 88 / 25 / 5-12-8-0 / 28 / 10 / 7 | 85 / 26 / 8-11-7-0 / 18 / 8 / 2 |
| 720 | 89 / 25 / 5-10-9-1 / 35 / 16 / 7 | 83 (Tag 690) / 26 / 2-14-10-0 / 24 / 10 / 9 |
Höchstbelegung je Haus durchgehend 5–7 (keine Überfüllung), Ø 2,6–3,7. Wachstum flacht bei 80–90 ab (Zuzug endet bei 80; Geburten ~12–17/Jahr, Tote 5–8, Fortzüge); weiter oben bremsen Feld je Kopf (332 Feldfelder: unter 2,6 je Kopf ≈ 128 Einw. starke Bremse, kein Bauland unter 2,5) – erwartetes Gleichgewicht ≈ 100–130, mehr wenn neue Felder gerodet werden.
Langeweile: Ø 0,2–0,35 im ersten Jahr; im zweiten Jahr stieg sie auf ~0,45 (Kinder wurden des Spielens müde) – danach wurde die Neuheitsstrafe für Kinderspiele abgeschwächt (Lauf Seed 42 oben: 0,35 nach einem Jahr).

**Leistung:** frische Welt 0,3–0,5 ms je 2-Minuten-Schritt (50–90 Einw.). Live-Kopie mit 401 Einw.: 2,1–3,9 s je Dorftag ≈ 3–5 ms je Schritt; Anteil Wohnen+Freizeit gemessen ≈ 4,5 % (freizeit.freeTime 147 ms, tick 109 ms, childPlay 63 ms, wohnen.daily 22 ms je 2 Tage; danach Aktivitätenliste je Stunde gecacht). `stats()` ≈ 2 ms bei 401.
**Alter Spielstand (401, Jahr 42):** lädt ohne Fehler, Stufen aus dem Aussehen (5/16/9/0, 215 Plätze), 105 Untermieter im Gasthaus + 45 wartende Haushalte; kein Bauland (Feld/Kopf < 2,5) → nur Abwarten/Fortziehen (≤ 1 Haushalt je 4 Tage), Geburten stark gebremst. Speichern/Neu laden geprüft.
**Mit Jeff (kurzer Direkttest, Kopie, 9 Fragen):** 8 von Jeff beantwortet (Ø 278 ms), 1 Regel. Jeff wählte für Wartende mit 150 Talern dreimal „fortziehen“ → seitdem wird „fortziehen“ nur bei Enge/keinem Bauland/45 Tagen Wartezeit angeboten. Freizeit: Kegeln, Würfeln, Basteln, Spaziergang.
**Server-Test:** Port 8462 mit gespeichertem Testdorf (ohne KI): Baustelle (Fundament + Fachwerk wachsen), Gerüst am Haus im Ausbau, Panels (Stufe, Plätze, fehlende Versorgung, Material x/y, „wartet auf Ziegel, Kalk, Glas“), Personenpanel (Wohnen, Freizeit, Langeweile-Balken) per Screenshot geprüft, keine Konsolenfehler.

## Bekannte Lücken
- Stufe 3/4 hängt am Lager für Ziegel, Kalk, Glas (Wirtschaftsmodul). Fehlen sie, warten Ausbauten 40 Tage und kaufen dann teuer zu (Geld fließt aus Familie/Kasse ab) – ggf. `patience` oder Preise anpassen, sobald die Werkstätten liefern.
- Neue Baustellen schicken einmal `init` (neuer Bauplatz + Weg); Fortschritt und Fertigstellung nur noch über `building`.
- Kapazität wächst schneller als die Bevölkerung (Ausbauten aus Wohlstand) – gewollt als Genre-Effekt; die Obergrenze kommt vom Land (Feld je Kopf), nicht vom Wohnraum.
- Die 720-Tage-Läufe liefen mit dem Stand vor den letzten Korrekturen (Fortzug-Option, Gruppengröße ≤ 9, Kinder-Neuheit, Bauplatz-Limit nur für Neubauten); der 360-Tage-Lauf Seed 42 bis auf das Bauplatz-Limit mit dem Endstand.
- Freizeit-Props nur für Kegeln, Tanz und Kinderspiele; Erzählabend, Würfeln und Chor finden drinnen statt (sichtbar am Gang ins Wirtshaus/in die Kirche und im Panel).
- Kein persona-Eintrag für Langeweile/Wohnen (Jeff sieht sie nur über den Fragetext).
