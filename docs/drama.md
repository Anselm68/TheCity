# Drama: Schicksal, Fehden & Ruf, Diebstahl & Dorfgericht, Dorfrat, Neuer Pfarrer

Modul: `server/drama.ts` (Klasse `Drama`, `sim.drama`). Client: `client/drama.ts`, `client/three/drama3d.ts`.

## Was es gibt

**Schicksal (Ereignis-Regie).** Eine Spannungsanzeige (`tension` 0..1) steigt bei ruhigem Dorf um etwa 0,014 pro Tag, dazu kommt etwas für offene Fehden. Nach einer Krise fällt sie auf 0,05, nach mittleren Ereignissen um 0,18, nach leichten um 0,05. Alle 6–11 Tage (nach Krisen 14–20) wählt das Schicksal ein gewichtetes Ereignis. Die Wahl richtet sich nach Jahreszeit, Zustand und Mindestabstand je Typ; Wiederholungen der letzten drei Ereignisse werden bestraft. Krisen (Missernte, Hochwasser, Seuche) kommen frühestens 45 Tage nach der letzten Krise und nur ab einer Spannung von 0,4. Die Seuche braucht 70 Tage Abstand, dauert nur 8–13 Tage und endet mit einem Dankgottesdienst. Ist die Stimmung gedrückt, werden Fest und Händlerzug wahrscheinlicher. Die Ereignisse laufen tagsüber über Timer (Brand abends, Kind vermisst nachmittags).
- Bestehende Ereignisse: Missernte (der Kornspeicher rettet einen Teil), Fremder, Unwetter, Fest, Seuche, Geldbörse.
- Neue Ereignisse: **Brand** (Haus brennt, Nachbarn bilden eine Eimerkette, die Familie verliert 30 % ihrer Münzen; Jeff entscheidet, ob Verwandte oder Freunde sie aufnehmen, sonst geht sie ins Gasthaus; Wiederaufbau nach 25–40 Tagen, die Kasse zahlt bis 80). **Wölfe** (12–22 Tage, Angriffe auf Holzfäller und Erkunder, gerissene Schafe, Dorfrat stimmt über eine Wolfsjagd ab; die Jagd gelingt oder scheitert, der Held gewinnt Ruf). **Hochwasser** (Frühling: Vorräte −20 %, Mühle beschädigt, Bauern verlieren Münzen, Helfer am Fluss, gemeinsame Not). **Händlerzug** (Käufer geben Münzen nach außen ab, Neuigkeiten aus der Fremde, Neid am zweiten Tag). **Steuereintreiber** (6 % der Münzen, höchstens 60 pro Person, dazu 10 % der Kasse; Obrigkeit sinkt, Wut; der Dorfrat kann eine Verweigerung beschließen, dann 50 % Erfolg oder beim nächsten Mal doppelt). **Wanderprediger** (echter, vorübergehender Bewohner, 3–5 Tage; predigt gegen den Pfarrer auf zwei Glaubenspunkten, verschiebt Überzeugungen der Zuhörer, Streit mit dem Pfarrer und den Frommen). **Erbstreit** (beim Tod: 10 % an die Kasse, Rest an Ehepartner und Kinder, ohne Erben alles an die Kasse; Geschwister geraten mit Wahrscheinlichkeit in eine Fehde). **Kind vermisst** (Suchtrupp im Wald, Fund mit Erleichterung oder bange Nacht, sehr selten Tod). **Diebstahl**, **Dorfrat** (als Gott-Knöpfe).

**Fehden.** Für jedes Paar gibt es einen Groll `g`. Streit (Hooks in `dialogueOutcome` „streit“, `hear` Disput, `endConv` Zwist, Ratsbeschlüsse, Diebstahl, Erbe) lässt ihn wachsen, abhängig von Sturheit, Ärger und Zuneigung. Stufen: Kränkung (0,18), Fehde (0,42), Handgreiflichkeit (0,68, abends vor dem Gasthaus: Verletzung, beide verlieren Stimmung und Ruf, Zeugen erfahren davon), Dorfgericht (0,85 oder zwei Prügeleien: Sühne in die Kasse, Friedensschwur). Versöhnung: Die Zeit heilt; Vermittlung durch den Pfarrer oder gemeinsame Freunde (Jeff fragt den Sturerern); gemeinsame Not nach Krisen; freundliche Gespräche (`onAmity`).

**Diebstahl und Ruf.** Arme, auch Jugendliche ab 12, mit unter 4 Münzen und Hunger oder Neid geraten selten in Versuchung. Jeff entscheidet „Widersteht X der Versuchung?“, geformt durch die Gewissenskurve `conscienceCurve`; die Regel nutzt eine Gewissensformel wie beim Geldbörsen-Dilemma. Entdeckung (25–60 %) bringt Ruf −0,3, eine Fehde mit dem Opfer und das Dorfgericht am nächsten Morgen. Das Gericht besteht aus Pfarrer, Alten und den Angesehensten. Strafen: Buße, Pranger oder Arbeitsdienst (Jeff wählt für den Vorsitz); beim 2. Mal Pranger, beim 3. Mal Abstimmung über die Verbannung. Unentdeckte Diebe: Der Verdacht fällt manchmal auf Falsche, später ist ein Geständnis möglich. Ruf (−1..1) zerfällt langsam. Wer einen schlechten Ruf hat, wird gemieden (Beziehungen sinken, Einsamkeit steigt); ein guter Ruf bringt Wohlwollen und Gewicht im Rat. Ruf gibt es außerdem durch zurückgegebene Geldbörsen, aufgenommene Familien, gefundene Kinder, Jagderfolg und Vermittlung. Er erscheint in der Persona für Jeff und im Agentenpanel.

**Dorfrat.** Fragen kommen zu Beginn jeder Jahreszeit (Tag 5), wenn nötig zur Mitte (Tag 50), und bei Bedarf nach Ereignissen: Wolfsjagd, Darf der Fremde bleiben, Verbannung, Verweigerung beim Steuereintreiber, Pfarrer absetzen. Der Rat tagt höchstens alle 6 Tage und höchstens dreimal je Jahreszeit (dringende Fragen ausgenommen), um 18 Uhr auf dem Dorfplatz. Erwachsene stimmen ab: Für bis zu 8 zufällige Stimmen fragt das Programm Jeff (Persona und Frage, gemischt 70/30 mit der Regel), die übrigen stimmen nach ihren Überzeugungen ab. Die Beschlüsse ändern echte Regeln:
- Wochenabgabe in die **Gemeinschaftskasse** (`sim.treasury`): 0 / 0,5 / 1 / 2 / 3 % auf Münzen über 30, Standard 1 %.
- Armenhilfe: wöchentlich bis 6 Taler und Brot für Arme.
- Fremde erlaubt: `sim.drama.strangersAllowed()`; ist es verboten, ziehen Fremde nach 1–2 Tagen weiter.
- Verweigerung beim Steuereintreiber.
- Bauvorhaben aus der Kasse mit echtem Nutzen: Brunnen (Seuche klingt schneller ab), Kornspeicher (weniger Verderb, Missernte-Reserve), Brücke (Händler verdienen mehr, Händlerzug häufiger, weniger Hochwasserschaden), Palisade (weniger Wolfsangriffe).

Die Chronik nennt das Ergebnis, das Stimmenverhältnis und die Anführer beider Lager. Wer mit starker Meinung verliert, ärgert sich und kann sich mit dem Anführer der Gegenseite verkrachen.

**Neuer Pfarrer.** Ist der Pfarrer älter als 62, bittet er mit etwa 1/45 pro Tag um einen Nachfolger. Stirbt er oder wird die Stelle frei, kommt nach 2–5 Tagen ein Pfarrer von außen; statt eines Bauern übernimmt kein Dorfbewohner, Hook in `fillVacancy`. Ist die Stelle länger als 8 Tage unbesetzt, wird erneut angefordert. Bei einem Skandal (Ruf unter −0,35) kann der Rat die Absetzung beschließen. Jeder neue Pfarrer hat eine von fünf Lehren (streng, milde, aufgeklärt, Fleiß, Armut), jede anders als die vorige. Wöchentliche Predigten ziehen die Kirchgänger auf allen fünf Überzeugungen langsam zur Lehre, bei Jungen auch den Kern. Alte Gläubige über 45 widersetzen sich anderthalb Jahre lang und murren.

**Sichtbar.** Ein brennendes Haus wird abgedunkelt und bekommt flackernde Flammen und Licht, ein abgebranntes Haus wird verkohlt dargestellt; dazu ein Wolfsrudel am Waldrand (`client/three/drama3d.ts`). Viele Ereignisse schicken die Leute irgendwohin (Löschkette, Suchtrupp, Sandsäcke, Markt, Ratsversammlung, Pranger, Jagd). Der Gott-Modus hat jetzt die Gruppen „Natur & Dorf“ und „Schicksal“. Das Agentenpanel zeigt unter den Überzeugungen Ruf, Notizen (verletzt, beim Stehlen erwischt) und offene Fehden. Die Übersicht hat einen Kasten „Dorfordnung“ (Kasse, Abgabe, Fremde, Armenhilfe, Grundherr, Pfarrer, Fehden, Schicksal, Bauvorhaben).

**Chronik.** Seltene, wichtige Dinge laufen über `addChron`: Ereignisbeginn, Ratsbeschlüsse, Gerichtsurteile, neuer Pfarrer, Erbstreit, Jagdergebnis. Alles, was sich wiederholen kann, läuft über `story()` mit stabilem Kategorie-Präfix und damit durch den Neuheitsfilter: `fehde:`, `handgemenge:`, `versoehnung:`, `diebstahl:`, `gestaendnis:`, `aufnahme:`, `wiederaufbau:`, `wolfsangriff:`, `schafe`, `woelfe_weg`, `wolfsjagd`, `suchnacht:`, `kraenkung:`, `pranger:`, `murren:`, `prediger:`, `abgabe`, `armen`, `bau`, `neid:`, `erbe:`, `grenzstreit`.

## Anbindung an Leben (`sim.life`)
- `nightWatch()` (Schutz 0..0,7): Die Wache senkt die Versuchung zu stehlen, macht die Entdeckung wahrscheinlicher (+0,5·w) und kann einen Brand in der Nacht früh löschen (Wahrscheinlichkeit 0,5·w). Sonst verringert sie den Schaden. Alle Aufrufe sind abgesichert, falls das Modul fehlt.
- `hunters()`: Jäger werden für die Wolfsjagd bevorzugt und erhöhen die Erfolgswahrscheinlichkeit (+0,1 je Jäger).
- Leben zahlt in `sim.treasury` ein und ruft `drama.strangersAllowed()` und `drama.onArrival()` auf. Erbe und Erbstreit liegen bei Drama.

## Hook-Zeilen in gemeinsamen Dateien (alle mit „drama“ kommentiert)
- `server/sim.ts`:
  - Import.
  - Felder `treasury` und `drama`.
  - In `SaveState`: `treasury?` und `drama?`.
  - Aufrufe von `this.drama.onAmity` und `this.drama.onDispute` in `dialogueOutcome`, `endConv` und `hear`.
  - `drama.step()` in `step()`, `drama.daily()` in `daily()`.
  - Priester-Hook in `fillVacancy`, `drama.onDeath` in `die()`.
  - `if (this.drama.god(ev)) return;` in `god()`, `drama.onArrival(s)` im Fall „stranger“.
  - `drama.addRep` bei zurückgegebener Geldbörse.
  - `village` in `stats()`, `...drama.detail(a)` in `detail()`, dazu Speichern und Laden.
- `shared/protocol.ts` (nur additiv): `VillageView`, `Stats.village?`, `AgentDetail.ruf?/feuds?/standing?`, 10 neue `GodEvent`-Werte.
- `server/ai/brain.ts`: `askNoul` und `askChoice` mit eigenem `dramaBudget` (0,5/s, Burst 12).
- `server/ai/persona.ts`: eine Zeile `sim.drama?.personaLine(a)`.
- `server/main.ts`: `DRAMA_GODS` in der GODS-Liste.
- `client/ui3d.ts`: gruppierte Gott-Knöpfe, `rufHtml`, `drawDorfordnung`.
- `client/main3d.ts`: `DramaFx`.
- `client/style3d.css`: Block `[Drama]`.
- `tools/mock-server.ts`: Fallback-Text für die neuen GodEvents (Typfehler behoben).

Alte Spielstände laden ohne Änderung: Alle Felder haben Standardwerte, das erste Ereignis kommt nach 3 Tagen, die erste Krise frühestens nach etwa 15 Tagen.

## Abstimmung (offline, 120 Dorftage ab Live-Stand, ohne KI, 3 Seeds, jeweils gegen die Baseline mit abgeschaltetem Drama)
| Seed | Stimmung Drama / Baseline | Chronik-Muster (verschieden) | Ereignistypen | Ratsentscheidungen | Fehden / Versöhnungen | Diebstähle | Pop. min |
|---|---|---|---|---|---|---|---|
| 0 | 0,353 / 0,377 (mit Seuche) | 112 / 88 | 9 | 4 | 1 / 0 | 2 | 57 |
| 1 | 0,367 / 0,370 | 126 / 81 | 9 | 5 | 4 / 2 | 3 | 59 |
| 2 | 0,381 / 0,383 | 101 / 92 | 9 | 6 | 0 / 0 | 1 | 59 |

Etwa 9–12 Ereignisse in 120 Tagen, darunter eine Krise; 3–6 Ratsbeschlüsse (rund 1–3 pro Jahreszeit); Verbannungen selten. Die Stimmung liegt im Mittel um etwa 0,01 niedriger; das kommt fast ganz von der Seuche (−0,2 Stimmung solange sie dauert). Ohne Seuche ist sie gleich (0,388 gegenüber 0,391). Die Münzen sinken gegenüber der Baseline um rund 20–25 % (Abgabe in die Kasse, Steuereintreiber, Händler), was gewollt ist: Vorher wuchs das Geld immer weiter. Kurzer Lauf mit KI (eigener Server :8441, alle Gott-Knöpfe ausgelöst): keine Fehler, Jeff entscheidet Abstimmungen, Aufnahme nach Brand und Gerichtsurteile.

Testskript: `/tmp/claude-1001/s/436387090875/scratchpad/drama/offline.ts [Tage] [on|off] [Seed]`.

## Bekannte Lücken
- Wer verbannt wird oder weiterzieht (Prediger, abgewiesener Fremder), bekommt `alive=false` mit `cause` „verbannt“ bzw. „weitergezogen“. In `detail()` steht dann „† Gestorben (verbannt)“; der Zähler `deaths` wird nicht erhöht. Life hat ein eigenes `depart()`; die beiden könnten vereinheitlicht werden.
- Beim Erbe werden die Münzen von Verstorbenen verteilt. Falls Life ebenfalls etwas vererbt, zählt nur, wer zuerst läuft (Drama setzt `dead.coins = 0`).
- Kauft der Gastgeber über Life ein anderes Haus, ziehen die aufgenommenen Familien mit um. Beim Wiederaufbau kehren sie trotzdem korrekt zurück.
- Die Wölfe sind in der 3D-Ansicht klein und im Wald schwer zu sehen. Die Flammen sind einfache Kegel.
