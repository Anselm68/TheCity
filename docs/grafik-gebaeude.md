# Grafik: Gebäude

Überarbeitung aller Gebäude (Häuser, öffentliche Gebäude, Werkstätten, Baustellen): handgemachter Look mit echten Materialien, mehr Details, weniger Draw Calls.

## Was sich geändert hat

**Materialsystem (`client/three/models/surface.ts`, `kit.ts`)**
- Ein gemeinsames Material („surface“) für alle undurchsichtigen Gebäudeteile. Albedo und Normal Maps liegen in zwei Texture-Arrays (je eine Ebene pro Oberfläche: Putz, Lehm, Balken, Bretter, Ziegeldach, Schiefer, Reet, Schindeln, Bruchstein, Sandstein, Backstein, Laub, Schnee, „flach“ für Farbe und Metall). Ebene, Rauheit, Metallanteil und Normal-Stärke kommen pro Vertex (`aSurf`). Ein Gebäude besteht damit aus etwa 3–5 Meshes (Körper, Fern-Details, Glas, ggf. Glut, Stoff, Wasser), und alle Gebäude teilen sich ein Shader-Programm.
- Fensterglas mit eigenem Shader: tagsüber eine gemalte Himmelsspiegelung (Verlauf, Fresnel, schräge Glanzstreifen), nachts warmes Licht von innen. Jedes Fenster geht bei einer eigenen Dunkelheitsstufe an, hat einen eigenen Farbton und flackert leicht. Bei der Kirche: Bleiglasfenster mit bunten Feldern, die nachts leuchten.
- Fern-Details (Sprossen, Läden-Leisten, Blumenkästen, Zaunlatten, Dachrinnen, Firstziegel, Holznägel, Balkongeländer …) liegen in einem eigenen Mesh hinter einem `THREE.LOD` und verschwinden je nach Qualität ab 22 / 32 / 42 Einheiten Abstand.
- Abgefaste Kanten: `box(…, r)` erzeugt jetzt eine gefaste Box (44 Dreiecke) statt einer RoundedBox. Bei „mittel“ und „niedrig“ werden sehr kleine Fasen weggelassen. Die Größe der Texture-Arrays richtet sich nach der Qualität (Albedo 256/512/1024, Normal Maps 256/512/512).
- Dachflächen bekommen eigene UVs pro Dachfläche (auch bei Walm- und Krüppelwalmdächern): Die Ziegelreihen hängen auf jeder Fläche richtig herum.

**Texturen (`tools/gen-buildings.py`, FLUX.2 klein über ComfyUI)**
- Neu: `brick`, `ashlar`, `loam`, `roof_shingle`. Neu erzeugt: `plaster`, `timber_frame`, `wood_planks`, `roof_tiles`, `roof_slate`, `roof_thatch`, `stone_wall`. Zu jeder Textur gibt es eine Normal Map `<name>_n.jpg` (512², aus dem Höhenfeld der Helligkeit, nahtlos). Die alten Dateien liegen als Sicherung in `scratchpad/gebaeude/tex-backup`.

**Häuser nach Stufe (`models/house.ts`)** – Farben, Dachform, Anbauten, Garten, Zunftzeichen, Trauer- und Festschmuck sowie der Zustand bleiben pro Haus erhalten. Die bisherige Zufallsfolge ist unverändert, neue Entscheidungen nutzen einen zweiten Seed.
- **1 Hütte:** niedrige Lehmwände zwischen rohen Rundholzpfosten, dickes Reetdach mit gerollter Traufe (manchmal Schindeln), gekreuzte Giebelbretter, Brettergiebel, kleine Fenster mit Brettläden, Holzstapel an der Seite.
- **2 Fachwerkhaus:** Fachwerk (Mann, Andreaskreuz, dicht) mit Kopfstreben, Riegeln über den Fenstern und Holznägeln; Ausfachung in Putz oder Backstein; Erker auf Konsolen; Ortgangbretter und Traufbrett; manchmal Dachrinnen.
- **3 Bürgerhaus:** zweistöckig. Erdgeschoss aus Sandstein, Backstein oder Putz mit Eckquadern, Gurtgesims, Kniestock und Traufgesims. Fenster mit Faschen, Verdachung und Schlussstein. Rundbogentür mit zwei Stufen, Oberlicht, oft Vordach und Laterne. Dachgauben, Dachrinnen mit Fallrohr, Erker oder Holzbalkon.
- **4 Stadthaus:** dreistöckig mit zwei Haustüren (dazu manchmal eine Hintertür), schmiedeeisernem Balkon mit Blumentöpfen und Fenstertüren, bis zu 3 Gauben, 3 Kaminen, Eckquadern auch an den Obergeschossen; Obergeschosse teils aus Backstein.
- Überall: Fenster mit zurückgesetztem Glas und Laibung, Rahmen, Sohlbank (Stein oder Holz), Sturz, Sprossen und Brettläden mit Leisten und Ausschnitt. Türen mit Füllungen, Beschlägen und Stufen. Kamine mit Kragen, Abdeckplatte und Tonaufsatz. Firstziegel einzeln. Staketenzaun mit spitzen Latten, Flechtzaun, Steinmauer mit Abdeckung. Sträucher und Blumen an der Hausfront.

**Öffentliche Gebäude (`models/kinds.ts`)**
- **Kirche:** Sockel aus Sandstein, Strebepfeiler, Bleiglas in Schiff, Apsis (3 Fenster) und Turm, Rosette, Rundbogenportal mit Doppeltür und drei Stufen. Glockenstube mit Schallläden, Zifferblätter mit Stundenstrichen und goldenen Zeigern, Turmgesimse, Giebelkranz am Helm, goldene Kugel mit Kreuz.
- **Gasthaus:** Biergarten mit zwei Masten und einer durchhängenden Lichterkette (leuchtet nachts) sowie Kübelbäumen.
- **Schmiede:** Glutbett aus einzelnen Kohlen, Blasebalg und Zange. Das gemeinsame Glut-Material flackert wie Feuer; das gilt auch für Backofen, Brennöfen und Glashütte. Die Funken in `smithy3d.ts` sind unverändert geblieben.
- **Baustelle (`models/baustelle.ts`):** Die Wände entstehen im Material der Zielstufe (Lehm, Putz, Sandstein, Backstein), das Dach in Reet, Ziegel oder Schiefer; ein Stadthaus wächst auf 3 Geschosse.
- Mühle (Wasserrad dreht sich), Schule, Brunnen, Markt, Friedhof, Werkstätten und Produktionsstätten profitieren automatisch vom neuen Materialsystem (Texturen, Normal Maps, Fasen, Fenster, Türen, Dachkanten). Ihre Geometrie ist sonst unverändert.

## Dateien
`client/three/buildings.ts` (Kit-Seed pro Gebäude, Glas-Zeit), `client/three/models/{kit,surface (neu),parts,house,kinds,baustelle}.ts`, `client/assets/tex/{brick,ashlar,loam,roof_shingle}.jpg` (neu), neu erzeugt: `roof_tiles`, `roof_slate`, `roof_thatch`, `plaster`, `timber_frame`, `wood_planks`, `stone_wall` (jeweils mit `*_n.jpg`), `manifest.json` (nur meine Einträge ergänzt), `tools/gen-buildings.py`.
Keine Eingriffe in Dateien anderer Bereiche, keine Hook-Zeilen nötig.

## Leistung
- Labor (8 Häuser, alle Stufen): vorher 137 Draw Calls bei 81 000 Dreiecken; nachher 36 Draw Calls bei etwa 140 000–170 000 Dreiecken („hoch“, mehr Details). Pro Haus sind das 4–15 000 Dreiecke im Körper und 2–5 000 in den Fern-Details.
- **LOD-Nachbesserung (nach Hinweis Welt-Agent):** Kleine Oberflächenteile (größte Ausdehnung < 0,3, z. B. Eckquader, Sohlbänke, Rahmen, Riegel) kommen automatisch in eine eigene LOD-Stufe „mid“ (weg ab 30 / 45 / 90 Einheiten bei niedrig / mittel / hoch). Fern-Details verschwinden jetzt ab 16 / 24 / 42. Details werfen keine Schatten mehr, die mid-Teile nur bei „hoch“. Gemessen im Spiel (sichtbare Gebäude-Dreiecke, „mittel“): Kamera nah 191 000 statt 298 000, Kamera weit 80 000. Ganze Szene „mittel“: 1,14 Mio. Dreiecke, 690 Draw Calls (vorher 4,1 Mio. inklusive Schatten). Bei der Messung gab es keine 404-Fehler: `foliage_n`/`snow_n` stehen in `NO_NORMAL` und werden nicht geladen.
- Messung vor der LOD-Nachbesserung, im Spiel (entwickeltes Dorf, Jahr 3, ~50 Gebäude): 229 Gebäude-Meshes; die Gebäude-Geometrie hat 298 000 Dreiecke bei „mittel“ und 510 000 bei „hoch“. Davon fallen die Fern-Details aus der Distanz weg; Schatten verdoppeln den Wert. Die ganze Szene liegt bei 927 Draw Calls und 4,1 Mio. Dreiecken („mittel“), den größten Teil machen andere Systeme (Gras, Vegetation) aus. Die FPS in headless Chromium auf der Spark sind nicht aussagekräftig.

## Screenshots (`/tmp/claude-1001/s/436387090875/scratchpad/gebaeude/shots/`)
- Vorher: `before_overview.png`, `before_plaza.png`, `before_lab_tiers.png`, `before_lab_tiers_night.png`
- Nachher, Labor: `t3a.png`/`t4a.png` (Hütte, Fachwerk), `t4b.png` (Bürger- und Stadthaus), `t2.png`, `t5c.png` (alle Stufen, Varianten mit Trauerflor, Kranz, Anbau, Gerüst), `t5n.png` (Nacht), `l_church.png`, `l_church_n.png`, `l_mill.png`, `l_ws.png`, `l_work2.png` (Werkstätten und Baustellen), `l_public.png`, `l_work.png`
- Nachher, Spiel: `a_plaza.png`, `a_houses.png`, `a_tiers_fx.png`, `a_mill.png`, `a_smithy.png`, `a_evening.png`, `a_night.png`, `a_night_fx.png` (Fensterlicht und Lichterkette mit Bloom), `a_winter.png`, `a_over_fx.png`

## Bekannte Lücken
- Ziegelrelief nur über die Normal Map, nicht als echte Geometrie. Der Gebäudekörper selbst hat kein vereinfachtes Fern-Modell (kein Ersatzdach); in der Ferne fallen nur die mid- und Detail-Teile weg.
- Werkstätten (Ziegelei, Kalkbrennerei, Glashütte, Grube, Köhlerei, Rennofen), Markt, Schule, Brunnen und Friedhof wurden nur über Materialien und Teile aufgewertet, nicht neu modelliert.
- Das offene Schmiedefeuer liegt unter dem Dach und ist von oben kaum zu sehen. Am Mühlrad fehlen noch Spritzwasser und Gischt.
- Die `timber_frame`-Textur zeigt noch leichte Bretterfugen.
