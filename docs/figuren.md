# Besondere Figuren

Vier eigene Figuren kommen nacheinander als Fremde ins Dorf. Jede hat einen eigenen Beruf, ein extremes Temperament und eigene „Einfälle“, die Jeff entscheidet (mit Regel-Rückfall). Der gesamte Code liegt in `server/figures.ts`; alle anderen Dateien bekommen nur kleine Hook-Zeilen, die mit `[Figuren]` markiert sind.

| Figur | Name | Beruf (Job) | Kurz |
|---|---|---|---|
| Chaot | Veit Haberkorn (m, 31) | Gaukler (`juggler`) | Wirbelwind, nicht böse; Gerüchte, Saufgelage, Wettrennen, Streiche, Kinder-Ausflüge, Unsinns-Ideen, Narren-Anträge, Kuppelei/Keil, Geschenke |
| Philosoph | Severin Hagedorn (m, 52) | Philosoph (`philosopher`) | unbequeme Fragen (Teilen, Obrigkeit, Gewissen, Fremde, Neues), lockert Überzeugungen, rüttelt Gewissen, streitet mit dem Pfarrer, Leserbriefe, Ratsreden |
| Mathematiker | Konrad Eichler (m, 44) | Rechenmeister (`mathematician`) | zählt und misst, macht Versuche vor Zeugen zuverlässiger, widerlegt Aberglauben, Prognosen aus dem echten Zustand, Kornkauf- und Abgabe-Anträge; unnahbar |
| Esoterikerin | Selma Wendrich (w, 38) | Sterndeuterin (`mystic`) | Pendel, Sterne, Mondkräuter; erfindet neue Aberglauben zur Laufzeit, verkauft Amulette, Brunnensegen-Antrag, spottet über Kirche und Rechenmeister |

Engel und Dämon sind **nicht** gebaut. Eine neue Figur braucht nur einen Eintrag in `FIG_DEFS` und `KINDS`, einen `xxxAct`-Zweig und Gewichte in `options()`.

## Ablauf
- **Ankunft:** Alte Spielstände ohne `figures`-Eintrag planen den Gaukler in 2–4 Dorftagen ein, die anderen in zufälliger Reihenfolge jeweils 14–28 Tage später. Gemessen ab dem Live-Stand: Gaukler an Tag +3/4, die anderen zwischen +21 und +71. Zur Unterkunft wird ein leeres Haus genommen; sonst ein Gastgeber mit offenem Herzen, sonst das Gasthaus. Danach laufen `life.ensure`, `ai.stranger`, `drama.onArrival`, eine Chronik-Zeile und erste Eindrücke bei den Dorfbewohnern.
- **Fremde verboten** (`drama.strangersAllowed()` ist false): Der Dorfrat bekommt die Frage „Darf X sich niederlassen, obwohl Fremde nicht mehr bleiben dürfen?“ (ext `einlass`). Bei Nein wird die Ankunft um 20–40 Tage verschoben und erneut gefragt. Der Szenario-Test hat das geprüft: angenommen 21:16, danach Einzug.
- **Gott-Modus:** Gruppe „Besondere Figuren“ mit 4 Knöpfen (`fig_chaot`, `fig_philosoph`, `fig_mathematiker`, `fig_esoteriker`). Ist die Figur schon da, gibt es kein Duplikat, nur die Chronik-Zeile „… ist schon im Dorf“.
- **Einfälle:** Jede Figur hat alle paar Tage einen Einfall. `options()` liefert die Regelgewichte aus dem Dorfzustand. Der Gaukler würfelt in 35 % der Fälle reine Laune; sonst entscheidet `ai.askChoice` (Persona plus Lage), mit der Regel als Rückfall. Höchstens ein Ratsantrag je Figur alle 30 Tage.
- **Alltag** (`decide`-Hook): jonglieren (kleines Einkommen), Kesselflicken, Philosophieren vor dem Gasthaus und auf dem Platz, Felder und Waagen vermessen (mit Chance auf falsche Gewichte, was eine Fehde mit Händler oder Müller auslöst), Amulette, Pendel, Mondkräuter. Der Rechenmeister geht zu laufenden Versuchen.
- **Zuhören** (`hear`-Hook): Beim Philosophen ist der Zuhörer 4 Tage lang „gelockert“, mit 60 % weniger effektivem Starrsinn; selten wird sein Gewissen erschüttert. Beim Gaukler steigt die Nähe zum Chaos; ab einem Schwellwert driften Temperament und Überzeugungen leicht (gedeckelt bei 0,15). Die Sterndeuterin bezaubert Ängstliche und Unglückliche. Der Rechenmeister wirkt kühl.
- **Lager:** Fans und Gegner ergeben sich aus den Beziehungen. Sind beim Gaukler genug Gegner da (≥ 6 und ≥ 25 % der Fans oder Ruf < −0,25; frühestens 20 Tage nach Ankunft; 45 Tage Abstand), beantragt ein Gegner im Dorfrat die **Verbannung** (ext `verbannung`, bei Ja `drama.depart(…, "verbannt")`). Skeptiker und fromme Kirchgänger werden der Sterndeuterin langsam abgeneigt, Hüter werden ihr gewogen. Der Pfarrer predigt sonntags gegen die Figuren.
- **Ratsreden:** In `councilTally` empfiehlt jede anwesende Figur Ja oder Nein, passend zu ihrem Charakter. Das verschiebt die Neigungen ihrer Anhänger; es entsteht eine Story „ratsrede“.
- **Aberglaube:** Die Sterndeuterin erfindet neue Hypothesen `eso_<key>`: 10 falsche und 3 echte Kräuterwirkungen (Johanniskraut, Weidenrinde, Kamille), mit 12 % Chance auf eine wahre. Sie stehen in `figures.hyps` im Spielstand und werden beim Laden in `HYPS`/`HYP` neu registriert. Der Rechenmeister setzt die Erfolgswahrscheinlichkeit eines Versuchs vor Zeugen auf 0,97/0,03 statt 0,88/0,07 und widerlegt den verbreitetsten falschen Glauben mit Zahlen.
- **Prognosen:** Der Rechenmeister rechnet aus dem 7-Tage-Verlauf des Vorrats, der Bevölkerung und der Jahreszeit: „Der Vorrat reicht nicht bis zum Frühling“. Ist es knapp, beantragt er einen Kornkauf (ext `kornkauf`). Das läuft über den Kornwagen aus `land.ts` (`extMotions.land_korn.apply`), damit nie doppelt gekauft wird; Preis 0,4 wie dort. Bei ungerecht verteilter Last beantragt er eine niedrigere Abgabe (ext `abgabe`). Prognosen werden nachgeprüft; trifft eine zu, entsteht eine Story „Der Rechenmeister hatte recht“.
- **Dorfbote:** `newspaper.publish` ruft `figures.leserbrief(issue)` auf und hängt einen Artikel vom Typ `meinung` an („Leserbrief – …“). Der Philosoph schreibt am häufigsten; Briefe antworten aufeinander („Auf den Brief von … in der letzten Ausgabe“). Sonntags formuliert ein einziger LLM-Aufruf optional einen Brief frei.
- **Panel:** `detail()` liefert `figur {kind,title,wesen,fans,foes}` (Abzeichen „★ Titel“, Wesen-Zeile, Anhänger und Gegner) bzw. für normale Bewohner `figurLager` (Lager-Schlagworte, z. B. „trägt ein Amulett“).
- **Persona:** `persona.ts` hängt `figures.personaLine(a)` an. Für Figuren ist das ihre Persona, für andere ihre Haltung zu den Figuren.
- **Aussehen** (`client/three/people.ts`): Gaukler mit zweizipfliger Narrenkappe mit Glöckchen, gelbem Schurz und Bällen. Philosoph mit breitem grauem Wanderhut, Kutte mit Strickgürtel und Wanderstab. Rechenmeister mit schwarzem Barett, weißem Kragen und Rechentafel. Sterndeuterin mit hohem Spitzhut mit goldenem Mond, Sternenschal und Pendel.

## Geänderte Dateien (Hooks, alle mit `[Figuren]` markiert)
- `server/figures.ts`: **neu**, die ganze Logik.
- `server/sim.ts`: Import; `figures?` im SaveState; Feld `figures`; Hemdfarben für die neuen Berufe; Hooks in `decide`, `hear`, `step`, `daily`, `god`, `detail`, `save` und `load`.
- `server/drama.ts`: QKind `"ext"`; `Question.ext/arg/by`; `ExtMotion`; `extMotions`, `motion(q)`, `hasMotion(ext,key?)`; ext-Fälle in `qText`/`lean`/`applyVote`; in `councilTally` der Aufruf `figures.councilSpeech`. Dazu ein kleiner Schutz: eine Steuerfrage ohne Wirkung („von 0 % auf 0 %“) wird nicht mehr vorgelegt. `land.ts` nutzt dieselbe ext-Schnittstelle.
- `server/knowledge.ts`: `finishExperiment` nutzt `figures.experimentOdds(...)` mit dem Standard 0,88/0,07.
- `server/newspaper.ts`: `figures.leserbrief(issue)` in `publish()`.
- `server/ai/persona.ts`: eine zusätzliche Zeile für `personaLine`.
- `server/speech.ts`: JOB_DE-Einträge. `server/main.ts`: `FIG_GODS` in `GODS`.
- `shared/protocol.ts` (nur ergänzt): neue Job-Werte, `AgentDetail.figur?`, `AgentDetail.figurLager?`, 4 GodEvents.
- `client/labels.ts`: Berufsnamen m/w. `client/figures.ts` (**neu**): Gott-Knöpfe und `renderFigur`. `client/ui3d.ts`: Import, Gott-Gruppe und `renderFigur(d)`. `client/three/people.ts`: Hüte, Kleidung, Requisiten.

## Tuning (offline, KI aus, 120 Dorftage ab Live-Stand Jahr 5 Tag 79, 3 Seeds, Vergleich ohne Figuren)
Mit Figuren laufen alle Seeds ohne Absturz durch; die Save/Load-Rundreise ist ok; 120 Tage dauern etwa 27–31 s.

| | ohne Figuren (Seed 0/1/2) | mit Figuren (Seed 0/1/2) |
|---|---|---|
| Bevölkerung (Start 71) | 79 / 74 / 73 | 77–80 / 81 / 77 (Min. 71) |
| Diversität der Überzeugungen (Mittel der SD, Start 0,403) | 0,424 / 0,400 / 0,407 | 0,409–0,427 / 0,406 / 0,407 |
| Verbreitung falscher Aberglauben (Start 0,070) | 0,054 / 0,058 / 0,057 | 0,022–0,031 / 0,028 / 0,038 |
| Mittlerer Starrsinn (Start 0,539) | 0,539 / 0,538 / 0,513 | 0,49–0,50 / 0,48 / 0,47 |

Die Mittelwerte der Überzeugungen verschieben sich mit Figuren in Richtung Neues und Fremde (+0,05) und weg von Obrigkeit (−0,05).

**Was die Figuren taten (typischer Seed):**
- **Gaukler:** etwa 7 Gerüchte (wahr, Versöhnung oder Keil), 3–5 Wettrennen, 2–5 Gelage, 2–4 Streiche am Pfarrer (Fehde Franz Wolf gegen Veit, St. 1–3, einmal mit Prügelei), 3–6 Kinder-Ausflüge (ein Kind verirrt sich und wird wiedergefunden), 4–11 Unsinns-Ideen (eine davon führte zu echtem Fund und neuem Land), 2–3 Narren-Anträge, Kuppelei, 3–7 Geschenke. Rund 300–450 Chaos-Drift-Schritte bei Anhängern. Fans 24–26, Gegner 4–8.
- **Philosoph:** 5–9 Disputationen, 3–7 Einzelgespräche, 2–4 Streite mit dem Pfarrer (Fehde Wolf gegen Severin „über Gott und Gewissen“, bis St. 2), 2–3 Leserbriefe, Ratsanträge (Armenhilfe, Abgabe verweigern), 6–10 Gewissenserschütterungen, mehrere tausend Lockerungs-Drift-Schritte.
- **Rechenmeister:** 2–8 Widerlegungen, 2–6 Prognosen, 3–7 Messungen (3–5 falsche Gewichte entdeckt, Fehde mit Pichler), 11 mitgezählte Versuche, Kornkauf-Antrag, Abgabe-Antrag, 2–5 Leserbriefe. Ruf um 0, Gegner 2–5: wie gewollt schwierig.
- **Sterndeuterin:** 3–5 neue Aberglauben je Lauf. Beispiele: „Pendel erkennt schlechtes Wasser“ (4–8 Gläubige), „Schweigen bei Sternschnuppen bringt Glück“ (13), „Vollmondbad schenkt Kindersegen“. In Seed 0 war einmal die wahre „Kamillendampf gegen Kinderhusten“ dabei, mit 21 Überzeugten. Dazu 60–70 Amulette, 2–8 Wahrsagungen, Rituale und Spott. Fans 22–26, Gegner 5–9. Fehden mit dem Pfarrer (bis St. 3) und dem Rechenmeister („über Zahlen und Sterne“, bis St. 2). In Seed 0 hat sie geheiratet und ein Kind bekommen.

**Dorfratsabstimmungen durch die Figuren (Beispiele):**
- Kornkauf des Rechenmeisters über den Kornwagen: 2125 Taler für 5313 Rationen, angenommen 32:13 bzw. 22:19.
- Verbannung des Gauklers: in jedem Lauf 1–2 Mal beantragt, abgelehnt mit 19:21, 17:24, 14:28, 12:29 und 11:30. Im Szenario mit erzwungener Ablehnung wurde er verbannt (35:4).
- Narren-Anträge: Narrenfest monatlich angenommen 35:9 und 28:9; „Esel des Müllers Ehrenmitglied“ angenommen 26:19; Abgabe abschaffen angenommen 24:13.
- Brunnensegen (30 Taler an Selma): angenommen 24:17 und 28:15.
- Abgabe nach Rechnung des Rechenmeisters senken: angenommen 34:10. Abgabe verweigern (Philosoph): angenommen 27:17 und 26:18.
- Dazu kommen in fast jedem Rat Ratsreden: „Dafür warb vor allem Veit Haberkorn …“, „dagegen Selma Wendrich …“.

## KI-Lauf (Nemotron über `ai.dialogue`, Figuren per Gott-Knopf geholt)
- Severin zum Pfarrer: „Wolf, du predigst von Strafe, aber wo ist die Gerechtigkeit, wenn der Hunger einen holt?“ und „Und wer betet und trotzdem hungert – hat er dann keinen Glauben genug?“
- Severin über eine gefundene Geldbörse: „Aber wem gehört sie wirklich?“ und „Und wenn die Besitzerin selbst am Boden liegt? Hört sich dein Gewissen dann nicht an?“
- Severin zu Paul: „Fluss? Oder Damm, der bricht, wenn der Druck zu groß wird?“
- Konrad zu Selma: „Ich zählte zwanzig Nächte. Immer gleich. Kein einziges Mal hat es sich bewegt, bevor ich schaute.“ Selma antwortet: „Dann zählen Sie weiter. Aber das Dorf schwört auf das Zeichen.“
- Konrad zu Paula: „Ein kluger Mann hortet, damit morgen noch jemand isst …“
- Selma zum Pfarrer: „Die Zeichen am Himmel sind klar. Du predigst nur das, was du siehst.“ und „Recht haben und recht haben – das sind zwei paar Schuhe.“
- Veit zum Pfarrer: „Franz, du biederer Mönch. Du starrst in deine Bibel, aber die Welt dreht sich längst weiter.“ und „Neue Ideen bringen Fortschritt, sonst verhungern wir bald.“

## Bekannte Lücken
- Die Rollen von A und B vertauscht Nemotron gelegentlich. Das liegt am allgemeinen Dialogsystem in `brain.ts`, nicht an den Figuren.
- Leserbriefe sind Vorlagen mit Varianten; nur sonntags formuliert höchstens ein LLM-Aufruf einen Brief frei.
- Gaukler und Sterndeuterin sammeln 250–480 Taler an (Dorfmittel etwa 330).
- Die Fragen „Darf X bleiben?“ aus `drama.onArrival` können eine Figur auch abweisen. Im Seed 2 musste der Rechenmeister weiterziehen (18:19); das ist gewollt.
- Für eine Figur ist der normale Wegzug aus Unglück abgeschaltet: Sie gehen nur durch Verbannung, Ratsentscheid oder Tod.
