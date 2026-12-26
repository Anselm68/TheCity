# Das Wesen – ein höheres Wesen und sein Altar

Modul: `server/wesen.ts` (Logik), `client/wesen.ts` (UI), `client/three/wesen3d.ts` (Effekte), `client/three/models/altar.ts` (Modelle).

## Idee
Das Wesen hat keinen Körper und keine eigene Moral. Man sieht es nur an seinen Wirkungen. Es spiegelt und verstärkt, was das Dorf sich wünscht. Seine `macht` (0..2) wächst durch Besuche, Gebete und echte Opfergaben und nimmt ohne Verehrung langsam ab.

## Ablauf
1. **Ahnung** (`unbekannt` -> `geahnt`): Neugierige, Trauernde oder Fromme spüren nachts oder beim Herumstreifen „etwas am Waldrand“. Gerede (`onHear`) macht andere nur *aufmerksam* (Glaube bis 0.3). Ob jemand wirklich gläubig wird (ab 0.4), entscheidet `convert()` täglich: Die Rate wächst mit der Zahl der Gläubigen, wird nach Wundern und Orakelworten schneller und bremst bei etwa 30 % der Dorfbewohner ab. Es gibt Zweifel, Abfall (wer nicht mehr zum Altar geht) und Gegenrede von Frommen und Skeptikern. Der Glaube pro Person (`glaube`) wird gespeichert.
2. **Altar**: Ab max(5, 7 % der Erwachsenen) Gläubigen stimmt der Dorfrat über einen Ext-Antrag `wesen_altar` ab (Jeff-Stimmen wie bei anderen Anträgen, der Pfarrer ist dagegen). Lässt der Dorfrat den Antrag fallen, wird er bald erneut gestellt. Nach 2 Ablehnungen bauen die Gläubigen trotzdem. Der Platz liegt 11–26 Felder vom Dorfplatz entfernt am Waldrand oder auf einer Anhöhe (2x2). Der Bau verbraucht echte Waren aus der Wirtschaft und Arbeitszeit der Gläubigen.
   Stufen: 1 Steinhaufen (25 Stein), 2 Schrein (25 Holz, 10 Bretter, 20 Stein), 3 Altar (70 Stein, 15 Bretter, 10 Holz), 4 Tempel (160 Stein, 50 Holz, 30 Bretter; braucht einen zweiten Dorfratsbeschluss `wesen_tempel`).
3. **Verehrung**: Gläubige gehen in ihrer Freizeit zum Altar, beten, zünden Kerzen an und opfern Essen aus dem Vorrat oder Taler. Jeff entscheidet per `chooseLater`, *was* sie sich wünschen. Die Optionen ergeben sich aus Lage, Bedürfnissen, Fehden, Trauer und Neid. Fällt Jeff aus, greifen gewichtete Regeln. Bartimäus flüstert dunkle Wünsche ein. Raffael warnt (askNoul, Regel: Gewissen). Der Pfarrer predigt gegen den Götzendienst, und es kommt zu Streit zwischen Gläubigen und Kirchgängern (Ruf, Beziehungen, Konflikteinträge). Die Wünsche landen gewichtet im Wunschtopf.
4. **Wunder** (`maybeMiracle`, täglich): Erfüllt wird der stärkste Wunsch. Gleichartige Wunder innerhalb von 60 Tagen werden seltener. Kleine Wunder gibt es frühestens alle 8 Tage, große nur bei Macht ≥ 0.7 und frühestens 30 Tage nach dem letzten. Wunder sind zweischneidig:
   Regen (kann als großes Wunder zur Flut werden), Ernte, Heilung (ein anderer wird dafür krank), Ende der Seuche, Kind (Geburt nach 20–45 Tagen, Zwillinge), Reichtum (Neid), Liebe (Eifersucht, Heirat), Frieden, Schutz vor Wölfen, Segen, Rache/Unglück/Strafe (Verletzung, Brand über `drama.fireEvent(haus)`, Tod über `sim.die`. Ein Fluch kann auf den Wünschenden zurückfallen).
   Bremsen: höchstens 1 Toter pro Wunder, kein tödliches Wunder unter 40 Einwohnern, höchstens 1 großes Wunder pro 30 Tage. Segen und Fluch verändern über `hazardMult` das Sterberisiko.
5. **Orakel**: Am letzten Tag jeder Jahreszeit ziehen um 22 Uhr Gläubige zur Mitternachtswache. Um Mitternacht des ersten Tages der neuen Jahreszeit spricht das Wesen zu 1–2 Anwesenden, sofern es nicht schweigt. Bevorzugt werden häufige Besucher, große Opfer und Verzweifelte. Die Worte erzeugt Nemotron über `s.ai.llm.chat` (1–3 rätselhafte Sätze). Ist es nicht verfügbar, kommen handgeschriebene Vorlagen. Die Zuhörer deuten die Worte als gutes oder böses Zeichen (Erinnerung, Glaube). Manchmal entsteht daraus eine Prophezeiung. Ein Chronikeintrag „Mitternacht am …“ entsteht nur, wenn jemand anwesend war.
6. **Verschwinden**: Die Macht nimmt täglich ab (×0.988 − 0.001). Ist 360 Tage lang kein Gläubiger zum Altar gekommen, verschwindet das Wesen mit einer täglich steigenden Wahrscheinlichkeit, und der Altar wird zur Ruine (das Gebäude bleibt). Gebete an der Ruine holen es mit kleiner Wahrscheinlichkeit zurück.

## Chronik und Berichte
Alles läuft über `addChron("wesen")` oder ein eigenes Story-Budget: höchstens eine Geschichte pro 10 Tage, Wichtiges alle 6 Tage. Einflüsterungen und Warnungen kommen nur in 30 % der Fälle in die Chronik. Im Jahresbericht (`monatsbericht.ts`) liefert `berichtItems()` Status, erste Ahnung, Altarbau, Wunder und Orakelworte. Die Zeitung hat die Rubrik „Seltsames vom Waldrand“.

## UI
- Gebäudepanel „Altar des Wesens“: Stufe, Macht, Gläubige und Kirchgänger, Baufortschritt mit Material, Wunschtopf (Top 5 mit Namen), letzte Wunder, letzte Worte.
- Übersicht, Reiter „Das Wesen“: Zustand, Macht, Gläubige gegen Kirchgänger, Wunder, letztes Wunder, stärkster Wunsch, letzte Worte.
- Gottmodus, Gruppe „Das Wesen“: Wesen erwecken / Wesen stärken / Wesen schwächen (`wesen_erwecken|wesen_staerken|wesen_schwaechen`).
- 3D: Modelle je Stufe sowie Ruine. Effekte: Lichtsäule bei Wundern, Leuchten zur Orakelstunde, goldene Funken bei Segen, rotes Licht und dunkle Wolken bei Flüchen.
- Jeff-Persona: Zeile zum Glauben an das Wesen (auch in der Kurzform).

## Hook-Zeilen in gemeinsamen Dateien (alle mit `[Wesen]` markiert; Backups in `data/backup-pre-wesen/`)
- `shared/protocol.ts`: BuildingKind `"altar"`, `Building.altar?`, ChronicleEntry-Art `"wesen"`, `Stats.wesen?: WesenView`, Interface `WesenView`, GodEvent `wesen_*` (alles additiv).
- `server/sim.ts`: Import, `SaveState.wesen?`, Feld `wesen`, `decide` (freeTime vor wohnen), `hear` (onHear), `step`, `daily`, Gefahrenfaktor (`hazardMult`), `god`, `stats`, `save`, `load`.
- `server/drama.ts`: `fireEvent(targetHouse?)` ist public und hat ein optionales Zielhaus.
- `server/ai/persona.ts`: Glaubenszeile.
- `server/main.ts`: `...WESEN_GODS` in der Gott-Liste.
- `server/monatsbericht.ts`: Wesen-Einträge im Jahresbericht, Regex für Highlights, Gewicht `wesen: 3`.
- `server/newspaper.ts`: Gewicht und Überschrift für `wesen`.
- `client/ui3d.ts`, `client/labels.ts`, `client/icons.ts`, `client/index3d.html`, `client/main3d.ts`, `client/three/buildings.ts`: Panel, Übersicht, Gottmodus, Farben und Bezeichnungen, Icon, Reiter-Button, Effekte, Neubau des Gebäudes bei Stufenwechsel, Modellaufruf.

## Tests (offline, KI aus, Kopie von data/world.json, ca. 128 Einwohner)
| Seed | erste Ahnung | Altar steht | Stufe am Ende | Gläubige / Kirchgänger (Ende) | kleine / große Wunder | Tote durch Wunder | Orakel (Stunden / gesprochen) | Wesen-Chronik pro 30 Tage | Bevölkerung |
|---|---|---|---|---|---|---|---|---|---|
| 0 (400 T) | Tag 16 | Tag 56 | 3 | 51 / 8 | 5 / 0 | 0 | 4 / 3 | max 4 (Ø 2.8) | 127–139 |
| 1 (400 T) | Tag 40 | Tag 76 | 3 | 59 / 7 | 9 / 1 | 0 | 4 / 2 | max 4 (Ø 2.8) | 127–138 |
| 2 (400 T, nach letzten Feinjustierungen) | Tag 23 | Tag 124 | 3 | 52 / 10 | 4 / 1 | 1 (Strafwunder, „vom Blitz erschlagen“) | 3 / 2 | max 5 (Ø 2.4) | 127–134 |

Verschwinden (Spielstand mit Altar, Glaube gelöscht, Macht 0.05): Das Wesen verschwand an Tag 467, der Altar wurde zur Ruine. Danach beteten 30 eingesetzte Gläubige an der Ruine, und an Tag 497 kehrte das Wesen zurück (Macht 0.38). Die Bevölkerung blieb stabil (138–152).

Kurzer Lauf mit KI auf einem eigenen Testserver (Port 8491, Kopie des Spielstands, etwa 4 Minuten): Jeff 210 Anfragen ohne Fehler, keine Konsolenfehler. Der Orakelpfad mit Nemotron wurde direkt erzwungen und lieferte zwei Sprüche aus der KI (z. B. „Wächter stehen still. Blut vergisst den Wald. Jagd endet nie.“).

## Bekannte Lücken
- Es gibt keinen Mondzyklus, deshalb spricht das Wesen nur zu Beginn der Jahreszeiten.
- `lastVisitOf` (letzter Besuch pro Person) wird nicht gespeichert. Nach einem Neustart zählt der Stufenwechsel als letzter Besuch.
- Nach etwa einem Jahr glaubt rund die Hälfte des Dorfes und die Kirchgänger werden deutlich weniger. Die Obergrenze bremst nur die Bekehrungen. Orakelworte und Wunder schieben weitere Leute über die Schwelle. Bei Bedarf `CEILING` senken.
- Die Zweifel-Rate ist bewusst einfach gehalten. Kirchgänger-Effekte gehen nur über die Predigt und den Streit.
