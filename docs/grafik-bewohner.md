# Grafik: Bewohner und Tiere

Bereich „Bewohner“ der Grafik-Überarbeitung. Dateien: `client/three/people.ts`, `client/three/people-look.ts`, `client/three/animals.ts` (neu), `client/three/transport3d.ts` (Zugtiere und Fuhrmann), `client/three/seelen3d.ts` (unverändert, Effekte hängen weiter am Kopf-Knochen). Reiner Client-Code: Server, Protokoll und Spielstand sind unverändert.

## Aussehen (people-look.ts)
- **Proportionen:** Stilisierte Miniaturfiguren mit großen Köpfen (Erwachsene ×1,24, Kinder ×1,3–1,5) und kürzeren Beinen. Die Silhouette bleibt aus der schrägen Draufsicht gut lesbar.
- **Gesicht:** Weiche, rundere Kopfform mit Pausbacken. Große dunkle Augen mit zwei Glanzlichtern, bei Frauen ein Wimpernschwung. Kleine, tiefer sitzende Nase, kräftigere Wangenröte. Die Mimik kommt aus `shown`/`intensity`: Mund, Brauen und jetzt auch die Augenöffnung (bei Freude zusammengekniffen, bei Angst und Neugier weit offen). Beim Reden, Predigen und Singen bewegt sich der Mund.
- **Haare:** Volleres Hinterhaupt und ein Scheitel. Neue Frisuren: Seitenscheitel, Igel (Jungen), Bob, Haarknoten-Puffs mit Schleifen (Mädchen), wellig-lang und Dutt oben. Dazu kommen alle bisherigen Frisuren, insgesamt 23. Locken sitzen flacher am Kopf.
- **Kleidung, Hüte, Bärte, Jahreszeit und Wohlstand:** Alles aus [Optik] bleibt erhalten, angepasst an den neuen Körper. Hosenträger liegen jetzt flach an. Die Unterarme haben Ärmelaufschläge, die Hände haben Daumen.
- **Stoffwirkung (Shader):** Feines Webmuster auf Stoff und Haarsträhnen. Beides blendet in der Entfernung aus, damit nichts flimmert. Haut wirkt durch einen leichten Eigenschein warm, Augen und Metall glänzen. Ein weiches Randlicht hebt die Figuren vom Boden ab, und die Füße sind etwas dunkler, damit die Figuren am Boden stehen. Rauheit je Materialklasse (Haut, Stoff, Haar, Glanz).
- **Sonderfiguren:** Raffael (Pilger) hat ein schwaches inneres Licht auf Haut und Gewand. Dazu kommen wie bisher Lichtring und Schein (seelen3d.ts) aus der Nähe oder nachts. Bartimäus (Händler) hat einen glimmenden roten Glanz in den Augen. Beide bleiben in ihrer Verkleidung.

## Animation (people.ts)
15 Knochen: Körper, Rumpf, Kopf, Oberarme und **Unterarme (Ellbogen)**, Oberschenkel und **Schienbeine (Knie)**, Augen, Mund und zwei Brauen. Alle Posen sind prozedural und werden weich überblendet.
- **Gehen:** Die Schrittfrequenz folgt der tatsächlichen Geschwindigkeit, die Füße rutschen also nicht. Dazu kommen Kniebeugung im Schwungbein, gegengleiches Armschwingen mit Ellbogen, Hüftdrehung gegen Schulterdrehung, Gewichtsverlagerung und Auf und Ab. Kinder gehen lebhafter und rennen beim Spielen. Alte gehen langsamer, gebeugt und mit Stock. Beim Spazieren halten sie die Hände auf dem Rücken.
- **Stehen:** Atmen, Gewichtsverlagerung von Bein zu Bein, Umherschauen und Kopfneigen. Jede Person hat Gewohnheitshaltungen: Hände auf dem Rücken, verschränkte Arme, Hände in den Hüften oder vor dem Bauch gefaltet.
- **Arbeit** (aus Tätigkeit, Absichtstext und Beruf): Hacken, Säen (Saatbeutel und Wurfbewegung), Ernten mit der Sichel, Holzhacken über Kopf, Sägen, Schmieden (Hammer und Zange), Werkeln, Teig kneten, Schaufeln, Erz hauen, Spinnen, Predigen mit offenen Armen, Singen, Lesen, Rechnen an der Tafel, Kräuter sammeln (in der Hocke), Melken, Geld zählen, Feilbieten, Gläser putzen, Bogen spannen, Laterne heben und Ausschau halten (Hand an der Stirn).
- **Soziales:** Wer gerade spricht (`say`), gestikuliert mit beiden Händen, nickt und bewegt den Mund. Bei Wut ballt er die Faust, bei Freude öffnet er die Arme. Zuhörer nicken und neigen den Kopf. Gefühle zeigen sich auch in der Haltung: Trauer lässt Kopf und Schultern sinken, Scham wendet den Blick ab, Angst zieht die Arme an.
- **Freizeit:** Tanzen (hüpfend, drehend, Arme im Reigen), Klatschen, Fiedel, Flöte, Trommel, Kegeln (Ausholen, Ausfallschritt, Wurf), Kegel aufstellen, Fangen und Toben, Seilspringen, Murmeln, Verstecken, Angeln. Wer „sitzt“ oder „vor dem Haus plaudert“, sitzt auf einem Bänkchen. Beim Beten knien die Figuren, beim Trauern falten sie die Hände.
- **Gegenstände:** Werkzeug in der Hand, mit Griff am Stiel. Säcke, Holz und Mehl tragen die Figuren auf der Schulter, Körbe am Unterarm, Kisten mit beiden Armen. Beim Gehen haben sie das Werkzeug ihres Berufs dabei.

## Technik und Leistung
- **Stapel statt Einzelmeshes:** Alle Bewohner einer Szene teilen sich `SkinnedMesh`-Chunks mit je 24 Personen und einer gemeinsamen Knochentextur. Das ergibt 1 Draw Call pro 24 Personen statt 1 pro Person. Die Schatten kommen aus einem eigenen Chunk-Mesh mit der leichten Version, das im Farbdurchgang nichts zeichnet. Die Hervorhebung beim Überfahren oder Auswählen steckt in der ungenutzten 4. Zeile der Knochenmatrix und braucht keinen eigenen Draw Call.
- **Nur Sichtbares in der Geometrie:** Personen in Gebäuden und außerhalb des (erweiterten) Sichtkegels fallen beim nächsten Umbau heraus. Der Umbau ist auf höchstens alle 0,4 s gedrosselt, bis dahin klappt die Knochentextur sie weg. Bei Personen außerhalb der Sicht wird die Pose nur alle 0,5 s gerechnet.
- **LOD:** Volle Figur mit etwa 4000 Dreiecken, leichte Figur mit etwa 1600. Die Grenze liegt bei 13 / 21 / 30 Einheiten Kameraabstand (Qualität niedrig / mittel / hoch).
- **Gegenstände:** Ein `InstancedMesh` je Gegenstandsart, zusammen 29 Arten.
- **Porträts** (portrait.ts) funktionieren weiter: Bis zum ersten `update()` in einer Szene zeichnet sich eine Person als eigenes Mesh.

Messung im Testaufbau (`scratchpad/bew/stage.ts`, Menge, Kamera 14 Einheiten, gleiche Szene; headless Chromium/ANGLE, FPS dort nicht aussagekräftig):

| Personen | Draw Calls alt → neu | Dreiecke alt → neu | CPU/Frame alt → neu |
|---|---|---|---|
| 150 | 224 → 62 | 643k → 546k | 4,4 → 4,1 ms |
| 250 | 369 → 80 | 1,07M → ≈0,9M | 6,8 → ≈6,5 ms |

Im Spiel (75 Bewohner, davon 47 draußen, Dorfplatz nah): Die Bewohner brauchen etwa 34 Draw Calls einschließlich Gegenständen und Schatten. Vorher war es etwa 1 Draw Call je Person plus 1 je Gegenstand, beides zweimal mit Schatten.

## Tiere (animals.ts)
- **Gangart im Vertex-Shader:** Beine, Kopf, Schwanz und Flügel schwingen auf der GPU. Pro Tier und Frame wird nur eine Matrix und ein vec4 (Phase, Gang, Kopfneigung, Schrittrate) gesetzt. Ein `InstancedMesh` je Art.
- **Hunde** gehören zu Haushalten von Jägern, Nachtwächtern, Bauern und Holzfällern. Sie laufen ihrem Besitzer hinterher (traben, wenn sie zurückfallen), setzen sich neben ihn, wenn er stehen bleibt, und warten an der Tür, solange er drinnen ist.
- **Katzen** sitzen auf Türschwellen, putzen sich, schlagen mit dem Schwanz und schlendern ab und zu ein paar Schritte.
- **Pferde** sind am Gasthaus angebunden und grasen. **Schweine** wühlen an jedem zweiten Hof, **Gänse** laufen an den anderen Höfen. Bei Nacht und im Winter sind sie im Stall.
- **Vogelzüge** fliegen morgens (5:30–8:00) und abends (17:30–19:30) in lockerer V-Formation über das Tal.
- **Karren** (transport3d.ts): Schwere Lasten zieht ein Ochse, leichte (Werkzeug, Nägel, Mehl) ein Pferd. Beide gehen mit echter Gangart. Der Fuhrmann ist eine kleine Figur mit Strohhut, die mitgeht. Die Räder drehen sich wie bisher.
- Hühner, Schafe, Kühe, Enten und kreisende Vögel bleiben in village-detail.ts ([Optik]).

## Hook-Zeilen in fremden Dateien
- `client/main3d.ts`: Import von `Animals`, `const animals = new Animals(...)` und `animals.update(...)` vor `world.frame` (markiert mit `// [Bewohner]`).

## Bekannte Lücken
- Bewohner im Gasthaus bleiben unsichtbar, so will es scene.ts. Draußen sitzen nur Personen, deren Absicht „sitzt …“ lautet; eine Biergarten-Szene fehlt.
- Das Seil beim Seilspringen und die Murmeln werden nicht gezeichnet, nur die Bewegung.
- Die Tiere aus village-detail.ts haben noch die alte, starre Darstellung. Man könnte sie auf `Herd`/`KIT` aus animals.ts umstellen.
- Die FPS im headless Chromium sind nicht aussagekräftig. Gemessen wurden Draw Calls, Dreiecke und CPU-Zeit.

## Screenshots
Vorher: `/tmp/claude-1001/s/436387090875/scratchpad/bew/before/` (overview, plaza, smithy, inn_evening, farm1/2, mid, lineup, lineup_close, crowd_75/150/250).
Nachher: `/tmp/claude-1001/s/436387090875/scratchpad/bew/after/`: st_talk, st_talk_c, st_farm, st_smith, st_kids, st_inn, st_kegeln, st_special (Nahaufnahmen im Testaufbau), plaza und carts (im Spiel, Karren mit Ochse/Pferd und Fuhrmann, Hund) sowie crowd_75/150/250.
