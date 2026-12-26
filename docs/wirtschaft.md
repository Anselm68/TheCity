# Wirtschaft – echte Güter statt pauschaler Nahrung

Auftrag des Besitzers: „Die Erzeugung von Nahrung soll wirklich geschehen und nicht pauschal pro Einwohner. Werkzeug muss hergestellt werden und so weiter.“

Modul: `server/economy.ts` (class `Economy`, im Spielstand als `economy`). Es ist das einzige Warenlager des Dorfes und die Produktionsmaschine. Die Waren der Schmiede liegen im selben Objekt.

## Güter

korn, mehl, brot, fleisch, fisch, gemuese, kaese · holz, bretter, stein, lehm, sand · ziegel, kalk, glas · wolle, flachs, tuch · holzkohle (Alias `kohle`), erz, eisen, werkzeug, naegel (Stück), spiesse.
Aliase: `kohle`→holzkohle, `milch`→kaese.

### API für andere Module

```ts
s.economy.stock(): Record<Good, number>
s.economy.has(good, n): boolean
s.economy.take(good, n): boolean   // alles oder nichts; ein Fehlschlag merkt sich den Bedarf (want)
s.economy.add(good, n, src)        // Produktion von außen (Jagd, Land, …)
s.economy.demand(good): number     // offener Bedarf, erscheint im Dashboard als Mangel
s.economy.need(good, n)            // Bedarf anmelden, ohne zu nehmen (Haus-Stufen, Haushalte)
```

Wohnen (housing) nutzt holz, bretter, stein, naegel, werkzeug, ziegel, kalk, glas, tuch, brot, genau mit diesen Namen.

## Nahrung

- `s.food` bleibt die Summe der essbaren Güter in Rationen (korn 0.75, mehl 0.9, brot 1, fleisch 1.2, fisch 1, gemuese 0.7, kaese 1.1). Ändert fremder Code `s.food`, verrechnet `economy.step()` die Differenz anteilig mit den essbaren Gütern (`sync()`). Damit funktionieren alle alten Leser und Schreiber von `s.food` weiter.
- Jedes Gut verdirbt mit eigener Rate pro Tag (brot 3 %, fisch 2.5 %, fleisch 1.2 %, gemuese 0.6 %, kaese 0.2 %, mehl 0.15 %, korn 0.08 %). Der Kornspeicher halbiert den Verderb von Korn und Mehl. Der pauschale Zuwachs von +0.15 %/Tag in drama.ts gilt nur noch ohne Economy.
- Gegessen wird eine Mahlzeit nach Vorliebe und Abwechslung (brot > fleisch > kaese > fisch > gemuese > mehl > korn), das Saatkorn bleibt liegen. Wer abwechslungsreich isst, ist etwas besser gelaunt (+0.03). Wer immer dasselbe isst, ist schlechter gelaunt (−0.04) und hat die Erinnerung „Schon wieder nur Brei“.

## Felder im Jahreslauf

Die Feldkacheln werden in Äcker mit höchstens 10 Kacheln aufgeteilt. Zustände: brach → pflügen (ab Tag 6) → säen (bis Tag 100, ab Tag 72 mit Abzug) → wachsen (Korn 135 Tage, Gemüse 100, Flachs 110), dabei jäten → reif → ernten. 24 Tage nach der Reife beginnt die Frucht zu faulen, nach 60 Tagen ist sie verloren. Im Winter liegen die Felder als Stoppeln brach.

Arbeit gibt es nur, wenn ein Bauer auf dem Acker steht. Arbeit pro Kachel: Pflügen 260 min, Säen 110, Jäten 130, Ernten 360. Ohne Werkzeug läuft die Arbeit mit 35 %.

Ertrag pro Kachel: Korn 115, Gemüse 180, Flachs 26, jeweils mal Qualität. Die Qualität hängt vom Jäten, vom Wetter des Jahres (0.82–1.12), von Ackergesetzen, von der Brache (Gesetz „brache“: ein Siebtel ruht, im Jahr darauf ×1.45), von der Mondsaat und von verspätetem Säen ab. Eine Seuche (harvest_fail) setzt die stehende Frucht auf ×0.45–0.7, sonst verlieren die Vorräte 12 % (30 %, wenn nichts auf dem Feld steht).

Korn geht zur Mühle (Müller: Korn → Mehl), dann zum Bäcker (Mehl → Brot, ×1.15). Jäger liefern Fleisch, Fischer, Beeren und Wald (land.ts) liefern Fisch und Gemüse. Kühe im Stall geben Käse, Schafe Wolle, der Weber macht daraus Tuch.

## Werkzeug und Baustoffe

- Jeder werktätige Beruf braucht ein Werkzeug (`smithy.usesTool`). Es nutzt sich ab, und ohne Werkzeug ist die Arbeit 35 % so schnell. Die Schmiede macht Werkzeug nur aus Eisen und Holzkohle (Kette aus smithy.ts).
- Holzfäller schlagen Holz. Wenn Stein knapp ist, lesen sie auch Steine. Der Zimmermann (neuer Beruf `carpenter`) macht aus Holz Bretter, der Steinbruch aus land.ts liefert Stein und Lehm.
- Werkstätten (neue Gebäudearten mit 3D-Modell und Kartenzeichen) beschließt der Dorfrat, sobald das Dorf groß genug ist:
  - Ziegelei `brickworks`: ab 55 Einwohnern, Ziegler, Lehm + Brennstoff → Ziegel
  - Kalkbrennerei `limekiln`: ab 70, Kalkbrenner, Stein + Brennstoff → Kalk
  - Glashütte `glassworks`: ab 90, Glasmacher, Sand + Holzkohle → Glas

  Die Schwelle sinkt auf ×0.75, wenn schon Bedarf da ist. Gebaut wird, sobald das Material da ist.

## Arbeitsmarkt

`economy.demandTable()` rechnet aus, wie viele Leute jeder Beruf braucht:
- Bauern nach Feldfläche
- Müller ab 25 Einwohnern
- Bäcker je 70 Einwohner
- Schmiede je 32 Werkzeugnutzer
- Holzfäller
- Zimmermann ab 30 Einwohnern
- Jäger, Heiler je 40 Einwohner, Weber, Händler, Gelehrte, Wache
- Werkstattberufe, sobald die Werkstatt steht

Mangelberufe werden bevorzugt. Wer volljährig wird, wählt seinen Beruf nach `pickJob` (life.ts/sim.ts comeOfAge, Zuzug). In überbesetzte Berufe kommen keine Lehrlinge (`jobDemand` −2).

Umschulung: Täglich (bei großem Überhang) oder alle 3 Tage wird ein Arbeiter aus einem überbesetzten Beruf gefragt (Jeff `chooseLater`, mit Regel als Rückfall). Die Chronik meldet das höchstens alle 12 Tage. Bauern werden nie abgezogen.

## Sichtbar

- Übersicht: Box „Lager & Wirtschaft“ (`client/economy.ts`, `#dashEcon`) mit Rationen je Kopf, Reichweite in Tagen, Ernte, Lager nach Gruppen mit ± gegenüber gestern, einem Balken der Feldzustände, Berufen (vorhanden/benötigt) und Mangel.
- Felder: Das Protokoll hat neu `Stats.economy.fields` (ein Zeichen je Feldkachel, zeilenweise). Der Client färbt die Kacheln danach: gepflügt braun → grüne Keime → hoch/grün → golden → überreif/faulig → Stoppeln.
- Karte: Werkstätten als Zeichen, Gebäude-Labels Ziegelei/Kalkbrennerei/Glashütte.
- Chronik (mit Abklingzeiten): erste Saat, erstes Mehl/Brot/Bretter, Ernte eingebracht (reich/schlecht), Brotmangel (30 Tage), Werkzeugmangel (30 Tage), Umschulung (12 Tage), Ratsbeschlüsse und Bau der Werkstätten.

## Geänderte Dateien

Neu:
- `server/economy.ts`
- `client/economy.ts`
- `client/three/models/workshops.ts`

Eingriffe (alle mit `[Wirtschaft]` markiert):
- `server/sim.ts`:
  - import, SaveState, Feld
  - indexWorld → onWorldChanged
  - Hemden/Hüte der neuen Berufe
  - workplaceFor, workTask
  - eat → economy.eat
  - step → economy.step (alter pauschaler Verderb entfernt)
  - updateNeeds: pauschales Essen von Bauer und Bäcker ersetzt durch economy.work
  - daily → economy.daily
  - comeOfAge → pickJob
  - harvest_fail → blight
  - stats, save, load
  - populate: 2. Bäcker → Jäger, 2. Händler → Zimmermann
- `server/smithy.ts`: Waren über economy, Werkzeug für alle Berufe, toolMult 0.35 ohne Werkzeug, Migration
- `server/life.ts`: jobDemand → economy, Zuzug pickJob, Jagdbeute als Fleisch (×0.6)
- `server/land.ts`: Nahrungsquellen als echte Güter, Steinbruch liefert stein/lehm
- `server/drama.ts`: Kornspeicher-Zuwachs nur ohne Economy
- `server/speech.ts`, `client/labels.ts`: Berufsnamen
- `shared/protocol.ts` (nur ergänzt): BuildingKind brickworks/limekiln/glassworks, Job carpenter/brickmaker/limeburner/glassmaker, `Stats.economy?: EconomyView`
- Client:
  - `client/ui3d.ts`: Dashboard, Kartenzeichen, KIND-Labels
  - `client/main3d.ts`: setFields
  - `client/three/scene.ts`, `client/three/props.ts`, `client/three/api.ts`: Feldzustände
  - `client/three/buildings.ts`: Werkstattmodelle
  - `client/three/people.ts`, `client/three/people-look.ts`: Werkzeug und Hut der neuen Berufe
  - `client/style3d.css`

## Tests (offline, KI aus)

Siehe Abschnitt „Ergebnisse“ unten. Ausgeführt mit dem Testläufer `scratchpad/wirtschaft/off.ts` (frische Welt bzw. Kopien von Spielständen). Die echte `data/world.json` wurde nicht verändert.

## Bekannte Lücken

- Wagen (transport.ts) fahren kein Korn und kein Brot; der Warenfluss ist abstrakt (ein Lager).
- Werkstätten werden über private Helfer von transport.ts platziert (Cast). Ändert sich dort etwas, muss `placeWorkshop` nachgezogen werden.
- Die alte Welt (Jahr 42, 401 Einwohner) ist nicht auf die neue Wirtschaft abgestimmt. Sie läuft ohne Absturz und schult Schmiede um, hungert im Frühjahr aber knapp (Kornkäufe).
- Fisch verdirbt schnell, deshalb liegt im Lager meist kaum Fisch.
- Tuch entsteht nur in kleinen Mengen (Wolle von 6 Schafen, Flachs nur mit Webern).

## Ergebnisse (offline, KI aus, frische Welt mit 50 Einwohnern, 450 Tage, Seeds 1337/4242/99)

Rationen je Kopf (Mittel über 5 Läufe):

| Zeitpunkt | Rationen je Kopf | Bemerkung |
|---|---|---|
| Frühling J1 (Tag 30) | 130–155 | |
| Sommer J1 (Tag 90–150) | 20–100 | Tiefpunkt vor der Ernte, Kornkäufe des Rats überbrücken |
| Herbst J1 (Tag 180–210) | 200–390 | Ernte ab ca. Tag 150–180 |
| Winter J1 (Tag 270–330) | 100–290 | |
| Frühling J2 (Tag 360–420) | 23–160 | |

- Ernte im ersten Jahr: 10–21 Tausend Korn und 6–11 Tausend Gemüse, verloren 0.
- Hungertote: 0 in 4 Läufen, 1 Einzelfall in 2 Läufen (bei vollem Lager, kein Hungerspiral). Rationierung höchstens an wenigen Tagen.
- Bevölkerung: 50 → 59–86 nach 450 Tagen. Die Bevölkerungsregelung macht das Wohnen-Modul.
- Berufe am Ende (Beispiel mit 86 Einwohnern):

  | Beruf | Anzahl |
  |---|---|
  | Bauern | 13 |
  | Holzfäller | 4 |
  | Händler | 3 |
  | Schmiede | 2 |
  | Gelehrte | 2 |
  | Müller | 1 |
  | Bäcker | 1 |
  | Jäger | 1 |
  | Zimmermann | 1 |
  | Ziegler | 1 |
  | Weber | 1 |
  | Heiler | 1 |

- Ziegelei steht etwa ab Tag 250–330, die Kalkbrennerei danach. Die Glashütte kam in 2 von 5 Läufen (ab 90 Einwohnern bzw. bei Bedarf).
- Lager bleibt begrenzt (Verkauf über Obergrenzen): holz ~550, bretter ~70, stein ≤400, ziegel ~80, naegel ~400, werkzeug 1–5. Das mittlere Werkzeug ist zu 70–95 % erhalten.
- Notfall-Umschulung: Ist Bäcker, Müller, Schmied oder Holzfäller unbesetzt, gibt der am wenigsten gebrauchte Beruf eine Person ab. Vorher konnte der Bäcker wegsterben, danach fehlte das Brot.

Alte Spielstände:
- `backup-pre-haeuser` (Jahr 5, 79 Einwohner), 120 Tage: kein Absturz, 0 Hungertote, Ernte läuft weiter (Felder aus dem Spielstand gelten als gesät).
- Live-Kopie (Jahr 42, 401 Einwohner), 90 Tage: kein Absturz, 0 Hungertote. Aus Schmieden werden Zimmerleute, Bäcker, Jäger, Wache usw. (41 → 23 Schmiede in 90 Tagen). Kornkäufe sind nötig.
- Testserver auf Port 8461 mit KI (Jeff): keine Laufzeitfehler, Umschulung über Jeff, Dashboard und Felder im Browser geprüft.
