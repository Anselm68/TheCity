# Transport, Arbeitsplätze & Herzchen

Module: `server/transport.ts` (Klasse `Transport`, `sim.transport`), `server/naehe.ts` (Klasse `Naehe`, `sim.naehe`),
`client/three/transport3d.ts` (Karren, Herzchen, Rennofen-Glut, schwebende Ortsschilder), `client/three/models/sites.ts`
(3D-Modelle Grubenhaus/Köhlerei/Rennofen), `client/sites.ts` (Gebäudepanel, Minikarte, „Zur Grube“-Knöpfe).

## 1. Grube, Meiler und Rennofen als echte Orte
Wünsche: „Die Schmelze und den Bergbau kann ich auf der Karte nicht erkennen.“

- **Neue Gebäudearten** (`BuildingKind`, additiv): `mine`, `kiln`, `smelter`. `Transport.ensureSites()` prüft stündlich:
  - Meiler gebaut, aber keine Köhlerei → **„Köhlerei am Waldrand“** (`bSiteKiln`): 3×3-Fläche um den Meiler (Live: 4,24), Tür zur Straße.
  - Grube offen, aber kein Grubenhaus → **„Erzgrube am Felsenhang“** (`bSiteMine`): 2×2 bis 3×2 freie Fläche neben dem Stollenmund (Live: 9,44, Tür 9,46 nach Süden). Der Mund und seine Seiten bleiben frei; vorher wird per A* geprüft, dass der Stollen von der Schmiede aus erreichbar bleibt.
  - Grube offen, aber kein Ofen → **„Rennofen der Schmiede“** (`bSiteOfen`): 1 Feld neben der Schmiede (Live: 31,28), nicht vor deren Tür.
- Um jeden Ort wird eine kleine Lichtung geschlagen (Bäume/Büsche im Umkreis 1,8–2,2 Felder weg), und ein **Karrenweg** (Erdstraße, höchstens 30 Felder, Felder werden nur gekreuzt, nicht umgewandelt) führt zur nächsten Straße (Live: 12 Felder insgesamt).
- Danach `indexWorld()` und ein neues `init` an die Clients (wie beim Hausbau in life.ts). Die Gebäude werden mit den übrigen Gebäuden gespeichert; alte Spielstände bekommen sie beim ersten Schritt. Feste IDs → keine Doppelten nach Neustart (geprüft: Laden → Speichern → Laden: 42 Gebäude, 3 Orte).
- **Nebel**: Alle drei liegen im alten 64×48-Dorfbrett, das immer erkundet ist. Zur Sicherheit deckt `revealSites()` die Umgebung (±4 Felder) auf, falls ein Ort doch im Nebel läge (Live: 0 Felder nötig).
- **Rennofen in Betrieb**: Das Schmelzen (`smithy.ts` `smithTask`) findet jetzt sichtbar **draußen am Rennofen** statt („geht zum Rennofen“ / „schmilzt Erz im Rennofen …“). `SmithyView.smelting` (additiv) ist wahr, solange ein Schmied dort schmilzt. Ohne Ofen-Gebäude bleibt alles wie vorher.

**3D-Modelle** (`client/three/models/sites.ts`, Kit-basiert, gemeinsame Materialien):
- *Erzgrube*: Kaue (Bretterhütte mit Tür, Laterne, Schild „Schlägel und Eisen“, Fenster), hohes Fördergerüst (zwei A-Böcke, Seilscheibe, rotes Fähnchen – von weitem sichtbar) über dem Schacht mit Schachtkranz, **Haspel**, deren Trommel sich dreht und den Kübel hebt, solange Bergleute in der Nähe arbeiten (`SITE_ENV.mining`), zwei Erzkästen mit rostbraunen Brocken, Hunt auf kurzem Gleis, Halde (kegelförmig, mit Bohlenrampe), Grubenholz-Stapel, Fass. Der Stollenmund am Fels kommt weiterhin aus `smithy3d.ts`.
- *Köhlerei*: kegelförmige Köhlerhütte aus Stangen mit Rasensoden und Rauchloch, zwei überdachte Holzmieten, Kohlesäcke (einer offen), Kohlkorb, Kohlrechen, Meilerleiter, Wasserfass, Kiste. Der Meiler selbst (Holzstoß → Erdkuppel mit Rauch → Glut) bleibt in `smithy3d.ts`; dort wurden Hütte und Holzstapel entfernt (jetzt Teil des Gebäudes).
- *Rennofen*: gebauchter Lehmschachtofen auf Steinsockel, Abstichbogen, Blasebalg mit Düse, Schlackenhaufen, Luppe auf dem Stein, Körbe mit Kohle und Erz, Bretter-Windschutz. Beim Schmelzen (`transport3d.ts`): glühende Gicht und Abstichöffnung (additiv, flackernd), Punktlicht (bleibt immer in der Szene, nur Intensität 0 → kein Shader-Neuaufbau), Rauch (`Smoke`), Funken.

**Finden**:
- Schwebende **Ortsschilder** über den drei Orten ab Kameradistanz 15 („⛏ Erzgrube in Betrieb“, „♨ Kohlenmeiler schwelt“, „🔥 Rennofen glüht“); glühende Orte haben einen orangen Rand. Klick → Kamera fliegt hin, Panel öffnet sich.
- **Minikarte**: runde Symbole (Schlägel & Eisen braun, Meilerkuppel schwarz mit Rauch beim Brennen, Flamme rot/gelb beim Schmelzen) und kleine Quadrate für Karren unterwegs (Ochsenkarren gelb, Schubkarren hell).
- Übersicht, Kasten „Schmiede & Waren“: Knöpfe **„⛏ Zur Grube“, „♨ Zum Meiler“, „🔥 Zum Rennofen“** – schließen die Übersicht, zoomen auf Distanz ≤ 17 und wählen den Ort aus.
- **Gebäudepanel** (`#bSite`, eingefügt nach `#bHouse`): Kopfzeile „Erzgrube mit Haspel · 1 bei der Arbeit“; Gerade (aus Phase/Arbeitern), Lager (Erz / Holzkohle / Eisen), Zahl der Arbeiter, Weg der Ware; Liste der Bergleute/Köhler/Schmiede mit Absicht und „hier/unterwegs“ (anklickbar). Die allgemeine Zeile „Gerade ist niemand drinnen“ wird für diese Orte ausgeblendet.

## 2. Karren
Zwei Quellen:
1. **Schubkarren aus dem Zustand der Leute** (keine Nachricht nötig): Wer *geht* (`activity=walking`, `moving`) und Erz, Holzkohle, Holz, Korn oder Mehl trägt, schiebt im Client eine Schubkarre mit sichtbarer Ladung (Erzbrocken, Kohlesäcke, Scheite, Garben mit Band, Mehlsäcke). Das Rad dreht sich mit dem Weg. `people.ts` blendet das getragene Teil dann aus (`HAND_CART`, 2 Zeilen). Höchstens 14 gleichzeitig (die nächsten zur Kamera).
2. **Fahrten vom Server** (`{ type: "cart"; cart: CartTrip }`, additiv): `Transport` beobachtet echte Übergaben anhand der Zähler der anderen Module (Deltas) und schickt eine Fahrt mit Weg (A*, Straßen stark bevorzugt; nur Eckpunkte) und Dauer (Ochse 0,8, Schubkarre 1,15 Felder je Dorfminute). Höchstens 7 gleichzeitig, je Route eine. Der Client lässt Ochse, Karren (zwei Speichenräder, drehend) und Fuhrknecht den Weg entlangziehen; Handfahrten schiebt ein Knecht mit Schubkarre.

| Anlass (echter Vorgang) | Fahrt |
|---|---|
| je 3 Erz gehauen (`smithy.stats.ore`) | Ochsenkarren Erz: Grube → Rennofen |
| Holzkohle gezogen (`stats.coal`, je ~12 Körbe) | Ochsenkarren Kohlesäcke: Köhlerei → Schmiede |
| Eisen aus der Stadt gekauft (`importIron`) | Ochsenkarren Eisen: Dorfrand → Schmiede |
| Überschuss an Händler verkauft (`sold:*`) | Ochsenkarren Werkzeug: Schmiede → Dorfrand |
| Nägel für Hausarbeiten entnommen (`taken:naegel` ≥ 20) | Schubkarre Nägel: Schmiede → Baustelle (houses.ts) |
| Werkzeug ausgegeben (Werkzeug springt auf neu) | Schubkarre Werkzeug: Schmiede → Haus der Person (am Vormittag) |
| neue Hausarbeit (houses.ts-Job, nicht Anstrich/Blumen/Zeichen/Hof) | Ochsenkarren Bauholz: Holzfällerhütte → Haus |
| Holzfäller arbeiten im Wald (8–17 Uhr) | Ochsenkarren Stämme: Waldrand → Holzfällerhütte |
| Erntezeit (Spätsommer/Herbst), ≥ 2 Bauern auf dem Feld | Ochsenkarren Garben: Feld → Mühle |
| jeden Werktagmorgen | Mehl: Mühle → Bäckerei (Herbst Ochsenkarren, sonst Schubkarre) |
| alle 3 Tage bei Werkzeug ≥ 2 | Schubkarre Werkzeug: Schmiede → Markt |

Nur tagsüber (6:30–19 Uhr). `transport.ts` nutzt einen eigenen Zufallsgenerator (verändert die Simulation nicht).
Client: alles instanziert (Rahmen, Rad, 8 Ladungsarten, Wagen, Räder, Ochse, Fuhrknecht → 14 Draw-Calls), eigene Dorfuhr zwischen den Ticks (Tempo, Pause), Karren, die vor dem Verbinden losgefahren sind, sieht ein neuer Client nicht.

## 3. Herzchen (`server/naehe.ts`)
Abstrakt und jugendfrei: **Nur verheiratete Paare** (gegenseitig `spouse`), **beide mindestens 18**, beide lebend und **beide zu Hause** (`inside === homeId`), zwischen 21 und 1 Uhr (alle 30 Minuten geprüft). Nicht in Trauer, bei Seuche, verletzt oder sehr hungrig; Zuneigung ≥ 0,15, Stimmung ≥ −0,25.
Chance je Nacht = 0,16 × Zuneigung^1,3 (0,15…0,75 → 0…1) × Alter (bis 35: 1, bis 50 fallend auf ~0,5, danach bis 0,12) × Stimmung (0,3…1,2) × Müdigkeit (0,5 bei Erschöpfung); mindestens 2 Nächte Abstand.
Wirkung: Stimmung +0,06, Zuneigung +0,012 beidseitig, Geselligkeit gestillt, leises „love“ (0,3) – im Hausabzeichen sieht man rosa Gesichter. **Kein Chronik-Eintrag, keine Erinnerung, kein Text** (geprüft: 0 neue Chronikeinträge mit Bezug).
Geburten: `birthMult(f)` im täglichen Geburtswurf: ×1,35 bis 4 Tage nach einem Moment, sonst ×0,85 (im Mittel etwa gleich). Ohne Speicherung (nach Neustart ×0,85 bis zum nächsten Moment).
Client: Nachricht `{ type: "heart"; building }` → drei rosa Herz-Sprites steigen über dem Dach auf, pulsieren leicht, verblassen (≈ 5 s); Größe wächst mit der Kameradistanz.

## Haken in gemeinsamen Dateien (alle `[Transport]`)
- `server/sim.ts`: 2 Importe, 2 Felder (`transport`, `naehe`), 1 Zeile in `step()`, `birthMult` im Geburtswurf.
- `shared/protocol.ts`: `BuildingKind` + `mine|kiln|smelter`, `SmithyView.smelting?`, Nachrichten `cart` und `heart`, `CartTrip`.
- `server/smithy.ts`: Schmelzen am Rennofen (falls vorhanden), `smelting` in `view()`.
- `client/ui3d.ts`: Import, `KIND`/`KIND_ICON`-Einträge, `updateSitePanel(b)` im Gebäudepanel, `drawSiteMarks()` in der Minikarte.
- `client/main3d.ts`: Import, `TransportFx`, Klick/Knopf-Navigation, `case "cart"/"heart"`, `transportFx.update(...)` vor `world.frame`, `__city.transportFx`.
- `client/three/buildings.ts`: `isSiteKind → buildSite`. `client/three/people.ts`: `HAND_CART` (Import + 2 Zeilen). `client/three/smithy3d.ts`: Hütte/Holzstapel entfernt. `client/smithy.ts`: `siteButtons()`. `client/style3d.css`: Block `[Transport]` am Ende.

## Test
**Offline** (KI aus, 120 Tage ab Live-Stand Jahr 6 Tag 205, 92 Einwohner, 3 Seeds; `scratchpad/transport/offline.ts`):

| | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| Herzchen gesamt / je Nacht | 144 / 1,20 | 133 / 1,11 | 138 / 1,15 |
| Häuser mit Herzchen / max. je Haus | 19 / 15 | 18 / 16 | 19 / 13 |
| Uhrzeit (21 / 22 / 23 / 0 Uhr) | 4 / 33 / 55 / 52 | 6 / 35 / 46 / 46 | 9 / 36 / 56 / 37 |
| Karren gesamt / je Tag | 621 / 5,2 | 640 / 5,3 | 619 / 5,2 |
| Stämme / Garben / Mehl / Werkzeug / Nägel / Erz / Kohle | 308 / 148 / 104 / 42 / 10 / 7 / 2 | 315 / 156 / 104 / 42 / 11 / 7 / 5 | 313 / 143 / 104 / 42 / 7 / 7 / 3 |
| verworfen (Deckel/Route belegt) | 47 | 71 | 65 |
| Geburten (mit / ohne birthMult) | 1 / 1 | 1 / 1 | 3 / 3 |
| verdächtige Chronik-Einträge | 0 (Treffer des Suchmusters stammen aus seelen.ts/drama.ts) | 0 | 0 |

Dazu kommen die Schubkarren aus dem Tragezustand (Bauern mit Korn zur Mühle, Müller mit Mehl, Holzfäller, Bergleute mit Erz, Köhler mit Kohle) – je nach Tageszeit 0–4 gleichzeitig.
Erz- und Kohlefahrten sind selten, weil die Kette im Live-Stand gesättigt ist (Erz 30 = Lager voll, Eisen 12 = Höchstbestand); sie folgen den echten Mengen.
Vergleich ohne Transport/Nähe (Seed 1): gleicher Werkzeugschnitt (0,89 → 0,64 in 120 Tagen, auch ohne dieses Modul – liegt an der Ausgaberegel der Schmiede), gleiche Bevölkerung.

**Live-Kopie** auf Port **8447** (8445 war von einem fremden Prozess `lineup-server.ts` belegt): KI aus für Screenshots, dann etwa 2 Minuten mit Jeff + LLM (87 Jeff-Entscheidungen, 7 Karren, keine Fehler aus den neuen Modulen; LLM-Timeouts vom geteilten vLLM).
Screenshots in `/tmp/claude-1001/s/436387090875/scratchpad/transport/`: `mine3.png` (Grube), `kiln1.png`/`panel_kiln.png` (Köhlerei + Panel), `ofen1.png`, `ofen_glow.png` (Rennofen, glühend erzwungen), `far1.png` (Ortsschilder von weitem), `goto_mine.png` (Knopf „Zur Grube“ → Kamera + Panel), `dash.png` (Knöpfe), `hand3.png` (Schubkarre mit Garben), `demo1.png`/`demo2.png` (Ochsenkarren, eingespielte Testfahrten), `heart1.png` (Herzchen, eingespielt), `heart_live.png` (echtes Herzchen um Mitternacht, Live-Kopie), `minimap_zoom.png` (Minikarten-Symbole).

## Bekannte Lücken
- Der Fuhrknecht/Schubkarren-Knecht der Server-Fahrten ist eine anonyme Figur, kein Dorfbewohner.
- Karren fahren durch andere Karren und Leute hindurch; an Kreuzungen wird nur weich gedreht.
- Ein neu verbundener Client sieht laufende Fahrten nicht (nur neue).
- Erz/Kohle-Fahrten sind bei voller Kette selten (folgen der echten Produktion).
- `naehe.ts` speichert den letzten Moment nicht (nur Abstand und Geburtsbonus betroffen).
- Das Grubenhaus sitzt im engen Felsenkessel bei (9,44); die Bäume südlich davon verdecken es von sehr flachen Blickwinkeln teilweise.
