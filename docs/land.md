# Land & Nahrung

Auftrag: „gebe die Möglichkeit mehr Land zu erkunden, ich glaube dass die niedrigen Vorräte daran liegen“.
Live-Stand beim Start: Jahr 5, Frühling, 70 Bewohner, Vorräte rund 29, nach einem Hochwasser.

## 1. Diagnose (Originalcode, offline, KI aus, 360 Tage ab Live-Spielstand)

So wurde die Nahrung vorher erzeugt:

- Bauern erzeugten `0.03 × Saisonfaktor` pro Minute, solange sie draußen arbeiteten. Die Saisonfaktoren:

  | Frühling | Sommer | Herbst | Winter |
  |---|---|---|---|
  | 0.4 | 1.2 | 2.6 | 0 |

  Dazu kamen +15 % je bekanntem Nahrungsgesetz. **Die Zahl der Feldkacheln spielte keine Rolle.** Es gab 332 Felder für 15 Bauern, also rund 22 je Bauer.
- Bäcker erzeugten etwa 7 pro Tag.
- Verbrauch: etwa 1,75 Rationen pro Person und Tag. Babys kosten zusätzlich etwa 17–20 pro Tag (11 Kinder unter 3 Jahren).
- Verderb: 0,2 % des Vorrats pro Tag, im Winter also etwa 40 pro Tag.

Tagesbilanz je Saison:

| Saison | Bauern-Ertrag/Tag | Netto/Tag |
|---|---|---|
| Frühling | 72 | −58 |
| Sommer | 200 | +49 |
| Herbst | 379 | +241 |
| Winter | 0 | −125 |

**Land war nicht der Engpass.** Die Ursachen der niedrigen Vorräte:

- Die Bevölkerung wuchs von 50 auf 70 (31 Kinder). Die Zahl der Bauern stieg nur von 13 auf 15.
- Im Winter wird nichts erzeugt, im Frühling nur 0,4.
- Die Ernte aus Jahr 4 brachte etwa 12 000 Rationen. Bei damals 59–65 Bewohnern und weniger Wissen reichte das nicht für Winter und Frühling, die etwa 20 000 brauchen.
- Das Hochwasser an Tag 72 verschärfte die Lage.

Offline (alter Code) fiel der Vorrat bis Ende Frühling auf etwa 36 und es gab 15 Hungertage. Gleichzeitig lagen rund 6800 Taler ungenutzt in der Gemeinschaftskasse.

## 2. Was gebaut wurde

### Server: `server/land.ts` (neu, Klasse `Land`)

**Größere Welt**

- Die Karte wächst von 64×48 auf **128×96** (`extendWorld`). Der alte Bereich behält alle Koordinaten (Offset 0) und wird unverändert übernommen. Gebäude, Agenten, Felder und Straßen bleiben also gültig.
- Die neue Wildnis entsteht deterministisch aus dem Seed:
  - Grat mit Pass nach Osten
  - Osttal mit Bach
  - Weiher südlich am Fluss
  - Felsenkopf (SO), Hügel im SW und Norden
  - Nordwald und Tannenwald
- Die Straßen werden per A* von den alten Ost- und Süd-Enden bis zum Kartenrand fortgesetzt.

**Orte (14 beim Live-Seed)**

| Art | Orte | Nutzen |
|---|---|---|
| Fruchtbares Land | Lichtung am Erlenbach, Auwiese am Weiher, Sonnenhang, Talgrund im Osttal | rodbar zu Äckern, je max. 44 Felder |
| Beeren | Beerenschlag am Nordwald, Brombeerhang | Sammeln |
| Pilze | Pilzgrund im Tannenwald | Sammeln |
| Jagd | Wildwechsel am Grat, Hirschsuhle im Tannenwald | Jagdgründe für life.ts-Jäger, Ertrag ×1,4 |
| Fischgründe | Fischgrund am Weiher, Forellenbach | Fischen |
| Lehm und Stein | Lehmgrube, Steinbruch | Taler für Arbeiter und Kasse |
| Ruine | Alte Burgruine | einmaliger Fund von 15–40 Talern, Beobachtung |

**Nebel / Erkundung**

- Die bekannte Fläche wird als Bitmaske (`known`, base64) gespeichert. Anfangs bekannt sind das alte Brett und ein ausgefranster Rand.
- Erkundet wird über die bestehende Aktivität „erkundet die Gegend“:
  - `explorePool` liefert Ziele an der Nebelgrenze.
  - Jäger, Holzfäller, Sammler und Fischer decken unterwegs ebenfalls Land auf.
- Ein rollendes Budget (13 Kacheln pro Tag, Obergrenze 52) hält das Tempo auf **rund 53 % nach einem Jahr**.
- Funde kommen in die Chronik:
  - `addChron` für den ersten Ort jeder Art, für fruchtbares Land und für die Ruine
  - sonst `story`

**Felder zählen jetzt**

- Der Bauernertrag wird multipliziert mit `1.582·(1−exp(−(Felder/Bauern)/22))`, mit abnehmendem Ertrag. Beim alten Stand (332/15) ergibt das ≈ 1,0, die Dorfbalance bleibt also erhalten.
- Mehr Bauern ohne mehr Land bringen weniger je Kopf.
- Bei voller Rodung von 2–3 Orten (+82–125 Felder) steigt der Faktor auf 1,04–1,15.

**Rodung**

- Der Dorfrat stimmt über die externe Motion `land_rodung` ab. Ohne Drama-Modul beginnt die Rodung direkt.
- Holzfäller und Bauern roden: 950 Arbeitsminuten pro offene Kachel, 1900 pro Waldkachel.
- Bauern roden vor allem im Winter und Frühling.
- Je 8 Kacheln werden zu Feldern mit Weizen; die erste Charge bekommt einen Karrenweg zur nächsten Straße.
- Der Abschluss steht in der Chronik („Neues Ackerland: …“).

**Neue Tätigkeiten**

- **Fischen**: im Winter für Bauern; in Hungerzeiten öfter.
- **Beeren und Pilze sammeln**: saisonal, auch für Kinder ab 9 und in der Freizeit.
- **Stein und Lehm**: für Holzfäller und Schmiede.

**Hungerhilfe**

- **Rationierung**:

  | Stufe | Auslöser | Portion | Hunger |
  |---|---|---|---|
  | 1 | Reserve < 9 Tage oder Deckung bis Sommer < 55 % | 0,75 | 0,05 |
  | 2 | Reserve < 4 Tage | 0,55 | 0,1 |

- **Kornkauf**:
  - Der Dorfrat stimmt über die Motion `land_korn` ab (prio 5). Preis 0,4 Taler je Ration.
  - Der Kornwagen kommt nach 1–2 Tagen.
  - In höchster Not (Reserve < 3 Tage) kauft der Rat ohne Abstimmung.
  - Der „Rechenmeister“ aus figures.ts bestellt über dieselbe Motion. Es gibt also nie einen Doppelkauf.
- **Kornspeicher**: Nach wiederholter Not stellt der Rat einen Antrag über das bestehende Projekt `kornspeicher` aus drama.

### Hook-Zeilen in gemeinsamen Dateien

Alle Hook-Zeilen sind mit `[Land]` markiert.

**`server/sim.ts`**

| Stelle | Hook |
|---|---|
| Feld / initFresh | Feld `land`; `initFresh` ruft `land.load()` |
| `load` | `land.load(s.land)` |
| `save` | `land: land.save()` |
| `indexWorld` | Nebel-Kacheln werden ausgefiltert, Felder ausgenommen |
| `step` / `daily` | `land.step()` / `land.daily()` |
| Bauernertrag | `× land.farmYield(a)` |
| `eat()` | `land.portion()` |
| `workTask` | `land.workTask` |
| `decide` | `land.freeTime` |
| Erkundung | `land.explorePool` |
| `placeOf` | `land.placeName` |
| `stats` | `land: land.view()` |

**Weitere Dateien**

- `server/life.ts`: Der Jäger nutzt `land.huntPool(a)` mit Ertragsbonus.
- `shared/protocol.ts` (nur Zusätze):
  - `WorldMap.known?`
  - `Stats.land?`
  - `LandView`, `PlaceKind`
  - ServerMsg `{type:"fog"}`

### Client

- **`client/three/terrain3d.ts`**:
  - Die Bekannt-Textur `uKnown` erzeugt dunklen, bläulichen Dunst über unbekanntem Land.
  - Auch die Minimap zeigt den Nebel.
  - `setKnown`/`isKnown`.
  - Ohne `known` (alter Server) gilt alles als bekannt.
- **`client/three/water.ts`**: Dunst auf dem Wasser.
- **`client/three/props.ts`**:
  - Instanzierte Props in Chunks von 20×20 Kacheln.
  - Ab etwa 28 Einheiten Kamera-Abstand werden Low-Poly-Varianten (LOD) gezeigt, nur bei großer Karte.
  - Props im Nebel werden abgedunkelt.
- **`client/three/scene.ts`, `camera.ts`, `api.ts`**:
  - `setKnown`, LOD-Update pro Frame.
  - Maximaler Zoom skaliert mit der Kartengröße.
- **`client/main3d.ts`**: Nachricht `fog`.
- **`client/land.ts`** (neu):
  - Übersichts-Box „Land & Nahrung“: erkundet %, Felder, Ertrag je Bauer, Reichweite der Vorräte, Rationen, Rodung, entdeckte Orte.
  - Orts-Rauten auf der Minimap.
  - Eingebunden in `ui3d.ts` und `style3d.css`.

## 3. Bilanz vorher/nachher

Alle Läufe: offline, KI aus, 360 Tage ab Live-Spielstand (Jahr 5 Tag 76).

| Lauf | Hungertage (Vorrat < Bevölkerung) | Vorrat Ende | Bevölkerung | Erkundet | Kornkäufe |
|---|---|---|---|---|---|
| alt, Seed 0 | 15 | 18,4k | 70→86 | – | – |
| alt, Seed 1 | 15 (1 Hungertod) | 9,7k | 70→96 | – | – |
| alt, Seed 2 | 15 | 19,1k | 70→89 | – | – |
| neu, Seed 0 | 1 | 9,4k | 70→87 | 53,5 % | 2 |
| neu, Seed 1 | 1 | 16,6k | 70→90 | 53,2 % | 2 |
| neu, Seed 2 | 1 | 18,3k | 70→85 | 53,9 % | 2 |
| neu + Missernte (Tag 185), Seed 0 | 1 | 5,8k | 87 | 53 % | 6 |
| alt + Missernte, Seed 0 | 15 | 11,1k | – | – | – |

**Neu, ohne Krise:**

- Der erste Kornwagen kommt sofort, als Notkauf ohne Abstimmung: 2520 Rationen für 1008 Taler. Danach gibt es nur 2–3 Rationstage.
- Saisonverlauf: Vorrat etwa 2,2k am Sommeranfang, 27–31k am Winteranfang, 15–22k Ende Winter. Es bleibt also eine Winterreserve.
- Zusätzliche Nahrung pro Jahr:

  | Quelle | Rationen pro Jahr |
  |---|---|
  | Fisch | 1,6–1,9k |
  | Beeren | 1,4–1,6k |
  | Pilze | 0,7–1,1k |
  | Kornkauf | 4,5k |

- Gerodet werden 2 Orte, also +82–84 Felder; der Ertragsfaktor liegt bei 1,03–1,13.
- Keine Hungertoten.

**Mit Missernte:** Der Rat kauft mehrmals Korn (etwa 4900 Taler). Es gibt trotzdem nur einen Hungertag.

## 4. Leistung (headless Chromium, 1400×900)

| Ansicht | vorher (64×48) | nachher (128×96) |
|---|---|---|
| Dorf nah (26,23, Abstand 14) | 17,6 fps, 2,78 M Dreiecke, 420 Aufrufe | 19,7 fps, 3,09 M Dreiecke, 578 Aufrufe |
| Rodung nah (34,62, Abstand 22) | – | 14,5 fps, 3,31 M Dreiecke |
| Übersicht Abstand 85 | 12,7 fps, 3,10 M Dreiecke | 12,8 fps, 2,13 M Dreiecke |
| ganze Karte, Abstand 120 | 14,0 fps (alte Karte) | 9,2–10,4 fps, 2,35 M Dreiecke, ~1100–1350 Aufrufe |

Nah und mittel bleibt die Leistung gleich gut. Nur die Gesamtansicht der viermal so großen Karte ist langsamer, weil es dort mehr Draw-Calls durch Chunks gibt.

## 5. Tests

- Laden ist deterministisch: zweimal laden ergibt identisches Terrain, Props und Orte.
- Der alte Bereich bleibt unverändert: 0 geänderte Kacheln, alle 1926 alten Props sind erhalten.
- Gebäude und Agentenpositionen sind identisch.
- Speichern und Neuladen erhalten Nebel, Orte und Rodung.
- Eine neue Welt (`initFresh`) läuft.
- Testserver mit KI (Port 8451, 60×): keine Fehler, Nebel-Nachrichten kommen an.
- `tsc` ist sauber.

## 6. Bekannte Lücken

- Nach jeder Rodungs-Charge wird `init` neu gesendet. Das ist selten, aber ein vollständiges Karten-Update.
- Der Nord- und Westrand der Karte bleibt der alte Rand. Gewachsen ist sie nach Osten und Süden, damit sich keine Koordinaten verschieben.
- Das Erkundungsbudget wird nicht gespeichert. Nach einem Neustart beginnt es mit 30.
- Der 2D-Client ist ungetestet.
- Die Ruine besteht nur aus Steinprops.
- In `land.ts` stehen noch `rv:*`-Debug-Zähler in den Statistiken (harmlos).
