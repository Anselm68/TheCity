# Häuser: individuelle Häuser & Renovierungen durch die Bewohner

Module: `server/houses.ts` (Klasse `Houses`, `sim.houses`), `client/three/models/house.ts` (3D-Haus), `client/houses.ts` (Panel „Hausgeschichte“).

## Individuelle Häuser (Client)
Jedes Wohnhaus wird deterministisch aus `b.id + b.name` (Seed) und der Wohlstandsklasse `look.tier` (0 arm … 3 wohlhabend) gebaut:
- **Dachform**: Satteldach, Walmdach, Krüppelwalm, Schleppdach (mit Anbau hinten), gewichtet nach Wohlstand (arm: Sattel/Schlepp, reich: Walm/Krüppelwalm). Dächer sind ein eigener, geschlossener Dachkörper (wenige Dreiecke) mit Schnee-Variante.
- **Material**: Stroh/Reet (tier 0), Ziegel in 6 Rot-/Brauntönen, Schiefer (oft bei tier 3). Ein Ziegeldach-Umbau ersetzt das Stroh.
- **Wände**: Fachwerk-Muster „Mann“, Andreaskreuz, dicht gestellte Ständer, oder Putz (Lehm, Kalk, farbiger Putz); Steinerdgeschoss bei Wohlhabenden; dunkelrotes/blaues Fachwerk bei Reichen.
- 1–2 Stockwerke (teils mit Vorkragung), Gauben (tier ≥ 1), Schornsteinposition (links/rechts/Mitte/zwei), Fensterzahl je Seite, Türfarbe, Läden (Farbe wechselt mit jedem Anstrich).
- **Anbauten** (aus `look.annex`): Schuppen und Stall mit Pultdach, gemauerter Anbau mit eigenem Satteldach (an den Seiten), Holzstoß an der Rückwand, Backofen im Hof (mit Rauch).
- **Hof**: Zaun (Staketen, Flechtzaun, Steinmäuerchen), Bank, Fass, Gemüsegarten, Blumenbeet, Obstbaum, eigener Brunnen; die Teile liegen auf der Geländehöhe.
- **Zustand** `look.condition` 0..1: Putz, Fachwerk, Läden und Dach werden grauer/dunkler, ab ~0,6 Moos auf dem Dach, unter 0,42 hängt ein Fensterladen schief, unter 0,38 fehlen Ziegel.
- **Schmuck**: Zunftzeichen am Ausleger (Hufeisen, Brezel, Wirtshausschild, Kräuterbund, Spindel, Geweih, Mühlrad, Waage, gekreuzte Äxte, Buch), Trauerflor (schwarze Bänder über der Tür, Flor über den Fenstern), Hochzeits-/Taufkranz, Girlanden mit Wimpeln, Leiter und Eimer während Bauarbeiten (`look.work`).

**Dreiecke** (Geometrie aller Gebäude, gemessen mit `scratchpad/haeuser/tris.ts`, ohne Schnee):
| | Häuser gesamt | Ø je Haus | Meshes Häuser |
|---|---|---|---|
| vorher (alte Häuser, 22) | 150 780 | 6 854 | 242 |
| neu, Live-Stand ohne Änderungen (22) | 106 372 | 4 835 | 252 |
| neu, nach 120 Tagen Renovierungen (23) | 122 300 | 5 317 | 270 |
| neu, Extremfall (jedes Haus mit allem) | 207 174 | 9 008 | 322 |
Alle Teile laufen über das bestehende `Kit` (je Material ein Mesh, gemeinsame Materialien, keine neuen Materialien).

## Renovierungen (Server, `server/houses.ts`)
- Jedes Haus bekommt beim Laden einen `look` (alte Spielstände: Wohlstand aus dem Haushaltsvermögen, Baujahr für `bL*`-Häuser aus dem Richtfest-Eintrag der Chronik, Anfangszustand 0,3–1).
- **Verfall** täglich 0,0011 (≈ 0,4/Jahr), ×1,5 arm (<60 Taler), ×1,4 nur Alte, ×1,3 bedrückt, ×2,2 leer, ×1,4 Winter, ×2 Unwetter, Stein ×0,8, Stroh ×1,15. Bei 0,5 und 0,3 Chronik („Moos …“, „verfällt zusehends“).
- **Entscheidung** alle 20–34 Tage je Haushalt (der wohlhabendste Erwachsene): Jeff über `AIBrain.chooseLater` (eigenes `lifeBudget`, nur bis Tempo 60), sonst Regel. Optionen je nach Lage und Geld (Rücklage 25 Taler): Ausbessern (6–36 T), Anstrich (12), Blumenkästen (5), Zunftzeichen (15 + 1 Eisen), Holzstoß (6) → Schuppen (40) → Backofen (35) → Stall (65) → Anbau (110), zweites Stockwerk (170), Ziegeldach statt Stroh (80), Hof (Garten/Obstbaum/Beet/Bank 4, Brunnen 45), oder nichts. Regel: „nichts“ Gewicht 3 (×2 bedrückt, ×1,6 nur Alte); unter Zustand 0,5 erst ausbessern.
- **Bauarbeiten** dauern 1–5 Tage; am Spätnachmittag (15–18:30 Uhr) wird ein freier Erwachsener des Haushalts sichtbar zum Haus geschickt („streicht die Fensterläden“, „zimmert am neuen Stockwerk“ …).
- **Geld/Material**: Der Haushalt zahlt; 35 % gehen an einen Holzfäller, ein Teil an den Schmied. Nägel/Eisen kommen aus `sim.smithy.take("naegel"|"eisen", n)` (Ausbesserung 30, Schuppen 40, Stall 60, Anbau 90, Stockwerk 120, Ziegeldach 60 Nägel), sonst kosten sie 0,1 Taler je Nagel zusätzlich.
- **Schmuck auf Zeit**: Trauerflor 21–35 Tage nach einem Todesfall im Haushalt, Hochzeitskranz 10 Tage, Taufkranz 12 Tage, Girlanden 3 Tage an Festen (erkannt am Chronikeintrag eines Festes, Wahrscheinlichkeit nach Stimmung und Wohlstand).
- **Nachbarn** (bis 3 Häuser im Umkreis von 8 Feldern) reagieren auf Nennenswertes: Neid (ärmer, stur, wenig Gewissen → Ärger, Beziehung −, `life.envy` +, gelegentlich Chronik „tuschelt über das herausgeputzte Haus“) oder Bewunderung (Freude, Beziehung +; die Hälfte will nachziehen → nächste Entscheidung früher und mit Druck).
- **Chronik** nur über `story()`: Kategorien `haus:` (nur Nennenswertes, höchstens alle 4 Tage), `trauerflor:`, `hauskranz:`, `verfall:`, `hausneid:`, `girlanden`. Alles landet im Logbuch des Hauses (`look.log`, letzte 8). Der Dorfbote greift die Einträge wie alle Chronikeinträge auf (keine Sonderbehandlung).

### Tuning (offline, 120 Tage ab Live-Stand, ohne KI, 2 Seeds)
| | Seed 1 | Seed 2 |
|---|---|---|
| Entscheidungen / davon „nichts“ | 113 / 59 | 118 / 68 |
| fertige Arbeiten | 53 (Ausbessern 11, Anbau 13, Anstrich 8, Hof 7, Zeichen 6, Blumen 5, Dach 2, Stockwerk 1) | 48 |
| ausgegeben | 1 036 Taler | 1 101 Taler |
| Ø Zustand Start → Ende | 0,72 → 0,83 | 0,72 → 0,80 |
| Neid / Bewunderung (vor letzter Abschwächung) | 44 / 38 | 37 / 39 |
| `houseLook`-Nachrichten | 292 | 311 |
Danach wurde Neid abgeschwächt (Basis 0,25 statt 0,35) und die Chronik auf Nennenswertes mit 4 Tagen Abstand begrenzt.

## Protokoll & Live-Aktualisierung
- `Building.look?: HouseLook` (additiv; wird mit den Gebäuden gespeichert und im `init` verschickt).
- Neue Nachricht `{ type: "houseLook"; id; look }`: Der Client ersetzt nur dieses eine Hausmodell (`World3D.rebuildBuilding`) und aktualisiert das Panel. Kein neues `init`.
- `SaveState.houses?` (Entscheidungstermine, laufende Arbeiten, Zähler). Alte Spielstände laden ohne beides.

## Hook-Zeilen in gemeinsamen Dateien (alle mit `[Häuser]` markiert)
- `server/sim.ts`: Import; `SaveState.houses?`; Feld `houses`; `houses.onMarry` in `marry`; `houses.step()` in `step`; `houses.daily()` in `daily`; `houses.onBirth` in `birth`; `houses.onDeath` in `die`; `houses.save()`/`houses.load()`.
- `shared/protocol.ts`: `Building.look?`, `HouseLook`, Nachricht `houseLook`.
- `client/three/buildings.ts`: Häuser über `buildHouse` (mit Geländehöhe `gy`), Rest unverändert über `buildKind`.
- `client/three/scene.ts`: Methode `rebuildBuilding(b)`.
- `client/main3d.ts`: `case "houseLook"`.
- `client/ui3d.ts`: Import `houseHtml`, eine Zeile in `updateBuildingPanel`; `client/index3d.html`: `<div id="bHouse">`; `client/style3d.css`: Block `#bHouse`.

## Schnittstelle zur Schmiede
Abgestimmt mit `docs/schmiede.md`: `sim.smithy.take("naegel", n)` / `take("eisen", 1)` (Eisen nur, wenn `have("eisen") >= 4`). Alles defensiv mit `?.` und try/catch; fehlt die Schmiede, wird in Talern bezahlt.

## Bekannte Lücken
- Brennt ein Haus, während es neu gebaut wird, hält `drama3d` noch Verweise auf die alten Meshes (harmlos; während Brand/Ruine schickt `houses.ts` keine Änderungen).
- Hängende Zunftzeichen stehen quer zur Wand und sind von vorn nur als Kante zu sehen (wie echte Ausleger), von schräg gut.
- Anbauten können auf einer Seite um bis zu 0,4 Felder über das Grundstück ragen (zwischen Häusern liegt immer mindestens 1 Feld).
- Die Wohlstandsklasse (tier) wird nur beim ersten Laden festgelegt; Reichtum ändert den Grundstil später nicht, nur Umbauten.
- Trauer-Chronikeintrag kann am Todestag am Tageslimit von `story()` scheitern (Flor erscheint trotzdem).
- Mit Jeff getestet: Live-Kopie auf Port 8441 (KI an, ohne Fehler) und ein Direkttest (22 fällige Haushalte auf einmal): 6 Jeff-Fragen, alle beantwortet (Ø 244 ms), 4× Arbeit, 2× „nichts“; der Rest fiel wegen des `lifeBudget` (Burst 6) auf die Regel zurück. Im Normalbetrieb sind die Termine über 20–34 Tage verteilt.
