# Optik: Dorfleben, Details und individuelle Bewohner

Module: `client/three/people-look.ts` (Aussehen der Bewohner), `client/three/people.ts` (Figur als ein Skinned Mesh), `client/three/village-detail.ts` (Dorfdetails und Tiere). Reiner Client-Code: keine Änderungen an Server, Protokoll oder Spielstand.

## 1. Bewohner (people.ts + people-look.ts)

**Technik:** Jede Person ist jetzt **ein** `SkinnedMesh` mit starrer Gewichtung (11 Knochen: Körper, Oberkörper, Arme, Beine, Kopf sowie Augen, Mund und zwei Brauen). Die alten Pivot-Gruppen sind jetzt Knochen. Die Animation (Gehen, Arbeiten, Beten, Trinken …) ist unverändert. Werkzeug, Last und Stock hängen weiter als eigene Meshes an den Knochen. Ergebnis: **1 statt 6 Draw Calls pro Person**.

**Aussehen**, deterministisch aus Agenten-ID, Alter (`PEOPLE_ENV.year − birthYear`), Wohlstand (Tier des Wohnhauses, `HouseLook.tier`) und Jahreszeit:
- **Proportionen:** Kinder sind nach Alter kleiner (Kleinkind 0,5 → 13 Jahre ≈ 0,9) und haben größere Köpfe, kürzere Beine und größere Augen. Erwachsene variieren in Größe (Frauen etwas kleiner), Beinlänge und Leibesumfang (mehr mit Alter und Wohlstand, manche ältere Männer mit Bauch). Alte gehen leicht gebeugt.
- **Gesicht:** Augen mit Weiß, Iris (7 Farben) und Pupille. Brauen in Haarfarbe (bei Alten buschig und grau), 4 Nasenformen, Wangenrot (Kinder stärker), Ohrengröße, Lachfalten bei Alten. Bärte bei Männern: Schnurrbart, Vollbart, kurzer Bart, Ziegenbart, Koteletten (mit dem Alter häufiger). Brillen bei Gelehrten, beim Rechenmeister, bei manchen Lehrern und Alten.
- **Mimik:** Der Mund lächelt oder hängt je nach gezeigter Emotion (`shown`/`intensity`). Brauen ziehen sich bei Wut zum V zusammen, heben sich bei Angst und Neugier und hängen bei Trauer. Die Personen blinzeln, haben beim Schlafen und Beten die Augen zu, bewegen beim Reden den Mund und schauen im Stehen gelegentlich umher.
- **Haare:** Haarfarbe aus `look.hair`, bei Kindern etwas heller, ab etwa 38 Jahren zunehmend grau. Männer: kurz, Stirnfransen, zerzaust, lockig, lang, Zopf, Topfschnitt (Jungen), Geheimratsecken, Glatze. Frauen: Dutt, Zopf, zwei Zöpfe mit Schleifen, Kranzfrisur, offen mit Haarband, Haube (vor allem Ältere), Kopftuch. Kleinkinder: Haarbüschel oder Häubchen. Unter einem Hut entfallen Locken und Haube.
- **Kleidung:** Frauen tragen oft Mieder über weißer Bluse (mit Puffärmeln), abgesetzte Rockfarbe, Saumborte (wohlhabend), Schürzen in verschiedenen Farben, Schultertuch (Ältere) und Halskette (wohlhabend). Männer tragen je nach Wohlstand Weste mit Knöpfen, einen Rock mit Kragen (Händler, Lehrer, Gelehrte, Reiche), Hosenträger (Arbeiter, Jungen), Halstuch, Kniebundhosen mit Strümpfen und Stiefel oder Holzschuhe (Arme). Jungen tragen Lederhosen, Mädchen Kittelschürzen. Arme sehen man an gedeckteren Farben und Flicken an, Reiche an kräftigeren Farben und Goldknöpfen.
- **Jahreszeit:** Im Winter tragen Erwachsene einen vorne offenen Umhang mit Kapuze, dazu Schal, Wollkopftuch (Frauen), Pelz- oder Zipfelmütze (Männer, Kinder mit Bommel), Fäustlinge und Stiefel. Im Herbst haben manche einen Schal. Im Sommer krempeln Arbeiter die Ärmel hoch, manche tragen einen Strohhut, und arme Kinder laufen barfuß.
- **Erhalten:** Alle Berufshüte und Schürzen (Bauer, Bäcker, Müller, Schmied, Jäger mit Feder, Heilerin, Nachtwächter mit Mantel, Weber, Bergmannsgugel, Köhler), die Werkzeuge und Lasten sowie die Sonderfiguren in ihrem eigenen Kostüm ohne Jahreszeit- oder Wohlstandsänderung: Gaukler, Philosoph (Bart, Hut, Umhang), Rechenmeister (Barett, Kragen, Brille), Sterndeuterin, Raffael (Pilgergewand, Muschel) und Bartimäus (roter Rock, Hut). Der Pfarrer trägt den Talar.
- **Aktualisierung:** Etwa alle 2–3 s prüft jede Person (zeitlich versetzt) den Schlüssel aus Altersstufe, Jahreszeit, Tier, Beruf und Hut. Ändert er sich, wird nur diese Figur neu gebaut, etwa im Winter, an einem Geburtstag oder nach dem Umbau des Wohnhauses.

## 2. Dorfdetails (village-detail.ts)
Alles wird deterministisch aus Karte und Gebäuden gesetzt, nur auf erkundeten Feldern und nie auf Gebäuden oder Bäumen.
- **Wege:** Randsteine an den Straßen bis etwa 9 Felder um den Dorfplatz, dezente Radspuren auf den Dorfstraßen (nicht im Winter), **Straßenlaternen** an den inneren Straßen (etwa alle 4 Felder, abwechselnd links und rechts). Sie leuchten nachts mit Glas, Lichthof und Lichtkegel am Boden. An Kreuzungen stehen **Wegweiser** mit einem Brett je abgehender Straße.
- **Felder und Höfe:** Jägerzäune um die Felder (mit Lücken und Toren), eingezäunte **Weiden** an den Höfen (Schafe bzw. Kühe, mit Tränkfass), **Heumandl** neben den Feldern (Sommer/Herbst), **Gemüsebeet** mit Kohl, Bohnenstangen und Rüben (nicht im Winter), Fässer und Säcke am Hoftor.
- **Werkstätten und Markt:** Holzstöße beim Holzfäller und Bäcker (im Winter mit Schneehaube), Mehlsäcke an der Mühle und Bäckerei, Fässer und Kisten an der Wirtschaft, Bänke an Kirche und Schule. Auf dem Markt stehen Kisten mit Äpfeln oder Kohl, Körbe, Säcke und Kürbisse.
- **Dorf:** Wäscheleinen mit wehender Wäsche hinter einigen Häusern (nicht im Winter, nicht nachts), Bänke am Dorfplatz (Blick zur Mitte) und ein **Maibaum** mit Kranz, Bändern und Zunftschildern auf dem Platz. Am Ortsrand stehen zwei **Wegkreuze** mit Blumen. Dazu kommt ein **Teich** mit Steinrand, Schilf, Rohrkolben, Enten und einer Bank; im Winter ist er zugefroren.
- **Blumenwiesen:** Auf den Wiesen um das Dorf blühen drei Paletten: im Frühling gelb, weiß und lila, im Sommer Mohn, Kornblume und Margerite, im Herbst Astern. Sie wiegen sich im Wind (Shader).
- **Tiere** (animiert, Instancing): Hühner am Hoftor (picken, laufen herum, nachts im Stall), Schafe und Kühe auf der Weide (grasen mit gesenktem Kopf, wandern, im Winter im Stall), Hunde bei drei Häusern und am Platz, Enten auf dem Fluss nahe dem Dorf und auf dem Teich (dümpeln, im Winter weg). Am Tag kreisen zwei Vogelschwärme (im Winter nur einer, als Krähen). Über den Wiesen fliegen im Frühling und Sommer tagsüber Schmetterlinge, in Sommernächten Glühwürmchen.
- **Rauch:** Alle Häuser und Werkstätten mit Kamin rauchen schon (`models/smoke.ts`). Daran wurde nichts geändert.

**Technik:** Statische Teile werden aus Vorlagen in wenige zusammengeführte, vertex-gefärbte Meshes gebacken. Die große Ebene „static“ ist für das Frustum Culling in 32×32-Felder-Chunks geteilt. Die Jahreszeit-Ebenen (Schnee, Heu, Beete, 3 × Blumen, Wäsche, Schilf, Laternenglas) sind je ein Mesh. Tiere, Vögel und Schmetterlinge sind InstancedMeshes, deren Matrizen auf der CPU aktualisiert werden (≈ 90 pro Frame). Glühwürmchen und Laternenschein sind Points.

## Zahlen (SwiftShader-Software-Rendering im Headless-Chromium, inkl. Schattenpass und Post-Processing)
| Messung | vorher | nachher |
|---|---|---|
| 91 Bewohner (Lineup-Testseite): Draw Calls | 1 073 | **187** |
| Dreiecke pro Bewohner | 2 454 | 3 461 (Sommer), ≈ 3 960 (Winter mit Umhang) |
| Spiel, Übersicht `cam=34,26,48,20`: Draw Calls / Dreiecke pro Frame | 1 966 / 2,09 M | 1 504 / 2,26 M |
| davon Dorfdetails (Ein/Aus-Vergleich) | – | +30 Calls / +112 k Dreiecke (Frame inkl. Schatten) |
| Spiel, Nähe `cam=27,25,12,0` | – | 624 Calls / 3,31 M (ohne Details: 587 / 3,19 M) |
| Dorfdetails statisch | – | 24 Meshes, ≈ 84 k Dreiecke, 9 Laternen, 5 Wäscheleinen; Tiere: 18 Hühner, 7 Schafe, 4 Kühe, 4 Hunde, 11 Enten |
| FPS (SwiftShader, nicht aussagekräftig) | 15–20 | 13–17 (Schwankung je nach Uhrzeit/Personen im Bild) |

Unterm Strich wird pro Frame deutlich weniger gezeichnet (−23 % Draw Calls in der Übersicht), bei leicht mehr Dreiecken (+8 %). Mit echter GPU sollte die Szene flüssiger laufen als vorher.

## Hook-Zeilen in gemeinsamen Dateien (alle mit `[Optik]` markiert)
- `client/three/scene.ts`: Import `createVillageDetail`; Feld `detail`; in `initWorld` erzeugen (try/catch); in `clearWorld` entsorgen; in `frame` `this.detail?.update(dt, ts, ls.night, f.season, cam)`.
- `client/main3d.ts`: Import `PEOPLE_ENV`; beim `init` `PEOPLE_ENV.year` und `PEOPLE_ENV.tierOf`, bei jedem `tick` `PEOPLE_ENV.year`.
- `client/three/people.ts`: neu geschrieben (Item-Geometrien unverändert übernommen). Die API `createPerson`/`PersonModel` ist gleich geblieben, ebenso `seelen3d`-Halo/Glut am Kopfknochen.

## Testen
- Screenshots: `tools/shot.ts` bzw. Playwright gegen einen eigenen Server, URL-Parameter `cam=x,z,dist,yawDeg`, `minute=`, `season=`, `day=`. Im Browser liefert `__city.world.detail.stats()` Zähler und Positionen von Teich, Weiden usw.
- Lineup aller Bewohner: eine eigene Testseite (Scratchpad), die `createPerson` mit den echten `AgentInfo`s aus `world.json` aufruft.

## Bekannte Lücken / Ideen
- Dorfdetails werden nur beim `init` gebaut (auch nach einem Hausbau). Neu erkundete Felder bekommen erst nach einem Neuladen Details; in der Praxis betrifft das nur Felder weit draußen.
- Es gibt keinen LOD für Bewohner: aus großer Entfernung werden Gesichtsdetails mitgezeichnet (≈ +1 000 Dreiecke pro Person). Bei Bedarf lässt sich eine zweite, einfache Geometrie mit demselben Skelett je nach Kameradistanz tauschen.
- Die Wäsche wiegt nur im Shader (kein echter Stoff). Die Tiere weichen Bewohnern nicht aus. Hühner und Hunde laufen auch über Wege.
- Teich und Weiden hängen von freien, flachen Flächen ab. Auf diesem Dorf haben 2 von 3 Höfen eine Weide.
- Der Wohlstand der Bewohner kommt aus dem Haus-Tier, nicht aus dem eigenen Geldbeutel (der Client kennt keine Münzen).
