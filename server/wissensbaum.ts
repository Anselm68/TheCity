// [Entwicklung] Der Wissensbaum: neue wahre Naturgesetze dieser Welt (Stufen 2–6) und neuer Aberglaube,
// dazu Hebel (Lever), Großprojekte des Dorfrats und die Zeitalter. Reine Daten – die Logik steckt in
// server/knowledge.ts (Beobachten nur, wenn die Voraussetzungen entdeckt sind) und server/entwicklung.ts.
//
// Die sechs alten Gesetze (fieberkraut, brache, blaupilz, eichenrinde, mondsaat, quellwasser) sind Stufe 1.
// Ein Gesetz kann erst vermutet werden, wenn alle `requires` im Dorf entdeckt sind (sim.discovered).
// Wirksam ist ein Gesetz, solange es ein Lebender weiß oder es im Buch des Kollegiums steht.
import type { Hyp } from "./knowledge.ts";

/** Stellschrauben der Welt, die Wissen und Bauten verändern (Multiplikatoren, `laune` additiv) */
export type Lever =
  | "feld" | "wachstum" | "acker" | "muehle" | "backen" | "holz" | "saege" | "weben" | "vieh"
  | "ziegel" | "kalk" | "glas" | "leder" | "verderb" | "gesund" | "kinder" | "geburt" | "werkzeug"
  | "fisch" | "sammeln" | "jagd" | "erkunden" | "lehre" | "forschung" | "handel" | "bau" | "fleiss"
  | "weg" | "nacht" | "laune" | "zuzug" | "karawane";

export const LEVER_DE: Record<Lever, string> = {
  feld: "Ernteertrag", wachstum: "Wachstum der Saat", acker: "Feldarbeit", muehle: "Mühle", backen: "Backstube",
  holz: "Holzschlag", saege: "Sägen", weben: "Weben", vieh: "Milch & Wolle", ziegel: "Ziegelbrand", kalk: "Kalkbrand",
  glas: "Glashütte", leder: "Gerberei", verderb: "Verderb der Vorräte", gesund: "Sterberisiko", kinder: "Kindersterblichkeit",
  geburt: "Geburten", werkzeug: "Verschleiß der Werkzeuge", fisch: "Fischfang", sammeln: "Sammeln", jagd: "Jagd",
  erkunden: "Erkundung", lehre: "Lehre & Schule", forschung: "Forschung", handel: "Handelspreise", bau: "Baufortschritt",
  fleiss: "Arbeit allgemein", weg: "Wege", nacht: "Sicherheit bei Nacht", laune: "Stimmung", zuzug: "Zuzug", karawane: "Karawanen",
};

export interface TreeHyp extends Hyp {
  /** 1 = old laws … 6 */
  tier: number;
  /** ids that must be discovered before anyone can think of this */
  requires: string[];
  /** mechanical effect while the law is known */
  mods?: Partial<Record<Lever, number>>;
  /** what it unlocks (German, for chronicle / UI) */
  unlock?: string;
}

// helper for compact definitions
const L = (o: Omit<TreeHyp, "truth"> & { truth?: boolean }): TreeHyp => ({ truth: true, ...o });

export const TREE: TreeHyp[] = [
  // ================================================================ Stufe 2
  L({ id: "fruchtfolge", tier: 2, requires: ["brache"], where: ["field"], mods: { feld: 1.1 },
    text: "Wo im Vorjahr Rüben standen, trägt das Korn besser – die Rübe gibt dem Boden zurück, was das Korn ihm nimmt.", short: "Rüben vor Korn: Fruchtfolge",
    clause: "das Korn besser trägt, wo im Vorjahr Rüben standen", anlass: "Auf dem alten Rübenacker steht das Korn dichter als überall sonst.",
    test: "sät Korn auf einen alten Rübenacker und auf einen Kornacker", unlock: "Fruchtfolge: +10 % Ernte" }),
  L({ id: "aschduenger", tier: 2, requires: ["brache"], where: ["field", "forest"], mods: { feld: 1.06 },
    text: "Holzasche, im Herbst über den Acker gestreut, macht saure Erde süß.", short: "Holzasche düngt den Acker",
    clause: "Holzasche saure Äcker fruchtbar macht", anlass: "Wo im letzten Herbst das Laubfeuer brannte, ist das Korn kräftig und grün.",
    test: "streut Asche auf die Hälfte eines Ackers", unlock: "Aschedüngung: +6 % Ernte" }),
  L({ id: "gerben", tier: 2, requires: ["eichenrinde"], where: ["forest", "smithy"], mods: {},
    text: "Tierhäute, wochenlang in Eichenlohe gelegt, werden zu festem Leder, das nicht fault.", short: "Eichenlohe gerbt Häute",
    clause: "Häute in Eichenlohe zu Leder werden, das nicht fault", anlass: "Das Fell, das in den Bottich mit Eichenrinde fiel, ist hart und fest geworden statt zu stinken.",
    test: "legt eine Haut in Eichenlohe und eine ins Wasser", unlock: "Gerben: der Dorfrat kann eine Gerberei bauen (Beruf Gerber, Leder)" }),
  L({ id: "trockenspeicher", tier: 2, requires: ["mondsaat"], where: ["home", "field"], mods: { verderb: 0.88 },
    text: "Korn, das auf luftigen Böden über Steinsockeln lagert, schimmelt nicht und lockt keine Mäuse.", short: "Luftige Speicher halten Korn",
    clause: "Korn über Steinsockeln nicht schimmelt", anlass: "Die Säcke auf dem Dachboden über dem Steinsockel sind trocken, die im Keller verschimmelt.",
    test: "lagert einen Sack Korn auf Steinen und einen auf dem Boden", unlock: "Trockenspeicher: weniger Verderb; Großer Kornspeicher möglich" }),
  L({ id: "quellfassung", tier: 2, requires: ["quellwasser"], where: ["hills", "well"], mods: { gesund: 0.95 },
    text: "Wasser, das man in Stein fasst und abdeckt, bleibt rein – offenes Wasser bringt Bauchgrimmen.", short: "Gefasstes Wasser bleibt rein",
    clause: "in Stein gefasstes Wasser rein bleibt", anlass: "Wer aus dem abgedeckten Quelltopf trinkt, hat nie Bauchweh – wer aus dem Tümpel schöpft, schon.",
    test: "fasst eine Quelle in Stein und vergleicht mit dem offenen Tümpel", unlock: "Quellfassung: weniger Krankheit" }),
  L({ id: "sudkessel", tier: 2, requires: ["fieberkraut"], where: ["home"], mods: { gesund: 0.95, kinder: 0.92 },
    text: "Wer das Wasser für Kranke vorher aufkocht, dessen Kranke werden schneller gesund.", short: "Abgekochtes Wasser für Kranke",
    clause: "Kranke mit abgekochtem Wasser schneller gesund werden", anlass: "Die Kranken, denen die Heilerin nur Fiebersud gab, standen früher auf als die anderen.",
    test: "gibt einem Kranken nur abgekochtes Wasser", practice: { intent: "kocht Wasser für die Kranken ab" }, unlock: "Abkochen: weniger Krankheit, Kinder überleben eher" }),
  L({ id: "fischreuse", tier: 2, requires: ["blaupilz"], where: ["river"], mods: { fisch: 1.4 },
    text: "Die Fische im Erlenbach ziehen in der Dämmerung flussauf – eine Weidenreuse, gegen die Strömung gestellt, fängt sie zuhauf.", short: "Reusen gegen die Strömung",
    clause: "eine Reuse gegen die Strömung in der Dämmerung viele Fische fängt", anlass: "Am Abend drängten sich die Fische alle an der Wurzel, gegen die Strömung gestemmt.",
    test: "stellt eine Weidenreuse gegen die Strömung", unlock: "Reusen: +40 % Fischfang" }),
  L({ id: "wildwechsel", tier: 2, requires: ["quellwasser"], where: ["forest", "hills"], mods: { jagd: 1.3 },
    text: "Das Rotwild zieht vor jedem Regen zu den Suhlen am Hang – wer dort wartet, kommt nicht leer heim.", short: "Vor dem Regen an die Suhlen",
    clause: "das Wild vor dem Regen an die Suhlen zieht", anlass: "Am Tag vor dem Gewitter standen drei Hirsche an der Suhle, sonst nie.",
    test: "wartet vor dem Regen an der Suhle", unlock: "Wildwechsel: +30 % Jagd" }),
  L({ id: "buchenkohle", tier: 2, requires: ["eichenrinde"], where: ["smithy", "forest"], mods: { werkzeug: 0.85 },
    text: "Buchenkohle glüht heißer als Kiefernkohle; Eisen aus Buchenglut wird zäh und hält länger.", short: "Buchenkohle macht zähes Eisen",
    clause: "Eisen aus Buchenkohle länger hält", anlass: "Die Axt aus dem Buchenfeuer ist noch scharf, die aus der Kiefernglut längst stumpf.",
    test: "schmiedet ein Eisen in Buchenglut und eines in Kiefernglut", unlock: "Buchenkohle: Werkzeug verschleißt langsamer" }),

  // ================================================================ Stufe 3
  L({ id: "schwerer_pflug", tier: 3, requires: ["fruchtfolge", "buchenkohle"], where: ["field", "smithy"], mods: { acker: 1.3 },
    text: "Ein Pflug mit eiserner Schar und schrägem Streichbrett wendet die schwere Erde, statt sie nur zu ritzen.", short: "Der schwere Wendepflug",
    clause: "ein Pflug mit Streichbrett die Erde wendet statt sie zu ritzen", anlass: "Das schief angenagelte Brett am Pflug hat die Scholle umgeworfen – darunter war die Erde schwarz und locker.",
    test: "nagelt ein Streichbrett an den Pflug und pflügt eine Furche", unlock: "Wendepflug: Feldarbeit +30 %" }),
  L({ id: "wasserrad", tier: 3, requires: ["fischreuse"], where: ["river"], mods: {},
    text: "Fallendes Wasser treibt ein Schaufelrad stärker als zwei Ochsen – am Grat fällt der Erlenbach steil genug dafür.", short: "Fallendes Wasser treibt ein Rad",
    clause: "fallendes Wasser ein Rad stärker treibt als zwei Ochsen", anlass: "Ein Brett, das im Wehr steckte, wurde vom Wasser so hart gedreht, dass es zerbrach.",
    test: "baut ein kleines Schaufelrad ins Wehr", unlock: "Wasserrad: der Dorfrat kann eine Wassermühle bauen" }),
  L({ id: "lederriemen", tier: 3, requires: ["gerben"], where: ["smithy", "home"], mods: { werkzeug: 0.85, fleiss: 1.03 },
    text: "Werkzeug mit gelederten Griffen und Lederriemen rutscht nicht und hält doppelt so lange.", short: "Ledergriffe schonen das Werkzeug",
    clause: "Werkzeug mit Ledergriffen länger hält", anlass: "Die Hacke mit dem umwickelten Stiel ist nach einem Sommer noch ganz – die anderen sind gesplittert.",
    test: "umwickelt einen Werkzeugstiel mit Leder", unlock: "Ledergriffe: Werkzeug hält länger, Arbeit +3 %" }),
  L({ id: "seife", tier: 3, requires: ["aschduenger", "sudkessel"], where: ["home"], mods: { gesund: 0.92 },
    text: "Asche und Talg, lange zusammen gesotten, ergeben Seife – wer sich damit wäscht, bleibt von Krätze und Fieber verschont.", short: "Seife aus Asche und Talg",
    clause: "Seife aus Asche und Talg vor Krätze und Fieber schützt", anlass: "Im Topf mit Asche und Fett ist eine glatte Masse geworden – wer damit die Hände wusch, bekam keinen Ausschlag.",
    test: "siedet Asche mit Talg und wäscht sich damit", practice: { intent: "siedet Seife aus Asche und Talg" }, unlock: "Seife: weniger Krankheit; Badehaus möglich" }),
  L({ id: "kalkmoertel", tier: 3, requires: ["trockenspeicher"], where: ["hills", "home"], mods: { kalk: 1.2, bau: 1.1 },
    text: "Kalk vom Grat, mit Flusssand und Wasser gelöscht, bindet Steine fest wie gewachsenen Fels.", short: "Kalkmörtel bindet Stein",
    clause: "gelöschter Kalk mit Sand Steine fest bindet", anlass: "Der Kalkbrei, der über die Mauersteine lief, ist hart geworden wie Stein.",
    test: "mauert zwei Steine mit Kalkbrei und versucht sie zu lösen", unlock: "Kalkmörtel: Steinwege möglich, Bauen +10 %" }),
  L({ id: "kleeweide", tier: 3, requires: ["fruchtfolge"], where: ["meadow", "field"], mods: { vieh: 1.3 },
    text: "Klee auf der Brachweide macht die Kühe fett und die Milch reich.", short: "Klee macht reiche Milch",
    clause: "Klee auf der Weide die Milch reicher macht", anlass: "Die Kuh, die immer am Kleefleck graste, gibt die fetteste Milch im Dorf.",
    test: "treibt eine Kuh auf Klee und misst die Milch", unlock: "Kleeweide: +30 % Käse und Wolle" }),
  L({ id: "trittwebstuhl", tier: 3, requires: ["kleeweide"], where: ["home"], mods: { weben: 1.5 },
    text: "Hebt man die Fäden mit Tritten statt mit der Hand, webt man doppelt so schnell und gleichmäßiger.", short: "Der Trittwebstuhl",
    clause: "ein Webstuhl mit Tritten doppelt so schnell webt", anlass: "Die Weberin hat aus Ungeduld mit dem Fuß nachgeholfen – und das Tuch wurde schneller fertig.",
    test: "baut Tritte an den Webstuhl", unlock: "Trittwebstuhl: Weben +50 %" }),
  L({ id: "plenterschlag", tier: 3, requires: ["aschduenger"], where: ["forest"], mods: { holz: 1.3 },
    text: "Wer nur die alten Bäume schlägt und die jungen stehen lässt, dem wächst der Wald schneller nach, als er schlagen kann.", short: "Nur die Alten schlagen",
    clause: "der Wald schneller nachwächst, wenn man nur die alten Bäume schlägt", anlass: "Im Waldstück, wo man nur die dicken Eichen holte, stehen jetzt doppelt so viele junge Bäume.",
    test: "schlägt in einem Stück nur die alten Bäume", unlock: "Plenterschlag: +30 % Holz" }),
  L({ id: "kraeuterkunde", tier: 3, requires: ["fieberkraut", "blaupilz"], where: ["forest", "meadow"], mods: { gesund: 0.95 },
    text: "Heilkräuter verlieren ihre Kraft nicht, wenn man sie kopfüber im Dunkeln trocknet statt in der Sonne.", short: "Kräuter im Dunkeln trocknen",
    clause: "im Dunkeln getrocknete Kräuter ihre Kraft behalten", anlass: "Das Fieberkraut vom dunklen Dachboden wirkt im Winter noch – das von der Fensterbank nicht.",
    test: "trocknet ein Bund im Dunkeln und eines in der Sonne", unlock: "Kräuterkunde: Heilmittel auch im Winter" }),
  L({ id: "raeuchern", tier: 3, requires: ["fischreuse"], where: ["river", "home"], mods: { verderb: 0.85 },
    text: "Fisch und Fleisch, im kalten Buchenrauch gehängt, halten bis ins Frühjahr.", short: "Kalter Rauch hält Fleisch",
    clause: "Fleisch im kalten Rauch bis ins Frühjahr hält", anlass: "Der Fisch, der versehentlich über dem Herd hing, war nach Wochen noch gut.",
    test: "hängt einen Fisch in den Rauch und einen in die Kammer", unlock: "Räuchern: weniger Verderb" }),

  // ================================================================ Stufe 4
  L({ id: "gewoelbe", tier: 4, requires: ["kalkmoertel"], where: ["hills", "river"], mods: { bau: 1.1 },
    text: "Ein Bogen aus keilförmigen Steinen trägt mehr als jeder Balken – je schwerer die Last, desto fester sitzt er.", short: "Der Steinbogen trägt",
    clause: "ein Bogen aus Keilsteinen mehr trägt als ein Balken", anlass: "Die eingestürzte Scheune: nur der gemauerte Torbogen steht noch.",
    test: "mauert einen kleinen Bogen und belastet ihn", unlock: "Gewölbe: Steinbrücke möglich" }),
  L({ id: "tonroehren", tier: 4, requires: ["kalkmoertel", "quellfassung"], where: ["hills", "well"], mods: { gesund: 0.96 },
    text: "Gebrannte Tonröhren, mit Kalk verfugt, leiten Quellwasser rein bis in die Mitte des Dorfes.", short: "Tonröhren leiten Wasser",
    clause: "gebrannte Tonröhren Quellwasser rein ins Dorf leiten", anlass: "Durch die zerbrochene Röhre im Ziegelhaufen rann das Regenwasser bis ans andere Ende.",
    test: "legt drei Tonröhren hintereinander ans Quellwasser", unlock: "Tonröhren: Wasserleitung möglich" }),
  L({ id: "ziegelbrand", tier: 4, requires: ["kalkmoertel"], where: ["home", "river"], mods: { ziegel: 1.4 },
    text: "Ziegel werden hart wie Stein, wenn man den Ofen drei Tage langsam anheizt, statt ihn gleich aufzulodern.", short: "Langsamer Brand für harte Ziegel",
    clause: "langsam gebrannte Ziegel härter werden", anlass: "Die Ziegel vom Rand des Ofens, wo es nur langsam warm wurde, klingen hell und brechen nicht.",
    test: "brennt eine Reihe Ziegel langsam an", unlock: "Langsamer Brand: Ziegelei +40 %" }),
  L({ id: "pottasche", tier: 4, requires: ["seife", "ziegelbrand"], where: ["forest", "home"], mods: { glas: 1.5 },
    text: "Farnasche, ausgelaugt und eingedampft, gibt Pottasche – mit ihr wird das Glas klar wie Quellwasser.", short: "Farnasche macht klares Glas",
    clause: "Pottasche aus Farnasche das Glas klar macht", anlass: "Wo Farn im Ofen verbrannte, ist das Glas nicht grün, sondern hell geworden.",
    test: "schmilzt Sand einmal mit und einmal ohne Farnasche", unlock: "Pottasche: Glashütte +50 %" }),
  L({ id: "hebamme", tier: 4, requires: ["seife"], where: ["home"], mods: { kinder: 0.78, geburt: 1.1 },
    text: "Wöchnerinnen, die man warm hält und denen man nur mit gewaschenen Händen hilft, überstehen das Kindbett.", short: "Saubere Hände im Kindbett",
    clause: "Wöchnerinnen das Kindbett überstehen, wenn man sich vorher die Hände wäscht", anlass: "Die Frauen, denen die alte Base mit frisch gewaschenen Händen half, sind alle gesund geblieben.",
    test: "wäscht sich vor der Geburtshilfe die Hände mit Seife", practice: { intent: "hilft einer Wöchnerin" }, unlock: "Hebammenkunst: Mutter und Kind überleben eher" }),
  L({ id: "saegemuehle", tier: 4, requires: ["wasserrad"], where: ["river", "forest"], mods: { saege: 1.6 },
    text: "Dasselbe Rad, das das Korn mahlt, kann über eine Kurbel auch eine Säge auf und ab führen.", short: "Das Wasserrad führt die Säge",
    clause: "ein Wasserrad über eine Kurbel eine Säge führen kann", anlass: "Die Kurbelstange am Mühlrad schlug im Takt auf und ab – wie ein Sägemann.",
    test: "hängt eine Säge an die Kurbel des Rades", unlock: "Sägemühle: Bretter +60 %" }),
  L({ id: "talglicht", tier: 4, requires: ["seife"], where: ["home"], mods: { laune: 0.01 },
    text: "Talg, mit Bienenwachs und einem Docht aus Binsenmark gegossen, brennt die ganze Nacht ohne zu rußen.", short: "Talglichter brennen die Nacht",
    clause: "ein Talglicht mit Binsendocht die ganze Nacht brennt", anlass: "Die Kerze mit dem Binsendocht brannte noch, als der Hahn krähte.",
    test: "gießt eine Kerze mit Binsendocht", unlock: "Talglichter: der Dorfrat kann Laternen an den Wegen aufstellen" }),
  L({ id: "dreifelder", tier: 4, requires: ["fruchtfolge", "schwerer_pflug"], where: ["field"], mods: { feld: 1.12, wachstum: 1.05 },
    text: "Winterkorn, Sommerkorn und Brache im steten Wechsel – so ruht jedes Feld, und keines liegt zu lange brach.", short: "Dreifelderwirtschaft",
    clause: "Winterkorn, Sommerkorn und Brache im Wechsel mehr tragen", anlass: "Die drei Streifen am Hang, im Wechsel bestellt, tragen Jahr für Jahr gleich gut.",
    test: "teilt einen Acker in drei Streifen und wechselt", unlock: "Dreifelderwirtschaft: +12 % Ernte" }),
  L({ id: "sense", tier: 4, requires: ["schwerer_pflug"], where: ["field", "meadow"], mods: { acker: 1.12 },
    text: "Eine lange Sense mit Griffen am Stiel mäht dreimal so viel wie die Sichel, ohne dass der Rücken bricht.", short: "Die lange Sense",
    clause: "eine lange Sense dreimal so viel mäht wie die Sichel", anlass: "Der Knecht mit dem langen Stiel war mit seinem Streifen fertig, als die anderen noch knieten.",
    test: "mäht einen Streifen mit der Sense, einen mit der Sichel", unlock: "Sense: Ernte geht schneller" }),
  L({ id: "bienenkorb", tier: 4, requires: ["kleeweide"], where: ["meadow"], mods: { feld: 1.04, laune: 0.01 },
    text: "Bienen im Strohkorb neben dem Klee: Der Honig ist süß, und Klee und Bohnen tragen besser.", short: "Bienen am Klee",
    clause: "Bienen neben dem Klee die Felder besser tragen lassen", anlass: "Wo der wilde Bienenschwarm im Baum hängt, blüht und trägt alles reicher.",
    test: "stellt einen Bienenkorb an den Kleeacker", unlock: "Bienenkörbe: Honig, etwas mehr Ernte" }),

  // ================================================================ Stufe 5
  L({ id: "papier", tier: 5, requires: ["saegemuehle", "trittwebstuhl"], where: ["river", "home"], mods: { lehre: 1.2 },
    text: "Leinenlumpen, im Wasser gestampft und dünn geschöpft, ergeben Papier – billiger als Pergament.", short: "Papier aus Lumpen",
    clause: "gestampfte Leinenlumpen dünn geschöpft Papier ergeben", anlass: "Der Brei aus zerriebenem Leinen am Mühlrad ist auf dem Sieb zu einem dünnen Blatt getrocknet.",
    test: "stampft Lumpen und schöpft ein Blatt", unlock: "Papier: der Dorfrat kann eine Bücherei einrichten; Lehre +20 %" }),
  L({ id: "galltinte", tier: 5, requires: ["papier", "gerben"], where: ["forest", "home"], mods: { forschung: 1.2 },
    text: "Galläpfel von der Eiche, mit Eisenwasser gemischt, geben eine Tinte, die nie verblasst.", short: "Galltinte verblasst nie",
    clause: "Tinte aus Galläpfeln und Eisenwasser nie verblasst", anlass: "Der Fleck, wo Gallapfelsaft auf den rostigen Nagel tropfte, ist tiefschwarz und geht nicht ab.",
    test: "mischt Gallapfelsaft mit Eisenwasser und schreibt damit", unlock: "Galltinte: Forschung +20 %" }),
  L({ id: "rechenbrett", tier: 5, requires: ["papier"], where: ["home", "well"], mods: { verderb: 0.92, handel: 1.1 },
    text: "Mit Linien und Rechenpfennigen auf dem Brett lässt sich jeder Vorrat auf den Scheffel genau führen.", short: "Rechnen auf Linien",
    clause: "man mit Rechenpfennigen auf Linien jeden Vorrat genau führen kann", anlass: "Mit Steinchen auf den Fugen der Tischplatte hat der Händler schneller gerechnet als alle mit den Fingern.",
    test: "führt den Kornvorrat eine Woche auf dem Rechenbrett", unlock: "Rechenbrett: bessere Vorratsführung und Handelspreise" }),
  L({ id: "nordstein", tier: 5, requires: ["buchenkohle", "papier"], where: ["hills", "smithy"], mods: { erkunden: 1.5, karawane: 1.2 },
    text: "Ein Eisensplitter, mit dem schwarzen Nordstein vom Felsenkopf gestrichen und auf Wasser gelegt, weist immer zum Polarstern.", short: "Der Nordstein weist den Weg",
    clause: "ein mit Nordstein gestrichenes Eisen immer nach Norden zeigt", anlass: "Die Nadel, die neben dem schwarzen Stein lag, dreht sich in der Wasserschale immer in dieselbe Richtung.",
    test: "legt eine gestrichene Nadel auf ein Blatt im Wasser", unlock: "Nordstein: Erkundung +50 %, mehr Händler finden den Weg" }),
  L({ id: "linsen", tier: 5, requires: ["pottasche", "papier"], where: ["home"], mods: { forschung: 1.15, lehre: 1.1 },
    text: "Ein geschliffenes, gewölbtes Glas vergrößert die Schrift – auch alte Augen lesen damit wieder.", short: "Geschliffenes Glas vergrößert",
    clause: "gewölbtes Glas die Schrift vergrößert", anlass: "Durch den Glastropfen auf dem Brief sah der Alte die Buchstaben plötzlich riesengroß.",
    test: "schleift ein Glas rund und liest damit", unlock: "Lesesteine: Alte können weiter lehren und forschen" }),
  L({ id: "flaschenzug", tier: 5, requires: ["gewoelbe"], where: ["hills", "home"], mods: { bau: 1.3 },
    text: "Mit zwei Rollen und einem Seil hebt ein Mann, wofür sonst vier nötig sind.", short: "Rollen heben schwere Lasten",
    clause: "ein Mann mit zwei Rollen hebt, wofür sonst vier nötig sind", anlass: "Als das Seil über den zweiten Ast lief, zog der Junge den Stein allein hoch.",
    test: "hängt zwei Rollen auf und hebt einen Stein", unlock: "Flaschenzug: Bauen +30 %" }),
  L({ id: "wundpflege", tier: 5, requires: ["hebamme", "kraeuterkunde"], where: ["home", "forest"], mods: { gesund: 0.9 },
    text: "Wunden heilen ohne Brand, wenn man sie mit abgekochtem Wasser auswäscht und mit Schafgarbe verbindet.", short: "Wunden rein halten",
    clause: "ausgewaschene und mit Schafgarbe verbundene Wunden ohne Brand heilen", anlass: "Der Holzfäller, dessen Bein die Heilerin auswusch, lief nach zwei Wochen wieder – der andere hinkt noch.",
    test: "wäscht eine Wunde aus und verbindet sie mit Schafgarbe", unlock: "Wundpflege: weniger Tote; Spital möglich" }),

  // ================================================================ Stufe 6
  L({ id: "lettern", tier: 6, requires: ["galltinte", "linsen"], where: ["smithy", "home"], mods: { lehre: 1.4, forschung: 1.1 },
    text: "Buchstaben, einzeln aus Zinn gegossen und in einen Rahmen gesetzt, drucken hundert gleiche Seiten an einem Tag.", short: "Bewegliche Lettern",
    clause: "einzeln gegossene Buchstaben hundert gleiche Seiten drucken", anlass: "Der Schmied hat Zeichen in Zinn gegossen – und jedes, das man in Tinte drückt, sieht gleich aus.",
    test: "gießt drei Buchstaben und druckt ein Wort", unlock: "Lettern: Lehre +40 %" }),
  L({ id: "hemmrad", tier: 6, requires: ["flaschenzug", "nordstein"], where: ["home", "smithy"], mods: { fleiss: 1.06 },
    text: "Ein fallendes Gewicht, von einem Hemmrad Zahn um Zahn gebremst, misst die Stunden genauer als jede Sonnenuhr.", short: "Das Hemmrad misst die Stunden",
    clause: "ein von einem Hemmrad gebremstes Gewicht die Stunden misst", anlass: "Das Zahnrad am Brunnenseil tickte gleichmäßig – jeden Tag gleich oft zwischen Mittag und Abendläuten.",
    test: "baut ein Hemmrad und zählt die Schläge bis zum Abendläuten", unlock: "Uhrwerk: Arbeit im ganzen Dorf +6 %" }),
  L({ id: "windrad", tier: 6, requires: ["flaschenzug", "wasserrad"], where: ["hills"], mods: { muehle: 1.25 },
    text: "Auf dem Grat weht der Wind beständig genug, um Flügel zu drehen, die einen Mahlstein treiben – auch wenn der Bach zufriert.", short: "Wind mahlt auch im Winter",
    clause: "der Wind auf dem Grat Flügel dreht, die einen Mahlstein treiben", anlass: "Die Kinder haben auf dem Grat ein Flügelrad aus Spänen gebaut – es dreht sich unaufhörlich.",
    test: "stellt ein kleines Flügelrad auf den Grat", unlock: "Windrad: Mahlen +25 %" }),
  L({ id: "rieselwiesen", tier: 6, requires: ["tonroehren", "dreifelder"], where: ["field", "meadow"], mods: { feld: 1.1, wachstum: 1.06 },
    text: "Gräben, die im Sommer Bachwasser über die Felder rieseln lassen, retten die Ernte in trockenen Jahren.", short: "Bewässerungsgräben",
    clause: "Bewässerungsgräben die Ernte in trockenen Jahren retten", anlass: "Im trockenen Sommer war nur der Streifen grün, an dem der Mühlgraben überlief.",
    test: "gräbt eine Rinne vom Bach zum Acker", unlock: "Rieselwiesen: +10 % Ernte" }),

  // ================================================================ neuer Aberglaube (auch gestuft)
  { id: "aderlass", truth: false, tier: 3, requires: ["kraeuterkunde"], where: ["home"],
    text: "Ein Aderlass bei Vollmond reinigt das Blut von bösen Säften.", short: "Aderlass bei Vollmond",
    clause: "ein Aderlass bei Vollmond das Blut reinigt", anlass: "Nach dem Aderlass bei Vollmond fühlte sich der Bauer leicht wie eine Feder.",
    test: "lässt einem Kranken bei Vollmond zur Ader", practice: { intent: "lässt sich bei Vollmond zur Ader", coins: 1 } },
  { id: "neumondpflug", truth: false, tier: 3, requires: ["schwerer_pflug"], where: ["smithy", "field"],
    text: "Eine Pflugschar, bei Neumond geschmiedet, zieht leichter durch den Boden.", short: "Neumondschar zieht leichter",
    clause: "eine bei Neumond geschmiedete Pflugschar leichter zieht", anlass: "Die neue Schar vom Neumond glitt wie Butter durch den Acker.",
    test: "schmiedet eine Schar bei Neumond" },
  { id: "muehlopfer", truth: false, tier: 3, requires: ["wasserrad"], where: ["river"],
    text: "Wer dem Mühlrad zu Lichtmess ein Stück Brot opfert, dem bricht die Achse nicht.", short: "Brot fürs Mühlrad",
    clause: "ein Brotopfer ans Mühlrad die Achse heil hält", anlass: "Seit der Müller Brot ins Wehr wirft, hat die Achse gehalten.",
    test: "wirft ein Stück Brot ins Mühlwehr", practice: { intent: "wirft ein Stück Brot ins Mühlwehr" } },
  { id: "lederfluch", truth: false, tier: 3, requires: ["gerben"], where: ["forest"],
    text: "Leder, das während eines Gewitters gegerbt wird, bleibt verflucht und reißt.", short: "Gewitterleder reißt",
    clause: "während eines Gewitters gegerbtes Leder reißt", anlass: "Der Gürtel aus der Gewitterwoche ist schon gerissen.",
    test: "gerbt eine Haut während eines Gewitters" },
  { id: "blauglas", truth: false, tier: 4, requires: ["pottasche"], where: ["home"],
    text: "Blaues Glas im Fenster hält die Seuche draußen.", short: "Blaues Glas gegen Seuchen",
    clause: "blaues Glas im Fenster die Seuche fernhält", anlass: "Das Haus mit der blauen Scheibe blieb bei der letzten Seuche verschont.",
    test: "setzt eine blaue Scheibe ins Fenster", practice: { intent: "putzt die blaue Scheibe im Fenster", coins: 1 } },
  { id: "namenspapier", truth: false, tier: 5, requires: ["papier"], where: ["home"],
    text: "Wer seinen Namen auf Papier schreibt, gibt dem Bösen eine Handhabe.", short: "Namen auf Papier locken das Böse",
    clause: "wer seinen Namen auf Papier schreibt, dem Bösen eine Handhabe gibt", anlass: "Kaum hatte der Knecht seinen Namen geschrieben, brach er sich das Bein.",
    test: "schreibt seinen Namen und wartet ab" },
  { id: "kerzentod", truth: false, tier: 4, requires: ["talglicht"], where: ["home"],
    text: "Erlischt ein Talglicht von selbst, stirbt bald jemand im Haus.", short: "Erlöschendes Licht kündet Tod",
    clause: "ein von selbst erlöschendes Licht einen Todesfall ankündigt", anlass: "In der Nacht, bevor die Großmutter starb, ging die Kerze von selbst aus.",
    test: "achtet auf die Kerzen im Haus", practice: { intent: "wacht bei der Kerze" } },
  { id: "wacholderrauch", truth: false, tier: 3, requires: ["raeuchern"], where: ["home", "forest"],
    text: "Wacholderrauch im Haus vertreibt jede Seuche.", short: "Wacholderrauch gegen Seuchen",
    clause: "Wacholderrauch im Haus Seuchen vertreibt", anlass: "Die Familie, die Wacholder verbrannte, ist bei der Seuche gesund geblieben.",
    test: "räuchert das Haus mit Wacholder aus", practice: { intent: "räuchert das Haus mit Wacholder aus" } },
];

/** tier of the six old laws (and anything without a tier) */
export const TIER_OF = (h: { tier?: number }) => h.tier ?? 1;

// ---------------------------------------------------------------- Zeitalter
export interface Era { n: number; name: string; laws: number; key?: string[]; desc: string }
/** an era is reached once the village has discovered `laws` true laws AND all `key` laws (Stadt: also town rights) */
export const ERAS: Era[] = [
  { n: 1, name: "Zeit der Hütten", laws: 0, desc: "Hütten, Trampelpfade, Wissen von Mund zu Mund." },
  { n: 2, name: "Zeit des Pfluges", laws: 11, key: ["fruchtfolge"], desc: "Fruchtfolge, Gerberei, gefasste Quellen." },
  { n: 3, name: "Zeit der Mühlen", laws: 17, key: ["wasserrad", "kalkmoertel"], desc: "Wasserräder, Kalkmörtel, gepflasterte Wege." },
  { n: 4, name: "Zeit der Steinbauten", laws: 25, key: ["gewoelbe"], desc: "Gewölbe, Wasserleitungen, Laternen in der Nacht." },
  { n: 5, name: "Zeit der Schrift", laws: 32, key: ["papier"], desc: "Papier, Bücher und Gelehrte im Dorf." },
  { n: 6, name: "Zeit der Städte", laws: 36, key: ["papier"], desc: "Stadtrecht, Mauer, Markt und Rathaus." },
];

// ---------------------------------------------------------------- Großprojekte des Dorfrats
export interface ProjectDef {
  id: string; name: string; the: string; what: string;
  /** Taler from the Gemeinschaftskasse + materials from the store */
  taler: number; mat: Record<string, number>;
  /** worker-minutes */
  work: number;
  needs?: string[]; pop?: number; era?: number; stadt?: boolean; after?: string[];
  /** building placed for it (kind, size, near what) */
  bld?: { kind: string; w: number; h: number; near: "plaza" | "river" | "school" | "mill" | "edge" | "hills" };
  mods?: Partial<Record<Lever, number>>;
  benefit: string;
  /** repeatable (new fields) */
  repeat?: number;
}

export const PROJECTS: ProjectDef[] = [
  { id: "felder", name: "neues Ackerland", the: "Das neue Ackerland", what: "Wiesen am Dorfrand umbrechen und neue Äcker anlegen", taler: 220, mat: { werkzeug: 2 }, work: 9000, repeat: 4,
    benefit: "mehr Felder – mehr Korn und Platz für Familien" },
  { id: "schulhaus", name: "größeres Schulhaus", the: "Das neue Schulhaus", what: "ein größeres Schulhaus mit Schreibstube bauen", taler: 400, mat: { bretter: 60, stein: 40, naegel: 80 }, work: 14000, pop: 90,
    bld: { kind: "schulhaus", w: 2, h: 2, near: "school" }, mods: { lehre: 1.6 }, benefit: "die Kinder lernen schneller, Wissen wird besser weitergegeben" },
  { id: "kornhaus", name: "Großer Kornspeicher", the: "Der Große Kornspeicher", what: "einen großen Kornspeicher auf Steinsockeln bauen", taler: 450, mat: { bretter: 80, stein: 60, naegel: 60 }, work: 16000, needs: ["trockenspeicher"],
    bld: { kind: "kornhaus", w: 2, h: 2, near: "mill" }, mods: { verderb: 0.7 }, benefit: "Korn und Mehl verderben viel weniger" },
  { id: "gerberei", name: "Gerberei", the: "Die Gerberei", what: "eine Gerberei mit Lohgruben am Bach bauen", taler: 260, mat: { bretter: 40, stein: 20 }, work: 9000, needs: ["gerben"],
    bld: { kind: "gerberei", w: 2, h: 2, near: "river" }, benefit: "Leder für Riemen, Schuhe und den Handel; ein neuer Beruf: Gerber" },
  { id: "wassermuehle", name: "Wassermühle", the: "Die Wassermühle", what: "am Bach eine Wassermühle mit Schaufelrad bauen", taler: 700, mat: { bretter: 100, stein: 80, eisen: 6, naegel: 120 }, work: 22000, needs: ["wasserrad"],
    bld: { kind: "wassermuehle", w: 2, h: 2, near: "river" }, mods: { muehle: 1.8, saege: 1.25 }, benefit: "das Wasser mahlt fast doppelt so schnell" },
  { id: "steinwege", name: "Steinwege", the: "Die gepflasterten Wege", what: "die Wege im Dorf mit Steinen pflastern", taler: 500, mat: { stein: 160, kalk: 20 }, work: 18000, needs: ["kalkmoertel"],
    mods: { weg: 1.2, laune: 0.01 }, benefit: "trockene Füße, schnellere Wege" },
  { id: "badehaus", name: "Badehaus", the: "Das Badehaus", what: "ein Badehaus mit Kessel und Zubern bauen", taler: 380, mat: { bretter: 50, stein: 40, ziegel: 30 }, work: 12000, needs: ["seife"],
    bld: { kind: "badehaus", w: 2, h: 2, near: "river" }, mods: { gesund: 0.9, laune: 0.015 }, benefit: "Sauberkeit hält Krankheiten fern" },
  { id: "laternen", name: "Laternen an den Wegen", the: "Die Laternen", what: "an den Wegen Laternen mit Talglichtern aufstellen", taler: 300, mat: { eisen: 4, glas: 12, bretter: 20 }, work: 8000, needs: ["talglicht"],
    mods: { nacht: 0.6, laune: 0.01 }, benefit: "Licht in der Nacht – weniger Diebe, längere Abende" },
  { id: "wasserleitung", name: "Wasserleitung", the: "Die Wasserleitung", what: "Quellwasser in Tonröhren bis zum Dorfplatz leiten", taler: 600, mat: { ziegel: 120, kalk: 40, stein: 40 }, work: 20000, needs: ["tonroehren"],
    mods: { gesund: 0.88, kinder: 0.9 }, benefit: "reines Wasser für alle – weniger Seuchen" },
  { id: "steinbruecke", name: "Steinbrücke", the: "Die Steinbrücke", what: "eine gewölbte Steinbrücke über den Fluss schlagen", taler: 800, mat: { stein: 200, kalk: 50 }, work: 26000, needs: ["gewoelbe"], after: ["steinwege"],
    mods: { karawane: 1.5, handel: 1.1 }, benefit: "Händler kommen öfter, auch bei Hochwasser" },
  { id: "buecherei", name: "Bücherei", the: "Die Bücherei", what: "eine Bücherei mit Schreibstube einrichten", taler: 500, mat: { bretter: 60, stein: 40, glas: 10 }, work: 14000, needs: ["papier"],
    bld: { kind: "buecherei", w: 2, h: 2, near: "school" }, mods: { lehre: 1.25, forschung: 1.4 }, benefit: "Wissen geht nicht mehr verloren, Gelehrte forschen schneller" },
  { id: "spital", name: "Spital", the: "Das Spital", what: "ein Spital für Kranke und Alte bauen", taler: 600, mat: { ziegel: 80, kalk: 30, bretter: 50 }, work: 18000, needs: ["wundpflege"],
    bld: { kind: "spital", w: 2, h: 2, near: "plaza" }, mods: { gesund: 0.85 }, benefit: "Kranke werden gepflegt, weniger sterben" },
  // ---- Stadtrecht
  { id: "rathaus", name: "Rathaus", the: "Das Rathaus", what: "ein Rathaus mit Ratssaal und Glockentürmchen bauen", taler: 900, mat: { ziegel: 120, kalk: 40, bretter: 80, glas: 12 }, work: 24000, stadt: true,
    bld: { kind: "rathaus", w: 3, h: 2, near: "plaza" }, mods: { zuzug: 1.3 }, benefit: "Sitz des Bürgermeisters und des Stadtrats" },
  { id: "marktplatz", name: "Marktplatz", the: "Der Marktplatz", what: "den Dorfplatz zum Marktplatz mit festen Ständen ausbauen", taler: 500, mat: { bretter: 80, stein: 80, tuch: 10 }, work: 14000, stadt: true,
    mods: { karawane: 1.6, handel: 1.15 }, benefit: "Wochenmarkt: Händler kommen öfter und zahlen besser" },
  { id: "stadtmauer", name: "Stadtmauer", the: "Die Stadtmauer", what: "eine Mauer mit Toren um die Stadt ziehen", taler: 1500, mat: { stein: 400, kalk: 80 }, work: 40000, stadt: true, after: ["rathaus"],
    mods: { nacht: 0.7, zuzug: 1.2, laune: 0.01 }, benefit: "Schutz vor Wölfen, Räubern und Fehden" },
];
export const PROJECT = new Map(PROJECTS.map((p) => [p.id, p]));

// ---------------------------------------------------------------- tuning (see docs/entwicklung.md)
export const TUNING = {
  /** observation: chance factor that a villager notices a ripe law of tier t (tier 1 = 1) */
  notice: [1, 1, 0.5, 0.45, 0.4, 0.35, 0.3] as number[],
  /** "Reife": a true law of tier t whose prerequisites are known becomes noticeable after on average reifTage[t]
   *  village days (daily chance 1/reifTage × Forschung-Hebel; hints from travellers ×3). Main pace knob. */
  reifTage: [0, 0, 330, 750, 1150, 1600, 2000] as number[],
  /** apprenticeships start at this age (old rule: 14) */
  lehrAb: 12,
  /** young apprentices (< 15) work at this share; 15–16 at lehrMid */
  lehrJung: 0.5, lehrMid: 0.8,
  /** caravans: days between visits (min, max), visit length in days */
  karawaneTage: [28, 55] as [number, number], besuchTage: [3, 6] as [number, number],
  /** share of a sale that goes to the Gemeinschaftskasse (Marktzoll); council may change it in steps */
  zollStufen: [0.03, 0.05, 0.08, 0.12, 0.15],
  zollStart: 0.08,
  /** Stadtrecht: population threshold, era needed, fee to the Landesherr */
  stadtPop: 190, stadtEra: 3, stadtGebuehr: 1200,
  /** chance per visit that a visitor asks to stay */
  bleiben: 0.3,
  /** Großprojekte: at most projMax at once (if the treasury is full), a new proposal every projGap days,
   *  chance per work-decision that a builder joins the paid Gemeinwerk */
  projMax: 3, projGap: 6, bauChance: 0.2,
  /** food the village keeps back (days of rations) before residents may sell food to traders */
  vorratTage: 100,
  /** cap of the caravan lever (bridge, market, town, Nordstein multiply up) */
  karawaneMax: 2.2,
};
