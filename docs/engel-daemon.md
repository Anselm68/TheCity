# Engel & Dämon: Raffael und Bartimäus

Zwei übernatürliche Figuren, eigene Schöpfungen (keine Anleihen bei bekannten Vorlagen). Die Dorfbewohner sehen nur einen stillen Pilger und einen charmanten Wanderhändler. Was die beiden wirklich sind, weiß nur der Beobachter: Er sieht es in der Übersicht, im Agentenpanel und im 3D-Bild.

## Die Figuren

**Raffael** (Engel, Beruf `pilgrim` = „Pilger“)
- Alter 56, Gewissen 0,98. Er wohnt bei Gastgebern.
- Ankunft 2–5 Tage nach dem Einspielen.
- Seine Taten („Einfälle“, Auswahl durch Jeff mit Regel-Rückfall wie in figures.ts):
  - `heilen`: Er besucht Kranke oder Verletzte. Am nächsten Morgen um 6 Uhr sind sie genesen („Seltsam: X ist über Nacht genesen, nachdem der stille Pilger bei ihm war.“).
  - `troesten`: Er tröstet Trauernde.
  - `gewissen`: Er redet jemandem ins Gewissen, der ein Geheimnis aus drama.ts trägt. Daraus kann ein Geständnis werden, gestohlenes Gut wird zurückgegeben.
  - `versoehnen`: Er vermittelt in einer Fehde aus drama.ts.
  - `gegenlicht`: Er geht jemandem nach, der Bartimäus erlegen ist.
  - `helfen`: Er arbeitet ohne Lohn auf dem Feld oder bringt Brot.
  - `beten`: Er sammelt neue Kraft.
- Seine stille Gegenwart weckt das Gewissen der Menschen in seiner Nähe ein wenig (Aura).
- **Grenzen:**
  - Ob ein Bewohner auf ihn hört, entscheidet Jeff (`ai.jev.decide`, Typ `noul`, Priorität low, 4 s Zeitlimit, eigenes Budget 0,25/s mit Vorrat 5). Ohne KI greift eine Regel über Gewissen, Glaube, Sturheit und Herzenshärte.
  - Er hat eine **Kraft** von 0–1. Ist das Dorf hartherzig (Herzenshärte = Mischung aus Gewissensverhärtung, Schatten, offenen Fehden und Abstumpfung), schwindet sie. Jede Tat kostet ein wenig, Gebete helfen nur, wenn das Dorf nicht zu dunkel ist.
  - Unter 0,3 Kraft wirkt er „grau und erschöpft“ (Chronik, höchstens alle 30 Tage). Unter 0,1 geht er für 6–12 Tage in die Berge und kommt erholt zurück.
  - Er trägt keinen Groll und keine Fehden. Er neidet niemandem etwas.

**Bartimäus** (Dämon, Beruf `peddler` = „Wanderhändler“)
- Alter 55, Gewissen 0,05. Er wohnt im Gasthaus.
- Ankunft 6–10 Tage nach dem Einspielen, also nach Raffael.
- Seine Einfälle:
  - `neid`: Er flüstert Neid ein.
  - `diebstahl`: Er stiftet über den Diebstahl-Timer von drama.ts an. Höchstens alle 9 Tage und nur, wenn das Dorf stabil ist.
  - `betrug`: Er verleitet zu falschem Gewicht auf dem Markt. Fliegt mit 22 % pro Tag auf.
  - `stolz`: Er weckt Stolz.
  - `eifersucht`: Er sät Eifersucht und Flirt, jugendfrei.
  - `tratsch`: Er verbreitet Tratsch.
  - `fehde`: Er schürt Fehden. Nur kleine (Stufe ≤ 2), alle 7 Tage.
  - `gluecksbringer`: Er verkauft „Glückstaler“. Das ist eine echte Aberglaubens-Hypothese `daemon_glueckstaler` in knowledge.ts, die geprüft und widerlegt werden kann.
  - `geschichten`: Er erzählt Geschichten im Gasthaus.
- Er senkt das Gewissen derer, die ihm erliegen. Die Gewissensdrift ist begrenzt auf −0,15 bis +0,12 und bildet sich um 2 % pro Tag zurück.
- **Grenzen:**
  - Er kann niemandem direkt schaden. Er meidet die Kirche und den Sonntagsgottesdienst.
  - Der Pfarrer und sehr Fromme sind für ihn unempfindlich („abgeprallt“).
  - Ob jemand ihm erliegt, entscheidet Jeff (Persönlichkeit, Glaube, Gewissen). Sonst greift die Regel.
  - Wächst das Misstrauen (mehr als 35 % der Erwachsenen glauben, „der Händler bringt Unglück“), zieht er für 12–25 Tage weiter. Danach hat er 25 Tage Schonfrist, und das Misstrauen ist bei seiner Rückkehr stark verblasst.
  - Dazu kommen gelegentliche Handelsreisen.

**Beide**
- **Unsterblich:** Gefahrenmultiplikator 0. Raffaels Segen senkt bei Geheilten eine Zeit lang das Sterberisiko (×0,4). Sie heiraten nicht (Beziehungen gedeckelt), stimmen im Dorfrat nicht aktiv, schreiben keine Briefe und empfehlen nichts.
- **Wette um die Seele des Dorfes:**
  - Alle 6–10 Nächte treffen sie sich heimlich am Brunnen, um 23 Uhr.
  - Der Wortwechsel entsteht aus Vorlagen mit den echten Taten der letzten Tage.
  - Höchstens alle 10 Tage wird er per LLM umformuliert, und nur bei Geschwindigkeit ≤ 60.
  - Manchmal sieht ein Nachtschwärmer die beiden („…stritten leise wie zwei, die sich seit Ewigkeiten kennen“).
- **Elastische Waage:** Keiner gewinnt. Je weiter sie zu einer Seite kippt, desto schwerer fällt dieser Seite der nächste Gewinn (Faktor 0,25–1,75).
- **Gerüchte:**
  - „Der Pilger ist ein Heiliger“ und „der Händler bringt Unglück“ wachsen durch Hörensagen und erscheinen in der Chronik ab 6 Gläubigen.
  - Ist der Pfarrer selbst misstrauisch, predigt er gegen „die süße Zunge, die Zwietracht sät“.
  - Einmalig lädt er den Pilger in die Kirche ein.
  - Die Gerüchte fließen auch in die Persona-Zeile der Dialoge (Nemotron) ein, sodass beide in Gesprächen ihrem Wesen gemäß sprechen.

## Oberfläche

- **Gott-Modus, Gruppe „Engel & Dämon“:**
  - „Raffael senden“ und „Bartimäus senden“: Ankunft, oder Rückkehr, falls die Figur gerade fort ist.
  - „Raffael wirkt“ und „Bartimäus flüstert“: sofort ein Einfall.
- **Übersicht → Seelenwaage:**
  - Zeiger von Bartimäus bis Raffael.
  - Werte Waage, Licht/Schatten, Seelen (Licht / unentschieden / Schatten), Ø Gewissen, Herzenshärte.
  - Zustand beider Figuren (im Dorf oder fort, Raffaels Kraft), Gerüchte.
  - Verlaufskurve der Waage.
  - Ein Punkt pro Bewohner, gefärbt nach Neigung (Tooltip mit Werten).
  - Taten-Zähler und das letzte Gespräch am Brunnen.
  - Die Übersicht ist jetzt scrollbar (style3d.css). Vorher war ihr unterer Teil bei 900 px Höhe abgeschnitten.
- **Agentenpanel:** Zeile „Licht ▮▮ Schatten ▮▮“ mit Notizen (z. B. „hält den Pilger für einen Heiligen“, „trägt einen Glückstaler“). Bei den beiden selbst erscheint dazu die Figuren-Karte aus figures.ts mit Kraft und Bilanz.
- **3D-Darstellung:**
  - Raffael: helles Gewand mit Saum, Jakobsmuschel und Stab. Ein schwacher Heiligenschein (additiver Ring) und ein leiser Schimmer.
  - Bartimäus: dunkelroter Rock mit Schößen, Goldknöpfe, karmesinrotes Halstuch, dunkler Hut mit rotem Band, Münzen in der Hand. Einige Glutfunken und dunkle Rauchwölkchen.
  - Die Effekte sind nur aus der Nähe (Kameradistanz unter ~15) oder nachts sichtbar.

## Dateien

- `server/seelen.ts` (neu, ~1230 Zeilen): die gesamte Logik.
  - Klasse `Seelen` mit Speicherstand `SeelenSave`: inf, drift, holy, dread, blessed, kraft, away, charm, deeds, counters, hist usw.
  - Alle Felder haben Standardwerte, alte Spielstände laden unverändert.
- `client/seelen.ts` (neu): Gott-Knöpfe, Seelenwaage, Seelenzeile im Panel.
- `client/three/seelen3d.ts` (neu): Heiligenschein, Glut und Rauch.
- **Einhängepunkte**, alle mit `[Engel/Dämon]` markiert:
  - `shared/protocol.ts` (additiv):
    - Jobs `pilgrim` und `peddler`.
    - `Stats.seelen?: SeelenView` und `AgentDetail.seele?`.
    - GodEvents `fig_engel`, `fig_daemon`, `seelen_raffael`, `seelen_bartimaeus`.
  - `server/figures.ts`:
    - FIG_DEFS `engel` und `daemon`, FIG_GODS, `SEELEN_KINDS`.
    - Ankunftstermine und Unterkunft.
    - decide, options und act werden an seelen.ts weitergereicht.
    - Weder Dorfrat-Empfehlung noch Briefe.
    - Persona-Ergänzung, Gott-Ereignis „senden“ bei Abwesenheit.
  - `server/sim.ts`:
    - Import, Save-Feld und `seelen = new Seelen(this)`.
    - Aufrufe von preDecide, onHear, step, daily, hazardMult, god, view (Stats), detail, save und load.
    - Hemdfarben.
  - `server/main.ts`: `SEELEN_GODS` in GODS.
  - `server/speech.ts` und `client/labels.ts`: Berufsnamen.
  - `server/houses.ts:577`: Der Pilger neidet keine Häuser.
  - `client/ui3d.ts`: Gott-Gruppe, `renderSeele`, `drawSeelen`.
  - `client/three/people.ts`: Kleidung, Werkzeug, Effekte.
  - `client/three/scene.ts`: Nacht und Kameradistanz für die Effekte. „weitergezogen“ wird als „fortgezogen“ markiert.
  - `client/style3d.css:117`: Übersicht scrollbar.

## Abstimmung (offline, 120 Tage, KI aus, Spielstand Jahr 5 Tag ~276, 81 Bewohner)

| Lauf | Einw. Ende (min) | min. Vorräte | min. Stimmung | Diebstähle | Schlägereien | Fehden St.2/3/4 | Versöhnungen | Ø Gewissen | Waage Ende |
|---|---|---|---|---|---|---|---|---|---|
| ohne, Seed 0 | 83 (80) | 7081 | 0,23 | 0 | 4 | 6/5/6 | 5 | 0,594 | – |
| ohne, Seed 1 | 87 (81) | 7349 | 0,05 | 0 | 7 | 8/7/8 | 7 | 0,596 | – |
| ohne, Seed 2 | 83 (81) | 5283 | 0,06 | 2 | 6 | 9/6/4 | 11 | 0,593 | – |
| mit, Seed 0 | 86 (81) | 7350 | 0,23 | 0 | 4 | 8/6/7 | 15 | 0,625 | +0,03 (L 0,21 / S 0,19; 18 Licht / 15 Mitte / 13 Schatten) |
| mit, Seed 1 | 86 (81) | 8610 | 0,20 | 1 | 7 | 9/7/7 | 11 | 0,602 | −0,06 (L 0,20 / S 0,23; 13/16/17) |
| mit, Seed 2 | 88 (81) | 8064 | 0,25 | 1 | 5 | 7/5/3 | 16 | 0,606 | 0,00 (L 0,22 / S 0,22; 16/15/14) |

- **Waage:** schwankt über die 120 Tage zwischen etwa −0,10 und +0,05. Keine Seite gewinnt.
- **Taten pro Lauf:**
  - Raffael: 2–5 Heilungen, 5–7 Versöhnungen, gelegentlich ein Geständnis mit Rückgabe.
  - Bartimäus: 5–10-mal erlegen, 18–32-mal widerstanden, 1–4 Betrügereien, 0–1 angestiftete Diebstähle.
  - Glückstaler werden ein paar Mal verkauft (die Hypothese wird teils geprüft und widerlegt).
  - Treffen am Brunnen: 12–14.
- **Dorf:** bleibt stabil. Keine Diebstahl-Kaskaden. Die Stimmung ist eher besser (min. 0,20–0,25 gegenüber 0,05–0,23 ohne), Ø Gewissen leicht höher (+0,01 bis +0,03), aber keine Heiligen.
- **Bartimäus’ Abwesenheiten:** 0–1 Handelsreisen pro Lauf.
- **Belastungstest** (12 künstliche Fehden, Gewissen −0,2, Abstumpfung 0,4): Raffaels Kraft sinkt in ~24 Tagen auf 0, er geht für 9 Tage in die Berge und kommt erholt zurück.
- **Speichern/Laden:** Hin und zurück identisch. Ein alter Spielstand ohne `seelen` lädt.
- **Vor der Abstimmung** (erste Fassung) gewann Raffael klar (Waage ~+0,5), und Bartimäus pendelte wegen Misstrauens 3–4-mal hin und her. Behoben:
  - elastische Waage,
  - Schonfrist nach der Rückkehr,
  - schneller verblassendes Misstrauen,
  - schwächere Aura,
  - Bartimäus’ Überzeugungen gemäßigt (vorher zu viele Streitigkeiten mit ihm).

## Kurzer KI-Lauf (Kopie des Live-Stands, Port 8443)

- Beide per Gott-Modus geschickt, „wirkt“ und „flüstert“ ausgelöst, ~6 Dorftage gelaufen.
- Jeff wurde für die Seelen-Entscheidungen gefragt. Insgesamt blieben die JEV-Aufrufe im üblichen Budget (Ø ~400 ms, wenig Abweisungen).
- Dialoge mit Raffael und Bartimäus klingen passend, z. B.
  - Raffael: „Dann prüfe es selbst. Trinke ein Glas und sieh, was in dir geschieht.“
  - Bartimäus: „Ruhe. Auch ein Narr kann recht haben – manchmal sogar ohne es zu wissen.“
- Das LLM-umformulierte Brunnengespräch: „Die Waage neigt sich; ich halte den Atem an.“ – „Der Schatten lacht leise; ich warte auf den Sturm.“
- Screenshots: Heiligenschein bei Nacht gut sichtbar, aber dezent. Bartimäus mit Hut und rotem Rock. Seelenwaage in der Übersicht. Nachts färbt der Auswahlring die Figuren warm.

## Lücken / Ideen

- Geständnisse sind selten (0–1 pro Lauf), weil es nur wenige Geheimnisse aus drama.ts gibt.
- Der Gerüchte-Schwellenwert (6 Gläubige) wird offline selten erreicht. Im Live-Spiel mit KI-Gesprächen dürfte er öfter erreicht werden.
- Der Gott-Knopf „Raffael wirkt“ greift nur, wenn er im Dorf ist. Ist er fort, holt ihn „Raffael senden“ zurück.
- Bartimäus erbt Alltagsziele aus dem allgemeinen Ziel-System (z. B. „Neidet X den Wohlstand“). Das passt, ist aber nicht eigens gestaltet.
- Die Verlaufskurve hat einen Messpunkt pro Dorftag (max. 120 Punkte); der Offline-Bericht zeigt nur jeden 10.
- Das alte 2D-Frontend (client/main.ts) zeigt die Seelenwaage nicht, nur 3D.
