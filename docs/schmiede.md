# Schmiede & Produktionskette (Stufe 1): server/smithy.ts

Kette: **Köhler(in)** brennt im Kohlenmeiler Holzkohle aus Holz. **Bergmann/Bergfrau** hauen Erz in der Erzgrube.
Der **Schmied** schmilzt daraus im Rennofen Eisen und schmiedet Werkzeug, Nägel/Beschläge und Spieße.
Alles steckt in `server/smithy.ts` (Klasse `Smithy`, `sim.smithy`). In den gemeinsamen Dateien stehen nur kleine Haken, markiert mit `[Schmiede]`.

## API für andere Module (z. B. server/houses.ts)
```ts
const sm = (sim as any).smithy;
sm?.have?.("naegel")        // number: Vorrat (Nägel in Stück)
sm?.take?.("naegel", 150)   // boolean: true = abgezogen. false = nicht genug da; dann wird nichts abgezogen und der Bedarf vorgemerkt, der Schmied schmiedet bevorzugt Nägel
sm?.toolMult?.(agent)       // 0.86..1.14: Werkzeug-Faktor für die Arbeitsleistung (1 bei Berufen ohne Werkzeug)
sm?.wear?.(agent, 0.01)     // Werkzeug zusätzlich abnutzen
sm?.huntBonus?.(n)          // drama.ts Wolfsjagd: +0..0.16 Erfolgschance durch Spieße
```
- Güter: `"holzkohle" | "erz" | "eisen" | "werkzeug" | "naegel" | "spiesse"`.
- Nägel werden in Stück gezählt. Richtwerte: ein Hausbau etwa 150, eine Ausbesserung etwa 40. Ein Eisen ergibt 60 Nägel.
- Startvorrat bei alten Spielständen: 6 Holzkohle, 3 Eisen, 1 Werkzeug, 300 Nägel, 3 Spieße.

## Was gebaut wurde
**Kohlenmeiler**
- Der Platz wird automatisch gesucht: offener Boden am Waldrand nahe der Holzfällerhütte, mit Abstand zu Gebäuden. Im Live-Stand liegt er bei Kachel (5,25).
- Ablauf:
  - Phase *schichten*: Köhler schlagen Knüppelholz (2,6 Holz pro Stunde × Werkzeug), Holzfäller liefern ab und zu je 5 Holz.
  - Bei 60 Holz wird der Meiler entzündet. Phase *brennt*: 5 bis 7 Tage.
  - Phase *kuehlt*: 1 Tag.
  - Danach bricht der Köhler den Meiler auf. Ertrag: 0,5 Holzkohle pro Holz, also etwa 30 Körbe.
- Nachtwache: Ein Köhler wacht von 20:30 bis 22:30 am Meiler und schläft dann in der Köhlerhütte daneben.
- Brandrisiko pro Nacht: 0,6 % mit Wache, 7 % ohne Wache. Ein Brand vernichtet etwa 65 % der Kohle und kommt per `addChron` in die Chronik.

**Erzgrube am Felsenhang**
- Der Ort ist eine Felswand im SW-Felsmassiv (Kachel 11,42, Eingang 11,43). Gewählt wurde er, weil das Land-Modul den Steinbruch am Felsenkopf (109,83) noch nicht erkundet hat und er zu weit weg liegt.
- Ertrag: 0,27 Erz pro Stunde × Werkzeug × Geschick.
- Die Arbeit ermüdet (−0,07 Energie pro Schicht).
- Unfälle: 0,35 % pro Schicht von 100 Minuten. Folgen: `drama.injured` für 3 bis 8 Tage, Angst bei Freunden, ein `story`-Eintrag.
- Bergleute karren Erz zur Schmiede (Trageteil `ore`).

**Esse**
- Verhüttung: 2 Erz + 2 Holzkohle ergeben 1 Eisen.
- Schmieden: 1 Eisen + 0,5 Holzkohle ergeben 1 Werkzeug, 60 Nägel oder 2 Spieße.
- Reihenfolge der Aufträge:
  1. offene Bestellungen
  2. Spieße bei Wölfen
  3. Nägel bei Mangel oder unter 200 Stück
  4. kleiner Vorrat
- Ohne Eisen flickt der Schmied verschlissenes Werkzeug. Das bringt höchstens auf 0,55, nie auf „neu“.
- Solange es kein eigenes Erz gibt, bringt ein Händler alle 6 Tage 2 Eisen aus der Stadt für 18 Taler (Schmied und Kasse zahlen).
- Überschuss über den Höchstbeständen geht an fremde Händler (Taler für Schmied und Kasse).

**Werkzeug**
- Gilt für Bauern, Holzfäller, Bergleute und Köhler. Zustand 0..1, gehärtet 1,15.
- Abnutzung: 0,005 pro Werktag, gehärtet ×0,6.
- Wirkung: Faktor `0,86 + 0,24·q` auf den Bauernertrag, das geschlagene Holz und das Erz.
- Bestellung: unter 0,3 bestellt der Haushalt ein neues Werkzeug. Die Schmiede gibt Bestellungen und stark abgenutztes Werkzeug (unter 0,45) aus, höchstens 3 pro Tag. Preis: 6 Taler an den Schmied.
- **Eichenrinde**: Ist ein lebender Schmied vom Gesetz „eichenrinde“ (knowledge.ts) überzeugt, gibt es gehärtetes Werkzeug. Das erste Mal steht per `addChron` in der Chronik.

**Spieße**
- `drama.huntEnd` erhöht die Erfolgschance der Wolfsjagd um bis zu 0,16.
- Bei 35 % der Jagden bricht ein Spieß.

**Dorfrat**
- Antrag „smithy_meiler“ (40 Taler aus der Kasse): wenn Holzkohle unter 10 oder das Werkzeug im Schnitt unter 0,6 ist.
- Danach Antrag „smithy_grube“ (90 Taler), frühestens 8 Tage nach dem Meiler-Antrag und nur bei Eisen unter 6.
- Priorität 4, solange Eisen fehlt, sonst 3. Antragsteller ist der beste Schmied.
- Nach einer Ablehnung wird 45 Tage lang nicht neu gefragt.

**Arbeitskräfte**
- Ziel: 1 Köhler, sobald der Meiler steht (2 bei Kohlemangel und offener Grube). 1 Bergmann, sobald die Grube offen ist (2 bei Erzmangel).
- Herkunft nur aus Berufen mit Überhang: Holzfäller über 2, Bauern über 18 % der Einwohner, Händler über 2, Weber über 1. Alter 17 bis 50, keine Lehrlinge, keine Verletzten.
- Gefragt wird die am besten geeignete Person (Temperament). **Jeff entscheidet** über `ai.chooseLater` (ja/nein). Ohne KI gilt die Regel: Ja mit der Wahrscheinlichkeit der Eignung. Wer ablehnt, wird 60 Tage lang nicht wieder gefragt.
- Abbau: Bei vollem Lager (Erz über 20 oder Kohle über 30) geht die zweite Kraft in den alten Beruf zurück. Bei knappen Rationen (`land.ration > 0`) gehen die neuen Arbeiter zurück aufs Feld (Bergleute zuerst), und 30 Tage lang wird niemand neu eingestellt.

**Chronik**
- `addChron` (einmalig oder selten): erster Meiler, erste Holzkohle, erstes Erz, erstes Eigeneisen, gehärtetes Werkzeug, Meilerbrand, Einstellungen.
- `story` mit Abklingzeiten: neuer Meilerbrand (20 T.), Kohle gezogen (25 T.), neues Werkzeug je Person (30 T.), Werkzeugbitte (40 T.), Grubenunglück (20 T.), Eisenkauf (45 T.), Antrag (30 T.), Rückkehr in den alten Beruf (30 T.).

**Client**
- Übersicht: Kasten „Schmiede & Waren“ (`client/smithy.ts`).
- Personenpanel: Zeile „⚒ Sense: abgenutzt“ mit Balken.
- 3D (`client/three/smithy3d.ts`):
  - Meiler: Holzstoß, dann Erdkuppel mit Grassoden und Rauch, Glut bei Brand. Dazu Köhlerhütte und Holzstapel.
  - Erzgrube: Stollenmund mit Türstock, Felsbrocken, Erzhaufen, Hunt (Karren).
  - Funken am Amboss, solange ein Schmied arbeitet.
  - `people.ts`: Trageteile Erzkorb und Kohlesack, Keilhaue und Schaufel, Bergmannsgugel und Köhlerkappe.

## Haken in gemeinsamen Dateien (alle `[Schmiede]`)
- `server/sim.ts`: Import; `SaveState.smithy`; Feld `smithy`; Hemdfarben und Hüte; `workplaceFor`; `decide` (`smithy.preDecide` nach `life.preDecide`); `workTask` (nach Land); Bauernertrag `* this.smithy.toolMult(a)`; `daily`; `stats.smithy`; `detail`; `save`/`load`.
- `server/drama.ts` `huntEnd`: Spieß-Bonus (eine Zeile, in try/catch).
- `shared/protocol.ts` (nur ergänzt): Job `charcoaler|miner`, carrying `ore|charcoal`, `Stats.smithy?: SmithyView`, `AgentDetail.werkzeug?`.
- `server/speech.ts` (JOB_DE / JOB_DE_F: Köhler/Köhlerin, Bergmann/Bergfrau), `client/labels.ts`, `client/sprites.ts` (Tragefarben).
- `client/ui3d.ts` (3 Zeilen), `client/main3d.ts` (3 Zeilen), `client/style3d.css` (`#dashSmithy`), `client/three/people.ts`.

## Test (offline, KI aus, 120 Tage ab Live-Stand Jahr 5 Tag 156)
| | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 3 ohne Schmiede |
|---|---|---|---|---|---|
| Einwohner (Start 78) | 83 | 83 | 84 | 81 | 81 |
| Nahrung Tag 120 (Start 2759, Minimum) | 29 512 (2644) | 28 812 (2641) | 27 258 (2666) | 25 262 (2630) | 25 902 (2666) |
| Meiler / Grube | ja / abgelehnt | ja / ja | ja / ja | ja / ja | – |
| Brände, Holzkohle gesamt | 0, 60 | 0, 173 | 1, 188 | 0, 149 | – |
| Erz / Eisen geschmolzen / Eisen gekauft | 0 / 0 / 34 | 105 / 37 / 14 | 128 / 49 / 8 | 106 / 38 / 14 | – |
| Werkzeug gemacht / ausgegeben | 22 / 20 | 26 / 21 | 27 / 21 | 25 / 22 | – |
| Nägel gemacht / entnommen (Häuser) | 720 / 590 | 420 / 310 | 840 / 580 | 720 / 500 | 0 / 300 (dann leer) |
| Werkzeug im Schnitt (Start ≈0,6) | 0,99 | 0,93 | 0,94 | 0,95 | 0,57 |
| Köhler / Bergleute (Spitze, am Ende) | 1/0, 1/0 | 2/2, 1/1 | 2/2, 1/1 | 2/2, 1/1 | – |
| Bauern / Holzfäller am Ende (Start 16/4) | 16/3 | 15/3 | 16/3 | 16/3 | 16/5 |

Nachtwachen nach dem Umbau zur Köhlerhütte: 40 von 40 und 31 von 31 Nächten bewacht. Grubenunfälle: 0 bis 1 in 120 Tagen.
Typischer Zeitplan: Meiler-Antrag am Tag 1, angenommen nach etwa 12 Tagen, erste Kohle nach etwa 22 Tagen, Grube und erstes Eigeneisen nach etwa 30 bis 40 Tagen.

Live-Kopie auf Port 8442 mit Jeff und LLM: etwa 7 Dorftage ohne Fehler aus dem Modul. Die LLM-Timeouts im Log stammen vom geteilten vLLM.
Screenshots: `/tmp/claude-1001/s/436387090875/scratchpad/schmiede/{meiler,pit,dash,panel}.png`.
Skripte: `offline.ts` (Tuning), `scenario.ts` (Meiler und Grube erzwingen, Speichern und Laden, alter Spielstand, take/have), `ui.ts` (Übersicht und Panel).

## Bekannte Lücken
- Stufe 1 hat noch kein Holz als Gut. Der Holzfäller-Ertrag zählt nur als Meilerholz.
- Bauhelfer nutzen ihr Werkzeug nur ab, wenn houses.ts `wear()` aufruft.
- Die Erzgrube liegt am SW-Felsmassiv („Felsenhang“) und nicht am fernen Felsenkopf.
- Meiler und Grube sind keine `Building`-Objekte. Sie blockieren keine Kacheln und haben kein Gebäudepanel. Im Client werden sie nur aus `stats.smithy` gezeichnet.
- Bei Vollbeständen ist die Kette übersättigt (Erz 30, Eisen 12 bis 14). Der Abbau auf 1+1 Arbeiter greift, aber erst nach etwa 20 Tagen.
- Die Jeff-Entscheidung beim Einstellen ist nur in der Live-Kopie gelaufen. Ob dort tatsächlich jemand per Jeff eingestellt wurde, ist nicht einzeln geprüft.
