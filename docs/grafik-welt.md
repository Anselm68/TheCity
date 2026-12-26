# Grafik: Welt & Licht

Bereich „Welt“: Boden, Wasser, Himmel, Licht, Nachbearbeitung, Kamera und die globale Grafikqualität. Nur Client-Code und Texturen. Server, Protokoll und Spielstand sind unverändert.

## Grafikqualität (`client/three/quality.ts`)
- `export type Quality = "niedrig" | "mittel" | "hoch"` und `export let quality`. Der Wert kommt aus `localStorage["thecity.grafik"]`. Ohne gespeicherten Wert wird er automatisch gewählt: Software-Renderer und Mobil-GPUs bekommen „niedrig“, NVIDIA/AMD/Apple M2+ bekommen „hoch“ (bei devicePixelRatio > 2 „mittel“), alles andere „mittel“.
- `Q(niedrig, mittel, hoch)` wählt einen Wert je Stufe. `setQuality(q)` speichert und lädt die Seite neu.
- URL-Parameter `?q=niedrig|mittel|hoch` überschreibt die Stufe für Tests, ohne sie zu speichern.
- In der Kopfleiste gibt es eine Auswahl „Grafik: niedrig/mittel/hoch“ (`mountQualitySelector`, steht vor „Übersicht“).

| | niedrig | mittel | hoch |
|---|---|---|---|
| Pixel-Ratio max. | 1 | 1,5 | 2 |
| Kantenglättung | FXAA | MSAA 4× | MSAA 4× |
| Umgebungsverdeckung (GTAO) | aus | halbe Auflösung, 8 Samples | volle Auflösung, 16 Samples |
| Bloom | aus | an | an |
| Schattenkarte | 1024, PCF | 2048, PCF | 4096, PCF |
| Schattenreichweite (× Kameradistanz) | 0,9 | 1,25 | 2,4 |
| Schattenkarte bei ruhender Kamera neu zeichnen | jedes 3. Bild | jedes 2. Bild | jedes Bild |
| Boden-Splatting | 1 Sample, ohne Normalen | stochastisch, mit Normalen | wie mittel, Albedo in 1024² |
| Gras-Büschel | aus | Abstand 0,15, Radius 11 | Abstand 0,11, Radius 15 |
| Wasser: Wolkenspiegelung, Glitzern | aus | an | an |
| Schneeflocken | 1500 | 3000 | 5000 |

## Was sich geändert hat
**Boden (`terrain3d.ts`, `texlib.ts`)**
- Aus den FLUX-Albedos werden beim Laden Normalen- und Höhenkarten berechnet (`terrainArrays`: Luminanz, leichter Weichzeichner, Sobel, eigene Bump-Stärke je Schicht). Die Detailnormalen neigen die Bodennormale (auf Gras schwächer). Dadurch fangen Kopfsteinpflaster, Ackerschollen, Kiesel und Fels Licht und Schatten.
- Gegen sichtbare Kachelwiederholung wird je Schicht eine zweite, gedrehte und verschobene Probe über Makro-Rauschen eingemischt, gewichtet nach Höhe. Dazu kommen großflächige Farbvariationen (sattere bzw. trockenere Flecken).
- Schichtübergänge werden nach Höhe gemischt (Steine und Schollen setzen sich zuerst durch).
- Steile Hänge zeigen Fels triplanar, also ohne Verzerrung an Kanten.
- Flussufer: Kiesel- und Sandband an der Wasserlinie. Direkt am Wasser ist der Boden nass, dunkler und glänzender. Dafür gibt es das neue Vertex-Attribut `aShore` (Höhe über dem Wasser, Abstand zum Wasser).
- Wege: weiche, ausgetretene Ränder, dazu Grasbüschel, die in Weg- und Platzränder hineinwachsen, und ein trockenerer Saum.
- Felder: Der Boden unter den Feldfrüchten folgt jetzt dem Feldzustand aus `EconomyView.fields`, über `TerrainData.setFields`, das von `World3D.setFields` neben `props.setFields` aufgerufen wird. Zustände: brach/ruhend grasig, gepflügt dunkel und feucht, gesät mit grünem Hauch, grün/hoch mit Reihen, reif golden, Gemüse dunkelgrün, faulend graubraun, Stoppeln. Die Einfärbung der Ähren durch den Wirtschafts-Agenten (`props.ts`) bleibt unverändert. Ohne Feldzustände gilt weiter die Jahreszeit (`uWheat`).
- Neue bzw. ersetzte FLUX-Texturen: `field_soil` (vorher holzartige Streifen, jetzt Ackerschollen), `field_stubble` (neue Schicht), `rock` (natürlicher Fels statt Plattenmuster) und `riverbed` (Kiesel mit Schlick). Erzeugt mit `tools/gen-welt.py`, das die Pipeline aus `gen-textures.py` wiederverwendet; `--stage DIR` schreibt zur Prüfung in einen eigenen Ordner. Die alten Dateien liegen in `scratchpad/welt/texorig/`.

**Gras (`grass.ts`, neu)**: GPU-Grasbüschel mit einem Draw Call und ohne CPU-Arbeit pro Bild. Ein Gitter aus Instanzen folgt der Kamera. Jede Instanz entscheidet im Vertex-Shader selbst, ob sie wächst: nach Bodentyp, Wegen, Platz, Gebäuden (Maske), Ufer, Hangneigung, unerkundetem Land, Schnee und Büschelrauschen. Das Gras wiegt sich in Böen, hat jahreszeitliche Farben (`uVegTint`), bekommt Lambert-Licht mit Schatten, Nebel und Wolkenschatten und blendet beim Herauszoomen aus (Kameradistanz 20–30). Der Teich aus `village-detail` wird ausgespart.

**Wasser (`water.ts`)**: Wellen fließen flussabwärts (Fließrichtung aus dem Gefälle des Wasserspiegels, Flow-Map-Technik mit zwei Phasen). Die Farbe hängt von der Tiefe ab: klare Flachwasserzone über dem Flussbett, tiefes Blaugrün in der Mitte. Dazu kommen Fresnel-Spiegelung von Himmelsverlauf und ziehenden Wolken ohne zusätzlichen Renderpass, Sonnenreflexe, Glitzern im Sonnenwinkel, Wolkenschatten, animierter Uferschaum in Bändern und Mondlicht. Das Eis im Winter bleibt erhalten.

**Himmel & Atmosphäre (`sky.ts`)**
- Neue Lichtkeyframes: Sonnenuntergangsglühen, goldene Stunde (Sonne tiefer und wärmer, lange Schatten), blaue Stunde (lavendelfarbener Horizont), helleres, bläuliches Mondlicht. Die Nacht ist stimmungsvoll, bleibt aber lesbar.
- **Wolkenschatten** auf allem: Eine Funktion wird global in `ShaderChunk.lights_fragment_begin` eingehängt und dämpft das direkte Sonnenlicht. Die Uniform `weltCloud` ist in `ShaderLib.standard/physical/lambert/phong/toon` ein gemeinsames Objekt, das per Referenz geteilt wird. Dadurch wandern die Schatten über Boden, Häuser und Bäume, und es braucht dafür keinen Code in anderen Dateien. Eigene ShaderMaterials sind nicht betroffen, weil die Uniform dort 0 ist und damit wirkungslos.
- Hintergrund: Verlauf mit Sonnen- bzw. Mondschein, gemalten Wolkenschleiern, funkelnden Sternen und Mond.
- Schatten: Die Schattenkamera wird eng um den sichtbaren Boden gelegt (Lichtraum-Hülle der Sichtpyramide, auf Texel eingerastet, Reichweite je Stufe begrenzt). PCF statt VSM, denn VSM zeichnet auch alle Schatten*empfänger* in die Schattenkarte. Das spart in der Übersicht etwa 180 Draw Calls und 0,35 M Dreiecke pro Bild.
- Wetter: Ein Sturm (Gott-Ereignis) bringt Regen, im Winter Schnee. Zusätzlich schneit es an manchen Wintertagen sanft (kosmetisch, deterministisch nach Tag; das Protokoll kennt kein Wetter außer `storm`). Bei Bewölkung werden Sonne und Nebel gedämpft.

**Nachbearbeitung (`post.ts`)**: GTAO (Tiefe aus dem MSAA-Renderziel, kein zusätzlicher Szenenpass), angewandt im Finish-Pass. Helle, selbstleuchtende Pixel (Fenster, Feuer) bleiben dabei unverdeckt. Weitere Punkte:
- Farbkorrektur: leichte S-Kurve, kühl angehobene Schatten, warme Lichter. Die goldene Stunde wird wärmer.
- Bloom: nachts stärker.
- Tilt-Shift: zurückhaltender, vor allem am oberen Rand.
- Vignette: nachts etwas stärker.
- Kantenglättung: FXAA bei „niedrig“.
- Belichtung: zur goldenen Stunde und Dämmerung leicht angehoben.

**Kamera (`camera.ts`)**: Ziehen hat Trägheit: Nach dem Loslassen gleitet die Karte weiter und bremst sanft ab. Hält man die Maus vor dem Loslassen still, gleitet nichts. Gilt auch für das Schieben mit der Tastatur. Sprünge (Minimap, Folgen) stoppen das Gleiten. Zoom und Drehen waren schon gedämpft. Es gibt keine automatische Kamerafahrt.

## Hook-Zeilen in fremden Dateien
- `client/ui3d.ts`: Import `mountQualitySelector` sowie ein Aufruf in `initUI` (beide mit `// [Welt]` markiert).

Alle anderen Änderungen liegen in eigenen Dateien: `scene.ts`, `post.ts`, `sky.ts`, `water.ts`, `terrain3d.ts`, `texlib.ts`, `camera.ts`, `quality.ts`, `grass.ts`, `tools/gen-welt.py`, Texturen.

## Messwerte
Gemessen mit Headless-Chromium auf der echten GPU (GB10 über ANGLE/Vulkan), 1400×900, DPR 1. „ms“ ist die mittlere Zeit für ein vollständiges Rendern inkl. Nachbearbeitung mit GPU-Sync. Draw Calls und Dreiecke beziehen sich auf ein Bild inkl. Schattenpass.

Vorher (alter Stand, VSM, ohne AO/Gras; inzwischen haben andere Agenten auch Häuser, Bäume und Bewohner geändert, daher nur bedingt vergleichbar):

| Ansicht | Calls | Dreiecke | ms |
|---|---|---|---|
| Übersicht Mittag Sommer | 1586 | 2,13 M | 19,5 |
| Nähe Platz | 541 | 2,75 M | 8,1 |
| Flussufer | 465 | 2,58 M | 12,4 |
| Goldene Stunde | 1161 | 3,28 M | 11,1 |
| Nacht | 1013 | 3,84 M | 10,6 |
| Winter | 1254 | 2,37 M | 14,5 |

Nachher (siehe Tabelle unten und die Screenshots `after_<stufe>_<ansicht>.png`). Die Dreieckszahlen stammen überwiegend aus fremden Modellen: Props/Bäume ≈ 0,9–1,6 M, Häuser-Chunks ≈ 0,95 M, Schattenpass ≈ 1,2 M. Meine Teile: Boden 0,22 M, Gras ≈ 0,06 M (mittel) bzw. ≈ 0,1–0,37 M (hoch), Wasser < 0,05 M.

| Ansicht | niedrig Calls / Dreiecke / ms | mittel | hoch |
|---|---|---|---|
| Übersicht Mittag Sommer (Dist. 60) | 517 / 0,91 M / 5,2 | 967 / 1,73 M / 8,0 | 980 / 2,08 M / 10,4 |
| Nähe Platz (Dist. 11) | 290 / 1,09 M / 4,5 | 439 / 2,44 M / 5,6 | 471 / 3,05 M / 7,4 |
| Flussufer | 202 / 0,71 M / 5,1 | 486 / 2,21 M / 5,3 | 546 / 3,47 M / 7,7 |
| Goldene Stunde | 262 / 0,80 M / 4,8 | 336 / 1,17 M / 7,5 | 932 / 3,67 M / 8,4 |
| Nacht | 217 / 0,68 M / 7,1 | 661 / 2,63 M / 7,1 | 730 / 3,63 M / 9,2 |
| Winter | 245 / 0,57 M / 3,8 | 577 / 1,34 M / 5,8 | 693 / 2,71 M / 7,8 |
| Fluss im Winter (Eis) | – | 455 / 1,93 M / 5,7 | 484 / 2,52 M / 7,3 |

Alle Stufen liefen mit 60 fps (vsync-begrenzt). Weil die Schattenkarte bei ruhender Kamera auf „mittel“ und „niedrig“ nicht in jedem Bild neu gezeichnet wird, zeigen einzelne Werte ein Bild ohne Schattenpass (z. B. die goldene Stunde auf „mittel“). Beim Bewegen der Kamera kommt der Schattenpass in jedem Bild hinzu, in der Übersicht auf „mittel“ ≈ +390 Calls / +1,2 M Dreiecke.

Hinweis: Bei „mittel“ ist die Übersicht mit ≈ 1 000 Calls im Ziel (≤ 1 500). Die Dreiecke liegen in Nahansichten über 1,5 M, und zwar wegen der Detailstufen der Props/Bäume und der Häuser-Chunks (anderer Bereich). Der größte Hebel dort wäre, dass kleine Props keine Schatten werfen und Instanzen gröber nach Entfernung ausgewählt werden.

## Screenshots
`/tmp/claude-1001/s/436387090875/scratchpad/welt/shots/`: `before_*.png` (Ausgangszustand), `after_niedrig_*.png`, `after_mittel_*.png`, `after_hoch_*.png`. Ansichten: overview, plaza, river, golden, night, winter, ice (gefrorener Fluss).
Werkzeuge: `scratchpad/welt/tools/shots.ts` (Ansichten + Messung), `perf.ts` (Aufschlüsselung nach Gruppen), `inertia.ts` (Test der Kameraträgheit).

## Bekannte Lücken / Ideen
- Die Wolkenschatten hängen am Shader-Chunk von three.js. Ein Update von three kann den Ersetzungsanker `getDirectionalLightInfo( directionalLight, directLight );` ändern. Dann fallen die Wolkenschatten still weg, es entsteht aber kein Fehler.
- Gras wächst nicht unter Feldfrüchten und nicht auf Brachfeldern. Neue Gebäude bekommen erst nach einem neuen `init` eine Aussparung in der Grasmaske.
- Kein echter Höhennebel. Die Luftperspektive kommt aus dem linearen Nebel relativ zum Zoom.
- PCF-Schatten nutzen gedrehtes Rauschen und sind leicht gekörnt; GTAO/MSAA glätten das größtenteils.
- Die Felsflächen auf flachem Boden (Fels-Kacheln) wirken aus der Übersicht noch etwas plattenartig.
