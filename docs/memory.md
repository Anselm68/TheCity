# Erinnerungen (`server/memory.ts`)

Jede Person behält höchstens 30 Erinnerungen, die neueste zuerst. Eine Erinnerung ist `{ text, importance, createdAt }`.

- **importance** (Wichtigkeit) ist eine Dezimalzahl 0–100, vergeben beim Schreiben (`Sim.remember(a, text, wichtigkeit)`; Stufen in `IMP`: crucial 90, important 70, love 78, medium 45, minor 20, trivial 10). Ein starkes Gefühl im Moment gibt bis zu 10 dazu, ein kleiner Zufall hält die Werte auseinander. Ohne Angabe gilt 45.
- **createdAt** ist die absolute Dorfminute. Alte Spielstände (Erinnerungen als Text „J21 T281: …“) bekommen sie aus dem Datum im Text (Mittag dieses Tages) und die Wichtigkeit 45.
- **Lebensdauer**: `7 + 83 × (Wichtigkeit / 100)^1.2` Tage – Kleinigkeiten nach etwa 7–20 Tagen, Einschneidendes 90 Tage. Länger erinnert sich niemand. Der nächtliche Durchgang (`nightlyExpiry`, aus `Sim.daily`) streicht, was abgelaufen ist. Kein Sprachmodell und kein Entscheidungsmodell ist daran beteiligt.
- **Platz**: läuft die Liste über, geht der Eintrag mit dem kleinsten *wirksamen* Wert (Wichtigkeit, die mit dem Alter auf 40 % fällt); bei Gleichstand der älteste.

## Was die Modelle sehen (`memoriesForPrompt`, `persona(…, { memories })`)

| Verwendung | Erinnerungen |
|---|---|
| Dialoge (kompakter Steckbrief, `memories: 3`) | die neueste + die mit dem besten wirksamen Wert + eine zufällige aus dem Rest |
| Entscheidungsmodell (kompakter Steckbrief) | nur die neueste |
| Ausführlicher Steckbrief | die zwei neuesten + eine nach Gewicht gezogene (Wichtigkeit, neuere etwas öfter) |

Die Personenansicht im Client zeigt weiterhin nur die Texte, neueste zuerst.

## Übernahme in einen laufenden Spielstand

Beim ersten Laden werden alle alten Erinnerungen mit Wichtigkeit 45 übernommen, das entspricht etwa 39 Tagen Lebensdauer. Was laut Datum älter ist, wird in der ersten Nacht vergessen.
