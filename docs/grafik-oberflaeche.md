# Grafik: Oberfläche (HUD, Panels, 3D-Overlays)

Stil: „Dorfchronik“ – dunkles, gebeiztes Holz mit Messingkante für alle Bedienelemente,
Pergament für Dokumente (Chronik, Zeitung, Berichte) und für die Schilder/Sprechblasen in der 3D-Welt.

## Was sich geändert hat
- **Schriften (offline, OFL 1.1)**: Yrsa (Serifen, Überschriften/Lesetext) und Cantarell (Zahlen, kleine Beschriftungen),
  auf Latein subsettet als woff2 in `client/assets/fonts/` (zusammen ~160 KB, Lizenz in `OFL.txt`). Keine CDNs.
- **Kopfleiste**: Wappen-Emblem, Tages-/Jahreszeiten-Zifferblatt (SVG: äußerer Ring = 4 Jahreszeiten mit Marke für den
  heutigen Tag, innen Himmel mit Sonne/Mond nach Uhrzeit), Uhrzeit groß + „Jahreszeit · Tag · Jahr“, Geschwindigkeitsknöpfe
  mit Pause/Play-Symbolen, Kennzahlen als Symbol-Chips mit ausführlichen Tooltips (Einwohner, Stimmung, Wissen ?/✗,
  Vorräte, Münzen, Vielfalt), Knöpfe mit eigenen Liniensymbolen (`client/icons.ts`, alle selbst gezeichnet).
- **Personenpanel**: Porträt der Person, **aus dem echten 3D-Modell gerendert** (`client/three/portrait.ts`: einmalig in ein
  128²-Rendertarget des Haupt-Renderers, als PNG-DataURL gecacht; Fallback: SVG-Gesicht aus den Look-Farben). Reiter
  *Jetzt · Wesen · Wissen · Leben* statt Endlos-Scrollen (zuletzt gewählter Reiter bleibt gespeichert). Bedürfnisbalken mit
  Farbraute + Prozentwert, hohe Werte rot markiert; Emotion als Symbol; Beziehungen einzeilig.
- **Gebäudepanel**: Gebäudesymbol (eigene SVG-Icons je Gebäudeart statt Emoji), gleiche Holz-/Messing-Optik.
- **Übersicht**: breiter, Reiter *Verlauf · Dorfordnung · Land · Wirtschaft · Schmiede · Seelenwaage* (die Kästen der anderen
  Module bleiben unverändert im DOM, CSS zeigt nur den aktiven), Kennzahlen-Leiste (Geburten, Tote, Skeptiker, Hüter),
  Verlaufskurven mit DPR-Schärfe, Flächenverlauf, Hilfslinien, Endpunkt.
- **Gott-Modus**: Karte mit Gruppen in zwei Spalten.
- **Chronik**: Pergamentseite, Art + Datum als Kopfzeile je Eintrag, einklappbar mit Pfeil.
- **Zeitung / Berichte**: Pergament jetzt im Holzrahmen, gleiche Schriften, Symbolknöpfe. **Bugfix**: Berichte nutzte die
  ID `bClose` doppelt – dadurch schloss das × des Gebäudepanels die Berichte statt das Panel (jetzt `berClose`).
- **Minikarte**: Holzrahmen mit Titel und Nordmarke, Vignette, Bewohner als umrandete Punkte, ausgewählte Person als
  goldene Nadel, Sichtfeld golden mit dunkler Kontur. Klick/Ziehen zum Springen unverändert.
- **3D-Overlays** (`client/three/overlay.ts`): Sprechblasen als Pergament mit Rand und Spitze, max. 3 Zeilen, Ein- *und*
  Ausblenden (Fade); Emotionen als „Münzen“ mit Glanzlicht und leichtem Wippen; Overlays schrumpfen mit Kameradistanz
  (0,74–1,06), Emotionssymbole werden entzerrt (keine zwei näher als ~20 px); Namensschild als Holzschild;
  Gebäude-Hover zeigt Symbol + Name + Art; Belegungsabzeichen als Holzschild mit goldener Zahl.
- **Responsiv**: 1366×768 geprüft (Knopf-Beschriftungen → nur Symbole, weniger Chips, schmalere Panels), große Bildschirme
  zeigen alles. Tastenkürzel unverändert (Hilfezeile mit Tastenkappen, wird bei offenen Panels ausgeblendet).

## Dateien
Eigene: `client/style3d.css`, `client/index3d.html`, `client/ui3d.ts`, `client/three/overlay.ts`, `client/icons.ts` (neu),
`client/three/portrait.ts` (neu), `client/assets/fonts/*` (neu), `tools/ui-shots.ts` (neu, Screenshot- und Klicktest),
Markup/Styles in `berichte.ts`, `zeitung.ts`, `seelen.ts`, `sites.ts` (Icons in den Sprungknöpfen).
Unverändert in der Logik: `wohnen.ts`, `economy.ts`, `houses.ts`, `smithy.ts` (nur über CSS gestylt).

Hook-Zeilen in fremden Dateien:
- `client/main3d.ts`: `import { setPortraitRenderer } … // [Oberfläche]` und `setPortraitRenderer(world.renderer); // [Oberfläche]`.
- Die `[Welt]`-Qualitätsauswahl in `ui3d.ts` bleibt; ihr Label wird per CSS kompakt dargestellt (`#gfxQ`).

## Test
`bun run tools/ui-shots.ts http://localhost:8475 <ordner>` – Vollbild, alle Panels und Reiter, klickt alle Knöpfe
(Folgen, Schließen, Reiter, Übersicht, Gott-Modus, Chronik, Berichte, Zeitung inkl. Ältere/Neuere, Geschwindigkeit,
Minikarten-Sprung, Tastatur) und meldet Fehler. Ergebnis: alle Knöpfe ok (einzige Meldungen: 404 für
`foliage_n.jpg`/`snow_n.jpg` aus dem Texturbereich eines anderen Agenten).

Leistung: Das HUD zeichnet nichts in WebGL; das Porträt kostet einmalig ein 128²-Rendering pro Person (gecacht).
Overlays: DOM-Knoten wie zuvor gepoolt; zusätzliche Arbeit pro Frame nur eine Distanzberechnung je Kandidat.

## Bekannte Lücken
- Keine dauerhaften Gebäudebeschriftungen (nur Hover/Abzeichen); dafür bräuchte die Szene eine Liste der Gebäudepositionen.
- Headless-Chromium rendert Yrsa bei ~13 px mit leicht unruhigem Buchstabenabstand (fehlende Subpixel-Positionierung); in
  normalen Browsern unauffällig.
- Wenn `createPerson` (people.ts, anderer Agent) künftig nichts Eigenständiges mehr rendert, fällt das Porträt automatisch
  auf das SVG-Gesicht zurück.

## Screenshots / Messwerte
Vorher: `/tmp/claude-1001/s/436387090875/scratchpad/ui/before/` · Nachher: `/tmp/claude-1001/s/436387090875/scratchpad/ui/after/`
(01-full, 02-agent + Reiter, 03-building-*, 04-dashboard + Reiter, 05-god, 06-chronik, 07-berichte, 08-zeitung,
09-closeup, 09b-hover, 10-far, 11-bubbles, 12-1366x768-agent).
Headless (Software-GL, 1600×900): vorher 6,3 fps / 670 Draw Calls / 3,2 M Dreiecke, nachher 7,3 fps / 364 Calls / 2,5 M –
die Szenenwerte schwanken durch die parallele Arbeit der anderen Agenten; das HUD selbst fügt keine Draw Calls hinzu.
