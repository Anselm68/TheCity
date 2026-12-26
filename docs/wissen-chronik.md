# Wissen & Chronik (Agent "Wissen & Chronik")

## Was gebaut wurde

### 1. Wissen gegen Aberglaube (`server/knowledge.ts`)
- **Haltung** (`Knowledge.haltung(a)`, ab 16 J., laufend aus Temperament und Überzeugungen berechnet):
  - *Skeptiker*: neugierig, ruhig, wenig fromm (Score 0.9·Neugier + 0.7·(1−Angst) − 0.45·Glaube + 0.25·Neues …). Will Belege, redet anderen den Aberglauben aus.
  - *Hüter des alten Wissens*: ängstlich und/oder fromm, hängt am Alten (Pfarrer +0.3). Mag Überlieferung, erklärt Versuche weg.
  - Im Live-Stand: 5 Skeptiker (u. a. Lehrer Martin Fischer, Gelehrte Jakob Wagner und Lena Ambros), etwa 8 Hüter (u. a. Pfarrer Franz Wolf).
- **Versuch vor Zeugen** (`maybeExperiment` / `finishExperiment`): Gelehrte, der Lehrer, Skeptiker oder neugierige, ruhige Erwachsene laden in ihrer Freizeit zu einem gerechten Vergleich ein, auf dem Dorfplatz oder auf dem Feld. Eingeladen werden 5 bis 9 Leute (Freunde, Neugierige, Meinungsstarke), Umstehende zählen mit. Gewählt wird ein *umstrittenes* Thema. Ergebnis: Wahre Gesetze bestätigen sich zu 88 %, falsche Ideen „wirken“ nur zu 7 %. Gesehenes zählt viel mehr als Gehörtes: Die Zuversicht bewegt sich um 0.7 in Richtung des Ergebnisses (bei Skeptikern ×1.2). Hüter widerlegen sie nur ×0.25, sie „wollen es nicht wahrhaben“. Das neue Feld `Idea.seen` zählt als Beleg (`convinced()`: `seen>=1` reicht). Für die Chronik gibt es 3 Satzvarianten für Anlass und Ergebnis, dazu wer überzeugt wurde, wer nicht mehr glaubt und wer leugnet. Danach kommt es gelegentlich zum Streit zwischen einem Skeptiker und einem Hüter („Gotteslästerei“ / „dummer Aberglaube“).
  - Bremsen gegen Wiederholung: dorfweit höchstens alle 5 Tage ein Versuch, pro Idee 25 Tage Pause und höchstens 4 Versuche (gespeichert in `knowAnnounced` unter `expT:/expN:/expLast`, also ohne neues Speicherfeld). Kommen weniger als 3 Zeugen, fällt der Versuch aus. Ein Versuch, der liegen bleibt, wird nach 6 h verworfen.
  - Die alten Regeln für Einzelversuche bleiben unverändert (lastTest-Abklingzeit, höchstens 4 Tests, `probe:`-Geschichten).
- **Gespräche**: `shareable()` lässt jetzt auch *Widerlegen* zu. Wer eine Idee verwirft (conf ≤ −0.25), vor allem ein Skeptiker, bringt sie bei jemandem zur Sprache, der daran glaubt. `describeForDialogue()` sagt Nemotron dann: „A hält das für Aberglauben und will B davon abbringen …“. `personaLine()` nennt die Haltung und „Hält für Aberglauben: …“. `sayIdea()` hat Vorlagen fürs Widerlegen.
- **Überzeugungen ins Wanken bringen**: Eine feste Überzeugung kann man nur mit eigenem Gegenbeleg erschüttern (selbst gesehen oder mehrfach erfolglos ausprobiert). Auch das klappt nur, wenn die Überzeugung bloß auf Hörensagen beruht und nicht auf eigenen Erfolgen. Hüter halten verärgert dagegen; daraus wird die Geschichte `aberstreit:` (Konflikt) und die Beziehung leidet.
- **Lehre**: Ein skeptischer Lehrer warnt die Kinder auch vor Aberglauben, den er widerlegt gesehen hat.
- **Pfarrer als Hüter**: Wurde vor kurzem Aberglaube widerlegt, predigt er sonntags gegen die Versuche. Die Frommen klammern sich dann wieder fester daran (+0.12).
- Ausgeübter Aberglaube, der nichts bewirkt, fällt Nicht-Hütern manchmal auf (−0.12).
- Fehler behoben: Nie getestete *negative* Vermutungen drifteten bisher unbegrenzt unter −1. Jetzt verblassen sie langsam gegen 0.
- Neue Statistik (`Stats`): `truthSpread`, `superstitionSpread` (0..1), `skeptiker`, `hueter`. Die Übersicht hat zwei neue Kurven.
- Personenpanel: Abzeichen „Skeptiker“, „Hüter des alten Wissens“, „Chronist“ (`AgentDetail.haltung`, `AgentDetail.chronist`).

### 2. Chronik ohne Wiederholungen (`server/newspaper.ts`, `Chronik.filter`)
- `Sim.story()` fragt nach den bisherigen Abklingzeiten `chronik.filter(key, kind, text, ids)`. Zurück kommt der (eventuell angereicherte) Text, oder `null` für „nicht schreiben“.
- Jede Art von Geschichte hat einen Langeweile-Wert, der um 5 % pro Tag abklingt (Halbwertszeit etwa 13 Tage). Er wird geführt pro Kategorie (Präfix des Schlüssels) **und** pro Text-Signatur: Namen werden zu X, Gebäude zu B, Zahlen zu N, verglichen werden die ersten 6 Wörter. Texte, die sich nur in Namen oder Zahlen unterscheiden, zählen also als dieselbe Art.
- Chance auf Aufnahme = Grundrate · exp(−1.4 · Langeweile) + 0.5 · Bemerkenswertes. Pro Kategorie wird einmal am Tag gewürfelt, viele Versuche am selben Tag summieren sich also nicht.
- Grundrate: Routine-Geschichten haben eine niedrige (Gottesdienst und Gasthaus 0.06, Rat beim Pfarrer 0.10, Sorgen und Erkunden 0.25, Teilen 0.3, Proben 0.4, Disput 0.3 …). **Unbekannte Kategorien** anderer Module bekommen 0.7: Die ersten Einträge kommen durch, Wiederholungen werden seltener.
- Bemerkenswert ist zum Beispiel: Rekordzahl (deutlich über dem alten Rekord, höchstens alle 14 Tage, Text „So viele wie noch nie!“), das erste Mal für diese Person (nur bei Schlüsseln pro Person), ein neuer Ort (keine Wohnhäuser), eine **Predigt zu einem neuen Thema** (Text wird ergänzt: Trost nach einem Todesfall, Ernte, Teilen in der Not, „warnt davor, Gott mit Versuchen herauszufordern“ …, verglichen mit den letzten 6 Themen) oder ein **ungewöhnlicher Gast** im Gasthaus (Pfarrer, Zugezogene, ein Stammtisch-Streit Skeptiker gegen Hüter, ein Greis).
- Nie gefiltert: `addChron` (Tod, Geburt, Entdeckungen, Ereignisse) sowie Geschichten mit `kind` birth/death und die Kategorie `saison`.
- Der Zustand (Langeweile, Rekorde, schon Gesehenes, letzte Predigten) wird in `SaveState.chronik` gespeichert.

### 3. Dorfzeitung „Der Dorfbote“ (`server/newspaper.ts`, `client/zeitung.ts`)
- Rolle **Chronist**: der Lehrer, sonst der neugierigste lesekundige Erwachsene. Die Rolle bleibt bei derselben Person. Gründung und Wechsel kommen in die Chronik.
- Jeden Montag (`dayAbs % 7 === 0`) erscheint eine Ausgabe aus den Chronik-Einträgen der Woche. Gedruckt wird nur, was das Dorf weiß: keine Geheimnisse aus Gottes Sicht wie „Niemand weiß es …“, und nur Einträge, die der Chronist oder mindestens 2 Leute kennen.
- **Ein** Nemotron-Aufruf pro Ausgabe (1100 Tokens, Timeout 60 s, Temperatur 0.7). Persona, Haltung, Freunde und Gegner sowie die Streitfrage gehen in den Prompt. Ausgabe als JSON: Titel plus 3 bis 5 Artikel, davon genau ein Meinungsartikel. Die Färbung kommt über Auswahl und Wortwahl, nicht über erfundene Tatsachen.
- Rückfall auf eine Vorlage, wenn die KI aus, nicht verfügbar oder fehlerhaft ist. Die Vorlage hat ebenfalls eine Färbung (Freunde werden gelobt, Gegner mit „Wie man hört …“ kleingeredet) und einen Meinungsartikel je nach Haltung. Die Ausgabe wird datiert, wenn die Woche endet.
- Gespeichert werden die letzten 20 Ausgaben (`SaveState.chronik.issues`). Die Init-Nachricht enthält `zeitung`; neue Ausgaben kommen als `{type:"zeitung", issue}`.
- Etwa die Hälfte der Lesekundigen liest die Ausgabe. Das landet als Erinnerung „Im Dorfboten gelesen: …“, bei Gegnern „typisch X, wie immer einseitig“. So fließt die Zeitung über die Persona in Gerede und Dialoge ein.
- Client: Knopf „Zeitung“ in der oberen Leiste (roter Punkt bei neuer Ausgabe) und ein Panel im Stil alter Zeitungen (Papiertextur, Serifenschrift, Kopfzeile, zwei Spalten, Initiale, abgesetzte Meinungsbox, Blättern mit ‹ Ältere / Neuere ›, Esc schließt). Styles und DOM erzeugt `client/zeitung.ts` selbst.

## Geänderte Dateien
- Eigene: `server/knowledge.ts`, `server/newspaper.ts` (neu), `client/zeitung.ts` (neu).
- Eingriffe in gemeinsame Dateien (alle mit `[Wissen & Chronik]` markiert):
  - `server/sim.ts`: Import; Feld `chronik = new Chronik(this)`; `SaveState.chronik?`; in `story()` vier Zeilen Filter-Hook; `daily()` → `this.chronik.daily()`; `initMsg` → `zeitung`; `detail()` → `...know.detailExtra(a), ...chronik.detailExtra(a)`; `save()`/`load()` je eine Zeile.
  - `shared/protocol.ts` (nur additiv): Stats-Felder, `AgentDetail.haltung/chronist`, ServerMsg `zeitung`, `ZeitungIssue`, `init.zeitung?`.
  - `client/main3d.ts`: Import, `initZeitung()`, `setZeitung` beim Init, `case "zeitung"`.
  - `client/ui3d.ts`: Import, Abzeichen in `updateDetail`, zwei Dashboard-Kurven.

## Messwerte (offline, ohne KI, 120 Dorftage ab Live-Stand J4 T238; einschließlich der Module von Drama und Leben)
| | ursprünglicher Code | neuer Code, Filter aus | neuer Code, Filter an |
|---|---|---|---|
| Einträge (pro Tag) | 371 (3.1) | 659 (5.5) | 258 (2.1) |
| größte 3 Arten zusammen | 47.8 % | 29.8 % | 15.5 % |
| „sucht Rat bei Pfarrer“ | 43 | 46 | 7 |
| „Volles Haus im Gasthaus“ | 29 | 40 | 11 (meist mit Rekord oder Gast) |
| „Sonntagsgottesdienst“ | 17 | 17 | 4 (neues Predigtthema oder Rekord) |
| größter Einzelanteil | 20.8 % | 13.7 % | 5.8 % |

Verbreitung (Anteil der 12-Jährigen und Älteren, die überzeugt sind; Mittel über die 6 wahren bzw. die 8 falschen Ideen):
- Start: wahr 75 %, Aberglaube 37 %. Alter Code nach 120 Tagen: wahr 77 %, Aberglaube 44 % (Aberglaube wuchs weiter).
- Neuer Code nach 120 Tagen (mehrere Läufe): wahr 63–77 %, Aberglaube 11–25 %. Hartnäckig bleiben vor allem Eichenlaub (≈ 40 %), Vollmondernte und rote Beeren. Hufeisen, Salz und Krähen gehen fast ganz zurück. Der Wahrheitsanteil sinkt teils, weil Zugezogene ohne Wissen kommen (31 → 34–37 Personen ab 12).
- Etwa 12–24 Versuche vor Zeugen pro 120 Tage, 17 Zeitungsausgaben.

Testskript: `/tmp/claude-1001/s/436387090875/scratchpad/chron/offline.ts` (`bun offline.ts 120 [--nofilter] [--out=x.json]`).

## Bekannte Lücken
- Ein fehlgeschlagener Versuch (12 %) zu einem wahren Gesetz kann dessen Verbreitung deutlich drücken (einmal fiel Fieberkraut von 24 auf 9). Das ist gewollt realistisch, schwankt aber stark.
- Nemotron hält sich meist an die Meldungen, schmückt aber gelegentlich aus (Ich-Form, Wiederholungen im Meinungsartikel).
- Hörensagen über einen Versuch (Klatsch über den Chronik-Eintrag) ändert die Überzeugung nicht direkt. Das läuft nur über die Zeugen, die danach mit Beleg (`seen`) überzeugender sind.
- Bei Tempo 600× kann eine KI-Ausgabe einige Dorftage später erscheinen (sie ist aber auf das Wochenende datiert).
