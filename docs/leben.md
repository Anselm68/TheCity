# Leben (server/life.ts): Lebensziele, Zuzug/Wegzug, Lehre, Feste, Geld & Neid

## Was gebaut wurde
- **Lebensziele** (`a.life.goals`, 1–2 pro Person ab 14): familie (wirbt um eine bestimmte Person, Antrag, Hochzeit), kind, haus (leeres Haus kaufen oder bauen: Bauplatz, Baustelle, Freunde helfen, Richtfest, neues Gebäude samt Weg; Clients bekommen eine neue `init`-Nachricht), meister (Geschick 0..1, ein Meistertitel pro Handwerk, Meisterprüfung), reich, entdecken (nutzt `knowledge.ts` nur lesend: `observe`, `convinced`), ansehen, rache (Fehdestärke aus `drama.feuds`, sonst aus `a.rel`; Hetze, zur Rede stellen, Versöhnung), fromm (Beten/Almosen, dann Wallfahrt), welt (am Ende Wegzug oder Bleiben).
  In der Freizeit entscheidet Jeff mit `AIBrain.choose` zwischen einem Schritt zum Ziel und gewöhnlicher Freizeit; ohne KI greift die Regel. Erreichte Ziele bringen Freude, Stimmung, eine Erinnerung und einen Chronikeintrag. Scheitern oder Aufgeben macht bitter.
  Reibung: zwei werben um dieselbe Person, Streit ums letzte leere Haus, Meisterprüfung, „gibt den Titel nicht her“.
- **Zuzug**: alle 28–52 Tage (bei unter 45 Einwohnern öfter, bei über 70 seltener, ab 80 nie), allein, als Paar oder als Familie mit 1–2 Kindern; teils extremes Temperament und extreme Überzeugungen; Beruf nach Bedarf, oft ein neuer. Unterkunft: leeres Haus, Gastfamilie (wer Fremden offen gegenübersteht) oder Gasthaus (dann mit Hausziel). Respektiert `drama.strangersAllowed()` und ruft `drama.onArrival`.
  **Wegzug**: nach 25 unglücklichen Tagen (Jeff entscheidet im Hintergrund) oder durch das Ziel „welt“; höchstens einer pro 30 Tage und nur bei mehr als 48 Einwohnern. Nahestehende trauern. Weggezogene haben `alive=false` und `cause="weggezogen"`; der Client zeigt „→ fortgezogen“.
- **Lehre**: Kinder ab 14 (junge Bauern zwischen 15 und 19 auch nachträglich) wählen unter den vier besten Berufen nach Dorfbedarf und Begabung, Jeff entscheidet. Meister ist der Titelträger oder der Geschickteste. Dazu Aussteuer der Eltern; am Ende „Geselle“.
  Neue Berufe: **Heilerin** (Kräuter sammeln, Kranke, Alte und Trauernde pflegen; `hazardMult` senkt das Sterberisiko, stärker mit echtem Heilwissen), **Jäger** (Nahrung aus dem Wald, im Winter mehr), **Weber** (Tuch und Verkauf: Geld fließt von Reichen zum Weber), **Nachtwächter** (Rundgang 21–5 Uhr, schläft vormittags; `life.nightWatch()` liefert 0..0.7 Schutz für Drama/Diebstahl/Feuer).
- **Feste & Freude**: Frühlingsfest (Tag 30), Sommerfest (150), Erntedank (200), Kirchweih (250), Lichterfest (320), jeweils nachmittags. Hochzeitsfest am Folgetag (Gäste: Familie und Freunde) mit Mitgift, Tauffeier nach Geburten, gute Ernte.
  Stimmung: `moodBonus = content + joy − bitter` (begrenzt auf −0.35..0.6) plus laue Sommerabende. `content` wird täglich aus Partner, Kindern, Freunden, Wohnsituation, Zielfortschritt, Armut und Neid berechnet. `joy` und `bitter` kommen aus Ereignissen und klingen ab.
- **Geldabfluss & Neid**: tägliche Einkäufe (0,22 %, Reiche zusätzlich 0,3 % Luxus; 40 % gehen an Händler, Weber, Bäcker oder Schmied, der Rest verlässt das Dorf), Fest- und Hochzeitskosten, Hauskauf (fließt in `sim.treasury`) und Hausbau, wöchentliche Almosen der Großzügigen, Spenden.
  Neid: große Vermögensunterschiede unter Bekannten senken die Beziehung, drücken die Zufriedenheit und führen zu Getuschel. Das Erbe teilt das Drama-Modul auf (Erbstreit).

## Haken in gemeinsamen Dateien (alle mit `[Leben]` markiert)
- `server/sim.ts`: Import; `Agent.life`; `SaveState.life`; Feld `life`; Hemdfarben und Hüte für die neuen Berufe; `workplaceFor`; in `decide`: `preDecide` (vor dem Schlafen) und `freeTime` (vor `ai.leisure`); `workTask`; `moodBonus` im Stimmungsziel; `daily`; `hazardMult`; `onMarry`; `onBirth`; `onDeath`; `detail` (`goals`, `lifeNotes`); `save`/`load`.
- `shared/protocol.ts`: Job-Werte `healer|hunter|weaver|watchman`, `GoalView`, `AgentDetail.goals?`/`lifeNotes?` (nur ergänzt).
- `server/ai/brain.ts`: `choose()` (mit Pause) und `chooseLater()` (Hintergrund, eigenes Budget `lifeBudget` 0,5/s).
- `server/ai/persona.ts`: Zeile mit den Lebenszielen.
- `server/speech.ts`, `client/labels.ts`: deutsche Berufsnamen.
- `client/three/people.ts`: Bogen, Laterne, Spindel und Korb; Hüte (Jägerhut mit Feder, Kopftuch, breiter Nachtwächterhut, Weberkappe) und Schürzen.
- `client/three/scene.ts`: Marker „→ fortgezogen“.
- `client/index3d.html`, `client/ui3d.ts`, `client/style3d.css`, neues `client/life.ts`: Abschnitt „Lebensziele“ im Personenpanel.

## Tuning (offline, 120 Dorftage ab dem Live-Spielstand, ohne KI, 3 Seeds)
| | Start | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|---|
| Einwohner | 59 | 64 | 68 | 65 |
| Ø Stimmung (sd) | 0,12 (Baseline nach 120 T: 0,13) | 0,49 (0,20) | 0,36 (0,29)* | 0,49 (0,19) |
| Gini (ab 15 J.) | 0,476 (Baseline nach 120 T: 0,452) | 0,384 | 0,408 | 0,377 |
| Taler gesamt | 23 120 (Baseline: 26 284, wachsend) | 16 533 | 14 863 | 17 528 |
| Ziele erreicht / gescheitert / aufgegeben | | 14/2/2 | 17/5/1 | 15/3/5 |
| Zuzüge (Personen) / Wegzüge | | 3 (4) / 0 | 3 (6) / 0 | 3 (6) / 1 |
| Lehren / Feste / Hochzeitsfeste | | 2 / 2 / 1 | 2 / 2 / 1 | 2 / 2 / 1 |

\* Seed 2: Missernte des Drama-Moduls, Nahrung auf 0, Stimmung sinkt (gewollte Spreizung).
Der Geldbestand sinkt, auch durch Drama (Abgabe, Steuereintreiber). Sollte er langfristig zu stark fallen: `dailyMoney` (0,0022) senken.
Test-Skripte: `/tmp/claude-1001/s/436387090875/scratchpad/life/offline.ts`, `/tmp/claude-1001/s/436387090875/scratchpad/life/scenario.ts` (Hausbau, Zuzug, Wegzug, Speichern und Laden).

## Bekannte Lücken
- Der Nachtwächter hat erst eine Wirkung, wenn Drama `sim.life.nightWatch()` abfragt. Jäger fließen nicht automatisch in Dramas Wolfsjagd ein (`life.hunters()` steht bereit).
- Ein Hausbau baut die Welt im Client per `init` neu auf (kurzes Neuladen der Szene, selten).
- Im Beziehungsteil des Panels erscheinen Weggezogene mit „†“, weil `detail()` sie als nicht lebend führt.
- Mit Jeff sind nur kurz getestet: `chooseLater` (Lehrwahl, Antwort ≈ 1,7 s) und der Server auf Port 8442 (2 min, ohne Fehler). Die Ziel-Entscheidung über `choose` greift nur bei 1–10× Geschwindigkeit, darüber entscheiden die Regeln.
