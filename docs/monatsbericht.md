# Monatsbericht (Agent „Monatsbericht“)

Ein Bericht pro Dorfmonat (30 Tage), der zeigt, was es im Dorf **Neues** gibt, und streng trennt zwischen
(a) echten Änderungen in der Simulation und (b) Dingen, die es **nur im Gerede** gibt (von Nemotron in den Dialogen erfunden).

## Was gebaut wurde

### Server: `server/monatsbericht.ts` (neu)
- **Monatsgrenze**: Monat = `floor(dayAbs / 30)`, 12 Monate pro Jahr mit alten deutschen Namen, passend zum Dorfkalender
  (das Jahr beginnt im Frühling): Lenzing, Ostermond, Wonnemond, Brachet, Heuert, Ernting, Scheiding, Gilbhart, Nebelung, Julmond, Hartung, Hornung.
  `Monatsbericht.daily()` (aus `Sim.daily()`) merkt den Monatswechsel und schreibt den Bericht über den abgelaufenen Monat.
- **Schnappschuss** (`Snap`, etwa 6 KB in `world.json` unter `monatsbericht`): lebende IDs, Beruf pro Person, Lehrlinge, Meistertitel, Chronist,
  Geburten/Tode, Regeln (Abgabe, Fremde, Armenhilfe, Steuerverweigerung, Gewissensfreiheit, Rationierung), Gemeinschaftsbauten (im Bau und fertig), alle Gebäude,
  entdeckte und gerodete Orte, Felder, Erkundungsanteil, bekannte wahre Gesetze, Überzeugte pro Idee, Ideen der Sterndeuterin, Skeptiker/Hüter,
  Lager und Werkzeuggüte der Schmiede, Hausarbeiten (`houses.cnt done:*`), Seelenwaage, Kasse, Taler, Vorräte, Stimmung, Glaube, Spannung, Fehden
  und ausgewählte Zähler aus drama/life/figures/land/smithy. Nur der **letzte** Schnappschuss wird gespeichert.
- **Diff → Neuerungen** in 8 Kategorien: *Neue Berufe & Ämter* (neuer Beruf zum ersten Mal überhaupt / wieder besetzt / verschwunden, neue Amtsinhaber,
  Berufswechsel, Berufsstart, Altenteil, neue und beendete Lehren, Meistertitel, Chronist, Wortführer im Dorfrat), *Beschlüsse & Regeln* (alle Dorfrat-Abstimmungen
  des Monats aus der Chronik, Regeländerungen, Gerichtsbilanz), *Bauten & Orte*, *Wissen & Aberglaube* (neu erkannt, vergessen, Aberglaube breitet sich aus ab 3
  Überzeugten, aufgegeben unter 2, neue Lehren der Sterndeuterin, Versuche vor Zeugen), *Wirtschaft*, *Bevölkerung*, *Seelen & Stimmung*, *Besonderes*
  (bis zu 6 Chronik-Einträge, gewichtet nach Art und Stichworten, Routine wie „Volles Haus“ ausgefiltert, keine Fast-Dubletten).
  Raffael (Pilger) und Bartimäus (Wanderhändler) kommen und gehen. Sie zählen deshalb nicht als Zu- oder Wegzug, sondern stehen unter „Seelen → Unterwegs“.
- **Einleitung**: eine Vorlage mit 2 bis 4 Sätzen. Sie nennt Monat und Einwohnerzahl, die wichtigsten Neuerungen nach Priorität (höchstens eine Ratsabstimmung, keine Doppelung mit einer Regeländerung),
  eigens „Schwere Stunden“ (Missernte, Feuer, Wölfe …) sowie Vorräte und Stimmung.
- **Im Gerede**:
  - Eine *Stichwortzählung* läuft immer, auch ohne KI. Sie zählt Begriffe, die es in der Simulation nicht gibt (Bürgermeister, Schultheiß, Vorsteher, Ältestenrat, Gemeinderat,
    Zunft/Gilde, Zins, Zoll, Zehnt, Markttag, Hebamme, Arbeitspflicht …): wie viele Gespräche des Zeitraums den Begriff erwähnen, dazu ein Beispielsatz.
    Die Dialoge kommen aus `data/dialogues.jsonl` (es wird nur das Dateiende gelesen, höchstens 12 MB) und werden nach Dorfjahr/-tag gefiltert.
  - **Ein** Nemotron-Aufruf pro Bericht (`ai.llm.chat`, 1100 Tokens, Timeout 90 s, Temperatur 0.4; also über die vorhandene Begrenzung auf 3 gleichzeitige Aufrufe und das Backoff).
    Ins Prompt gehen eine Stichprobe von 40 Gesprächen (bevorzugt solche mit Stichwort-Treffern oder Wörtern wie Rat, Pflicht, Ordnung) und die Liste
    der echten Rollen und Einrichtungen. Zurück kommen bis zu 6 erfundene Ämter, Gremien, Abgaben, Regeln oder Bräuche als JSON (`looseJson`).
  - Nachfilter: Verworfen wird alles, was zu echten Dingen passt (`REAL_STEMS`, `REAL_EXACT`), Personennamen, Nicht-Substantive und alles, was in den Gesprächen
    **nicht wirklich vorkommt**. Jeder Begriff wird nachgezählt und bekommt einen Beispielsatz.
  - Kein Aufruf ohne KI, bei weniger als 10 Gesprächen im Zeitraum (bei hohem Tempo laufen keine Dialoge) oder wenn das LLM gerade nicht erreichbar ist.
- **Rückblick**: Beim ersten Start (kein Schnappschuss im Spielstand) wird sofort ein Rückblick geschrieben. Er ist eine Bestandsaufnahme: alle Berufe, Ämter mit Namen,
  Meister, Lehrlinge, Regeln, die letzten 8 Ratsbeschlüsse, Gebäude, Orte, Wissen, Aberglaube, Wirtschaft und Seelenwaage. Dazu kommt die Gerede-Auswertung der letzten 30 Tage. Ausdrücklich steht darin auch:
  „Ein Bürgermeister, Schultheiß oder Ortsvorsteher existiert in der Simulation nicht.“

### Ausgabe
- Dateien: `data/reports/<Jahr>-<MM>.md` (Markdown, für Discord lesbar: Überschriften, Listen, **fett**, keine Tabellen) und `.json` (für die UI).
  Der Rückblick heißt `<Jahr>-<MM>-rueckblick`. Wenn die KI-Auswertung später fertig wird, werden beide Dateien neu geschrieben.
- HTTP, nur lesend (`server/main.ts`): `GET /reports` liefert die Liste, neueste zuerst. `GET /reports/<id>` liefert JSON, `GET /reports/<id>.md` Markdown. Die ID wird per Regex geprüft, damit kein fremder Pfad gelesen werden kann.
- Protokoll (additiv): `ServerMsg {type:"bericht", id, title}` sowie die Typen `Bericht`, `BerichtSection`, `BerichtItem`, `BerichtGerede` und `BerichtIndexEntry`.
- Client `client/berichte.ts` (neu, eigenständig wie `zeitung.ts`): Knopf **„Berichte“** in der oberen Leiste (roter Punkt bei neuem Bericht) und ein Panel im Papierstil der Zeitung.
  Links steht die Liste (neueste zuerst), rechts der Bericht: Initiale, Kennzahlen-Kästchen, zweispaltige Abschnitte mit „neu“/„weg“/▲/▼-Markern und ein gestrichelt umrandeter
  Kasten „Worüber das Dorf spricht – nur im Gerede“ mit Beispielzitaten und Stichwort-Chips. Ein Knopf „Markdown“ öffnet die `.md`-Datei. Esc schließt das Panel.

## Eingriffe in gemeinsame Dateien (alle mit `[Monatsbericht]` markiert)
- `server/sim.ts`: Import, `SaveState.monatsbericht?`, Feld `bericht = new Monatsbericht(this)`, `daily()` → `this.bericht.daily()`, je eine Zeile in `save()` und `load()`.
- `server/main.ts`: Import, `sim.bericht.dir/dialogLog` setzen und `sim.bericht.start()` nach der KI-Initialisierung, zwei HTTP-Routen.
- `server/life.ts`: `MASTER_DE` wird exportiert.
- `shared/protocol.ts`: ServerMsg `bericht` und die Bericht-Typen (rein additiv).
- `client/main3d.ts`: Import, `initBerichte()`, `case "bericht"`.

## Tests
- Offline (ohne KI, 90 Dorftage ab dem Live-Stand J6 T218, etwa 40 s): 4 Berichte (Rückblick, 6-08 als Teilmonat ab T218, 6-09, 6-10), keine Chronik-Einträge, keine Wiederholungen.
  Inhalte: Gewissensfreiheit beschlossen, Brunnensegen-Antrag, Missernte mit Kornspeicher, Feuer, Wölfe, Richtfest, Zuzug, Tod durch Hunger, Seelenwaage −0.14 → −0.03.
  Gespeicherter Zustand etwa 6 KB (world.json etwa 1.97 MB). Skript: `/tmp/claude-1001/s/436387090875/scratchpad/mb/offline.ts`.
- Kopie des Live-Stands mit KI auf Port 8446: Der Rückblick bekam die Gerede-Auswertung in etwa 6 bis 10 s.
  Gefunden wurden Ältestenrat (in 8 Gesprächen), Zünfte (2) und Zoll (1), in anderen Läufen auch Zehnt (5) und Zins (5).
  Echte Dinge, die Nemotron trotz Anweisung nannte (Gemeinschaftskasse, Sühne, Fehden, Rationierung, Seelenwaage), hat der Nachfilter verworfen.
  Der Monatsbericht nach Zeitraffer (Tempo 3600, kaum Dialoge) zeigt korrekt „zu wenige Gesprächsprotokolle“. Screenshots liegen in `scratchpad/mb/ui_*.png`.

## Bekannte Lücken
- **Einleitung per KI ist aus** (`POLISH_INTRO = false`): Nemotron hat die Vorlage in allen Versuchen fast wörtlich zurückgegeben. Die Vorlage bleibt die Einleitung.
- Die Gerede-Auswertung beruht auf einer Stichprobe von 40 Gesprächen. Seltene Erfindungen können fehlen, die Stichwortzählung ergänzt sie.
  Die Erklärung im Feld „was“ formuliert das LLM und ist manchmal vage.
- Die Chronik hält nur 600 Einträge. Bei sehr vielen Einträgen pro Tag könnten frühe Einträge eines Monats beim Bericht schon fehlen (zurzeit etwa 2 bis 3 pro Tag, unkritisch).
- Ratsabstimmungen erkennt der Bericht am Chronik-Text („Dorfrat: „…“ – angenommen mit a:b.“). Ändert drama.ts diese Formulierung, muss die Regex mit.
- Der erste reguläre Bericht nach dem Deploy ist ein Teilmonat (ab dem Starttag) und ist so gekennzeichnet.
