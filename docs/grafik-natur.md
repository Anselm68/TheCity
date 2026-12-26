# Grafik: Natur & Dorf-Kleinkram ([Natur])

Ziel: Wald, Fluss und Dorf wirken üppig und bewohnt – im gemalten Miniatur-Diorama-Stil.

## Was sich geändert hat

### Bäume (`client/three/props.ts`, komplett neu)
- **Arten**: `tree_oak` → Eiche / Buche / Birke (deterministisch nach Position), nahe am Wasser → Weide;
  `tree_pine` → Fichte / Kiefer. Zusätzlich **Obstbäume** (Apfel/Birne/Kirsche) in Gärten und kleinen
  Obstwiesen bei Häusern, Höfen, Wirtshaus und Mühle, und **Weiden** am Flussufer.
- **Kronen**: wenige klumpige Kernvolumen + viele alpha-getestete **Blattkarten** mit FLUX-gemalten
  Blatt-Texturen (fast graustufig, Farbe kommt pro Baum und Jahreszeit über die Instanzfarbe).
  Sphärische „Volumen“-Normalen (kein Umklappen auf Rückseiten) geben die weiche, gemalte Krone.
  Kernvolumen sind über `uv + 100` als „solid“ markiert (Shader setzt Alpha = 1) – keine Löcher.
- **Mip-Kette mit Coverage-Erhalt**: beim Laden wird pro Mip-Stufe Alpha so skaliert, dass die Deckung
  gleich bleibt – Kronen dünnen beim Herauszoomen nicht aus.
- **Stämme & Äste**: gebogene Stämme mit Wurzelanlauf, Hauptäste zu den Kronenlappen, Nebenäste, Zweige
  (Winter-Silhouette). Eigene Rinden: Birke (weiß), Kiefer (rotbraun), sonst die gemeinsame Rinde.
- **Jahreszeiten**: Frühling hellgrün + Obstblüte weiß/rosa, Sommer satt, Herbst Rot/Orange/Gelb je Art
  (einige Bäume schon kahl), Obst im Spätsommer/Herbst, Winter kahle Laubbäume. Schnee per Shader auf
  allen nach oben zeigenden Flächen (Äste, Nadeln, Steine, Büsche) – `uSnow`.
- **Wind**: höhengewichtetes Schwanken je Instanz + leichtes Blattflattern (Vertex-Shader).
- Fichte: Kegelkern + Quirle hängender Nadelzweig-Karten; Kiefer: hoher roter Stamm, flache Nadelbüschel oben.

### Natur am Boden (aus der Karte, `natureExtras()` in props.ts, deterministisch)
- Waldboden: Farne, Pilzgruppen (Sommer/Herbst), umgestürzte bemooste Stämme mit Baumpilzen,
  bemooste Findlinge; Waldrand: dichter Busch-Saum.
- Ufer: Schilf und Rohrkolben (jahreszeitlich gefärbt/abgeknickt im Winter), Weiden.
- Wiesen: zusätzliche Wildblumen-Tupfer, einzelne Steine; Felsen: Findlinge, Geröll.
- Steine mit Moos-Oberseite, Baumstümpfe mit Jahresringen, Wurzeln, Moos.

### Dorf-Kleinkram (`client/three/village-detail.ts`, ergänzt)
- Häuser: Blumenbeete links/rechts der Tür, Blumentöpfe, Bank an der Tür, Brennholzstapel an der
  Seitenwand (mit Schnee im Winter), umzäunte Hintergärten (Lattenzaun oder Flechtzaun) mit
  Gemüsebeet oder Bienenkörben; Obstbäume darin kommen aus props.ts (`blocked`-Kacheln werden respektiert).
- Höfe: abgestellter Heuwagen, Bienenkörbe, Hackklotz, Wassertrog an der Weide, Flechtzaun ums Gemüsebeet.
- Mühle/Holzfäller: Karren mit Säcken bzw. Stämmen; Hackklotz beim Holzfäller.
- Felder: Vogelscheuchen (eine je Feldgebiet), Trockenmauern statt Lattenzaun an manchen Feldrändern.
- Laternen an Wirtshaus, Kirche, Schule, Mühle, Bäckerei, Schmiede (leuchten nachts, wie die Straßenlaternen).

### Freizeit & Drama
- `freizeit3d.ts`: Kegelbahn mit Bohlenrand, gedrechselten Kegeln, Kugelablage, Spielerbank mit Krug;
  Tanzbaum mit Kranz, Blumen, flatternden Bändern, Wimpelkette, Musikantenbank mit Trommel/Geige/Fass;
  Kinder: Himmel-und-Hölle mit Kreide, Murmeln, Reifen mit Stock, Holzpferdchen, Springseil (animiert).
  Statische Teile je Gruppe zu einem vertex-gefärbten Mesh zusammengefasst.
- `drama3d.ts`: runde Wölfe (Kapseln, Halskrause, Schnauze, gelbe Augen, wedelnder Schwanz);
  Feuer mit heißem Kern in orangen Zungen (additiv) und aufsteigender Rauchsäule.

## Leistung & Qualitätsstufen
- Alles instanziert (props.ts: Instanced pro 24×24-Chunk und Art/Variante), Kleinkram in wenigen
  zusammengeführten Meshes je Chunk/Saison-Ebene (village-detail.ts).
- Nah/Fern-LOD pro Chunk: fern nur Kernvolumen (Laubbaum ~100–180 Dreiecke) und einfacher Stamm;
  Unterholz, Pilze, Schilf, Blumen, Stämme nur nah. In fernen Chunks werden Büsche/Findlinge ausgedünnt.
- `quality` (quality.ts): **hoch** = volle Karten, Unterholz, 3 Eichen-Varianten, Nah-Radius 30;
  **mittel** = 60 % Karten/Unterholz, Nah-Radius 18, kein Schatten für Büsche/Findlinge/Stämme/Kleinkram;
  **niedrig** = keine Blattkarten (nur Kernvolumen), kein Unterholz, kleine Steine/Stümpfe fern ausgeblendet,
  weniger Blumen.
- Kleine Dinge (Steine, Stümpfe, Blumen, Farne, Pilze, Schilf) werfen keine Schatten; Kleinkram-Ebene
  in village-detail nur bei „hoch“.
- Messwerte: siehe unten.

## Neue Assets / Werkzeuge
- `tools/gen-natur.py`: FLUX.2-klein über ComfyUI → `client/assets/tex/leaves_broad|leaves_needle|leaves_willow|leaves_birch.png`
  (512², RGBA, Weiß-Key, fast graustufig, transparente Bereiche mit Blattfarbe aufgefüllt),
  `bark_birch.jpg`, `bark_pine.jpg` (nahtlos). Rohbilder in `data/tex-raw-natur/`. Einträge in manifest.json.
- `tools/shot-natur.ts`: Screenshot-Satz + Messung (Draw Calls, Dreiecke, eigener Anteil props-/detail-).

## Haken in fremden Dateien
- `client/three/scene.ts` (1 Zeile, markiert `// [Natur]`): `createProps(map.props, this.ctx, { map, buildings })`.

## Bekannte Lücken
- Blattkarten-Schatten ohne Wind-Versatz (Schatten bewegen sich nicht mit).
- Freizeit-Requisiten nur sichtbar, wenn eine Zusammenkunft läuft (Spiel pausiert → kein Screenshot davon).
- Gefällte Bäume: nur die vorhandenen `stump`-Props der Karte; keine Live-Umwandlung Baum → Stumpf.
- FPS-Werte aus Headless-Chromium auf geteilter GPU sind nur grob vergleichbar.

## Messwerte (Headless-Chromium, geteilte GPU – FPS nur grob; Dreiecke = renderer.info inkl. Schattenpass)
Vorher (alte props.ts, Wald-Kamera `cam=14,50,10,30`): 244 Calls, 2,79 Mio. Dreiecke, 7,6 fps.
Frühling-Ansicht vorher: 623 Calls / 3,25 Mio.; nachher (hoch, ähnliche Ansicht): 515 Calls / 3,24 Mio.

| Ansicht | hoch | mittel | niedrig |
|---|---|---|---|
| Übersicht (`cam=28,26,30`) | 862 Calls · 3,21 Mio · 11,7 fps | 646 · 0,95 Mio · 27 fps | 271 · 0,63 Mio · 12 fps |
| Wald (`cam=14,50,10`) | 387 · 2,57 Mio · 8,8 fps | 222 · 1,05 Mio · 13 fps | 239 · 0,63 Mio · 17 fps |
| Dorf (`cam=30,28,14`) | 539 · 3,04 Mio · 9,5 fps | 277 · 1,23 Mio · 16 fps | 203 · 0,56 Mio · 16 fps |

„mittel“ bleibt damit unter dem 1,5-Mio-Budget. Screenshots: `/tmp/claude-1001/s/436387090875/scratchpad/natur/shots/`
(`before_*` = vorher, `c1_*`/`c2_*`/`g*_*`/`h_mittel_*` = nachher).
