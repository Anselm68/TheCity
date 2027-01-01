// [Romance] talk seeds: what a romantic or body-related talk is about, with its German texts
// (angle = hint for the dialogue model, say = template lines, mem = what a participant remembers).
// Placeholders in say: {L} listener, {T} the third person (partner or a neighbour). In mem: {S} the speaker.
// Heat 0 = tender and discreet, 1 = frank and earthy, never graphic. There is no explicit level in this village.
// Heat ≥ 1 needs both to be ROMANCE_ADULT_AGE or older (naehe.heatFor); minors only get innocent heat-0 seeds.

export type Heat = 0 | 1;
export type Cat = "pregnancy" | "birth" | "ageing" | "looks" | "agegap" | "technique" | "customs" | "consent" | "health" | "matching" | "modesty";
/** a condition on the speaker (age, sex, life situation) */
export type Who = "any" | "fertileWoman" | "woman45" | "man50" | "newMother" | "widow" | "stranger";
/** how the two stand to each other: any, romantic (incl. a spark), bonded (married, sweetheart, lover), or one bond */
export type Bond = "any" | "romantic" | "bonded" | "spouse" | "lover";

export interface Seed {
  id: SeedId; cat: Cat; heat: Heat; who: Who; bond: Bond; w: number; /** the age gap of the pair has to be 15 years or more */ gap?: boolean;
  angle: string; say: string[]; mem: string[];
}

/** seed categories two minors may talk about (heat 0 only) */
export const MINOR_CATS: Cat[] = ["looks", "matching", "modesty", "customs"];

/** heat description for the dialogue prompt */
export const HEAT_TEXT: Record<Heat, string> = {
  0: "Zärtlich und zurückhaltend: keine Körperdetails; Sehnsucht, Necken, Schüchternheit, der Alltag.",
  1: "Offen und derb: Körper, Begehren und deftige Scherze in alltäglichen Worten; nie gemein, vulgär oder ausführlich – was im Bett geschieht, wird höchstens angedeutet.",
};
/** the extra lines for the dialogue prompt of a seed talk */
export const seedNote = (s: Seed) => `\nWorum es in diesem Gespräch geht: ${s.angle}\nHitze: ${HEAT_TEXT[s.heat]}`;
/** gossip about a child born soon after the wedding (f = mother, m = father) */
export const earlyBirthText = (f: string, m: string) => [`${m} und ${f} haben im Frühjahr geheiratet, und das Kind kam zur Sommersonnenwende. Zähl an den Fingern.`, `Die Taufe war hastig, und keiner wagt laut die Monate zu zählen. ${f} errötet am Brunnen.`];

export const SEEDS: Seed[] = [
  // pregnancy and heirs
  { id: "preg_suspect", cat: "pregnancy", heat: 0, who: "fertileWoman", bond: "romantic", w: 1,
    angle: "sie ist überfällig und fürchtet, schwanger zu sein; sie traut sich noch nicht, es dem Mann zu sagen", say: ["Ich bin zehn Tage überfällig, {L}, und mir wird schlecht vom Brotgeruch.", "Sag {T} noch nichts. Ich will sicher sein, bevor das ganze Dorf es weiß."], mem: ["{S} hat fallen lassen, dass sie überfällig ist. Ich glaube, sie ist guter Hoffnung, und sie hat Angst."] },
  { id: "preg_lover", cat: "pregnancy", heat: 1, who: "fertileWoman", bond: "lover", w: 1,
    angle: "sie könnte vom Liebsten schwanger sein, nicht vom Mann; sie gerät in Panik", say: ["Wenn meine Tage am Sonntag nicht kommen, {L}, bin ich verloren.", "Niemand darf wissen, wessen Kind es ist. Auch {T} nicht."], mem: ["{S} flüsterte, dass das Kind, das sie erwartet, nicht das ihres Mannes ist."] },
  { id: "heir_wish", cat: "pregnancy", heat: 1, who: "any", bond: "spouse", w: 1,
    angle: "ein Ehepaar wünscht sich einen Erben; Schwiegereltern und Pfarrer drängen; die Frau hat genug vom Druck", say: ["Die Schwiegermutter fragt jeden Sonntag, wann endlich ein Erbe kommt, {L}.", "Wir beten jeden Abend um einen Sohn, und {T} starrt trotzdem nur an die Decke."], mem: ["{S} klagt, dass das ganze Haus einen männlichen Erben will und niemand fragt, was sie selbst will."] },
  { id: "baby_too_many", cat: "pregnancy", heat: 0, who: "fertileWoman", bond: "spouse", w: 0.8,
    angle: "eine Mutter mehrerer kleiner Kinder fragt sich, wie sie noch einen Mund stopfen soll; sie liebt sie, ist aber erschöpft", say: ["Schon fünf am Tisch, {L}. Ein sechstes würde mich umbringen, und doch nähme ich es.", "Schau mich nicht so an. Ich liebe sie ja. Ich habe nur keine Kraft mehr."], mem: ["{S} gestand, dass die Kleinen sie erschöpfen und sie sich vor einem weiteren Kind fürchtet."] },
  // after the birth
  { id: "birth_body", cat: "birth", heat: 1, who: "newMother", bond: "spouse", w: 1,
    angle: "eine Mutter wenige Wochen nach der Geburt: der Körper hat sich verändert, der Bauch hängt, sie ist wund und schämt sich", say: ["Seit der Geburt hängt mir der Bauch wie ein nasser Sack, {L}. Ich verstecke mich vor {T}.", "Keiner sagt einem, dass der Körper so bleibt. Ich weine grundlos."], mem: ["{S} sagte, ihr Körper sei seit der Geburt nicht mehr der alte, und sie schäme sich."] },
  { id: "birth_husband_away", cat: "birth", heat: 1, who: "newMother", bond: "spouse", w: 1,
    angle: "nach der Geburt meidet der Mann das Ehebett; die Frau ist verletzt und versteht es nicht", say: ["Seit der Geburt schläft {T} im Stall, {L}. Bin ich ihm nicht mehr hübsch genug?", "Er sagt, man muss warten, so ist der Brauch. Ich glaube, es ekelt ihn vor mir."], mem: ["{S} sagte, ihr Mann habe sie seit der Geburt kein einziges Mal angerührt."] },
  // ageing, menopause, desire
  { id: "meno_hot", cat: "ageing", heat: 0, who: "woman45", bond: "any", w: 1,
    angle: "eine ältere Frau hat Hitzewallungen und schlaflose Nächte; sie scherzt und klagt", say: ["Schon wieder Backofenhitze, {L}. Mitten in der Nacht habe ich die Decke weggestrampelt.", "Seit dem letzten Winter bleiben meine Tage aus. Mir ist leicht und traurig zugleich."], mem: ["{S} sagte, ihre Tage seien ausgeblieben, und mal brenne sie, mal friere sie."] },
  { id: "meno_no_desire", cat: "ageing", heat: 1, who: "woman45", bond: "spouse", w: 1,
    angle: "eine ältere Ehefrau spürt seit den Wechseljahren kein Verlangen mehr; der Mann will noch; sie tut es leid und ist müde", say: ["{T} greift nachts immer noch nach mir, {L}. Ich will nur noch schlafen.", "Ich habe mich bemüht, lieb zu ihm zu sein. Es ist, als läge ein kalter Stein in meiner Brust."], mem: ["{S} sagte, sie spüre kein Verlangen mehr, und ihr Mann verstehe das nicht."] },
  { id: "old_potency", cat: "ageing", heat: 1, who: "man50", bond: "spouse", w: 1,
    angle: "ein älterer Mann fürchtet, seine Manneskraft lasse nach; die Frau tröstet oder neckt ihn; etwas Scham und Humor", say: ["Der alte Kerl kriegt es nicht mehr hoch, {L}. Die Burschen im Wirtshaus lachen schon.", "Lass ihn ruhen. Ein warmer Krug und eine Hand auf dem Rücken ist alles, was er jetzt braucht."], mem: ["{S} flüsterte, seine Kraft sei dahin, und er schäme sich vor seiner Frau."] },
  { id: "desire_mismatch", cat: "ageing", heat: 1, who: "any", bond: "spouse", w: 1.2,
    angle: "ein Partner will jede Nacht Liebe, der andere will Schlaf; sie reden es leicht und offen aus", say: ["{T} will mich jede Nacht, {L}, und ich will meinen Schlaf. Wie sage ich Nein, ohne ihn zu kränken?", "Sag ihm die Wahrheit: Manche Nächte will man nur gehalten werden. Er wird es verstehen."], mem: ["{S} sagte, ihr Mann verlange öfter nach ihr, als sie nach ihm, und es zehre an ihr."] },
  { id: "widow_again", cat: "ageing", heat: 0, who: "widow", bond: "any", w: 1,
    angle: "eine Witwe mit Kindern denkt daran, wieder zu heiraten; das Dorf tuschelt und die Familie streitet", say: ["Zwei Jahre allein, {L}. Ich bin noch nicht tot, und die Kinder brauchen einen Vater.", "Still, das Dorf redet. Aber ich möchte wieder jemanden neben mir im Bett haben."], mem: ["{S} denkt ans Wiederheiraten und an den alten Mann, den sie begraben hat."] },
  // looks, body image
  { id: "looks_admire", cat: "looks", heat: 0, who: "any", bond: "romantic", w: 1,
    angle: "zwei Menschen bewundern das Aussehen des anderen: Flirt, Komplimente über Augen, Haar und Hände", say: ["Du hast schöne Augen, {L}. Ich hoffe, du nimmst es mir nicht übel, dass ich es sage.", "Das Licht in deinem Haar am Brunnen ... ich habe vergessen, weshalb ich kam."], mem: ["{S}s Worte über meine Augen lassen mich nicht los."] },
  { id: "looks_compare", cat: "looks", heat: 1, who: "any", bond: "romantic", w: 0.8,
    angle: "Frauen vergleichen Körper und Aussehen, neidisch oder stolz; es geht um Brust, Taille, Beine und Hüften", say: ["Ihre Taille ist schmaler als meine, {L}, und die Brust ... du hast sie am Fluss gesehen.", "Die Männer schauen auf sie, nicht auf mich. Das stört mich nicht. Ich weiß, was ich habe."], mem: ["{S} hat sich mit einer anderen Frau verglichen und war den ganzen Tag still."] },
  { id: "looks_ash_vanity", cat: "looks", heat: 0, who: "any", bond: "any", w: 0.7,
    angle: "Eitelkeit: Lauge und Asche, um das Haar zu bleichen, Rosenwasser für die Haut, ein Hauch Rot für die Lippen", say: ["Ich habe mir Lauge ins Haar gerieben, {L}. Es hat gebrannt, aber jetzt glänzt es wie Stroh im Juni.", "Sag {T} nicht, dass das Rot auf meinen Lippen von einer Rübe kommt."], mem: ["{S} bleichte ihr Haar mit Lauge, es brannte auf der Kopfhaut, und sie ist nicht stolz darauf."] },
  { id: "looks_undress_gaze", cat: "looks", heat: 1, who: "any", bond: "romantic", w: 0.8,
    angle: "einer sieht dem anderen mit Verlangen beim Auskleiden zu; neckend und offen; Hitze 1", say: ["Ich habe dich am Waschtrog gesehen, {L}, mit aufgekrempelten Ärmeln ... die Wäsche habe ich glatt vergessen.", "Hör auf, mich so anzusehen, sonst werde ich nicht mehr schüchtern sein."], mem: ["{S} sah mich so an, dass mir die Wangen glühten. Ich denke ständig daran."] },
  // age difference
  { id: "gap_old_husband", cat: "agegap", heat: 0, who: "any", bond: "spouse", w: 1, gap: true,
    angle: "ein alter Ehemann und eine viel jüngere Frau: Gerede, Mitleid, Neid und ein wenig Bitterkeit", say: ["Zwanzig Jahre liegen zwischen den beiden, {L}. Sie lacht mehr mit ihm als mit dem ersten Mann.", "Er könnte ihr Vater sein. Trotzdem sitzt sie in der Kirche näher bei ihm."], mem: ["{S} sagte, im Dorf werde über den alten Mann und die junge Frau getuschelt."] },
  { id: "gap_widow_younger", cat: "agegap", heat: 1, who: "any", bond: "bonded", w: 0.8, gap: true,
    angle: "eine Witwe geht mit einem viel jüngeren Mann: das Dorf spottet, die beiden verteidigen sich; Hitze 1, offen", say: ["Er ist fünfzehn Jahre jünger als ich, {L}. Und ich mag immer noch, wie er mich ansieht.", "Sollen sie reden. Er trägt das Wasser und wärmt mir das Bett, und ich muss es nicht verstecken."], mem: ["{S} umwirbt einen viel jüngeren Mann, und das Dorf kann nicht aufhören zu reden."] },
  { id: "gap_gossip", cat: "agegap", heat: 0, who: "any", bond: "any", w: 0.8, gap: true,
    angle: "Gerede über ein Paar mit großem Altersunterschied; der Sprecher ist spöttisch oder belustigt", say: ["Hast du den Müller mit seinem Mädchen auf dem Markt gesehen, {L}? Ihr Vater könnte sein Großvater sein.", "Geld heiratet Geld, und Jugend kauft Jugend. Das sagt {T}."], mem: ["{S} machte einen Witz über ein Paar mit großem Altersunterschied, und der ganze Platz lachte."] },
  // technique (performance; told frankly, never graphically)
  { id: "tech_early_finish", cat: "technique", heat: 1, who: "any", bond: "spouse", w: 0.8,
    angle: "Hitze 1: der Mann ist zu schnell fertig, die Frau ist enttäuscht; sie reden offen darüber und über Tricks (langsam machen, warten, ein kühles Tuch)", say: ["{T} ist fertig, bevor ich richtig angefangen habe, {L}. Dann schläft er, und ich liege wach.", "Probier den alten Trick: langsam machen, atmen und an die Ernte denken. Bei uns hat es geholfen."], mem: ["{S} gestand, dass es im Bett zu schnell geht, und weiß nicht, wie sie es dem anderen sagen soll."] },
  // unusual customs
  { id: "cust_wedding_night", cat: "customs", heat: 0, who: "any", bond: "any", w: 1,
    angle: "der Brauch der Hochzeitsnacht: das Laken, das den Müttern gezeigt wird, die Nachbarn singen unter dem Fenster; diskret", say: ["Am Morgen haben sie das Laken auf die Leine gehängt, {L}. Alter Brauch, die ganze Gasse hat es gesehen.", "Die Nachbarn haben die ganze Nacht unter dem Fenster gesungen. {T} wurde rot, und die Braut kicherte."], mem: ["{S} beschrieb den Brauch mit dem Laken, und ich musste an meine eigene Hochzeit denken."] },
  { id: "cust_spring_rite", cat: "customs", heat: 1, who: "any", bond: "any", w: 0.8,
    angle: "ein Frühlingsbrauch auf den Feldern: Tanz, Scherze darüber, wer dieses Jahr ein Kind bekommt; Hitze 1, derb aber nicht gemein", say: ["Beim Frühlingstanz jagen die Burschen die Mädchen um den Maibaum, {L}, und jeder weiß, wozu.", "Die Mutter sagt, das Feld trägt dort, wo junge Paare in der Furche liegen. Lach nicht."], mem: ["{S} sagte, der Frühlingsbrauch diene dem Kinderkriegen, und das ganze Dorf tut so, als wisse es nichts."] },
  { id: "cust_handfast", cat: "customs", heat: 0, who: "any", bond: "any", w: 0.6,
    angle: "die Probezeit: ein Jahr und einen Tag zusammen, bevor die kirchliche Hochzeit stattfindet; das Dorf streitet darüber", say: ["Die beiden sind ein Jahr und einen Tag versprochen, {L}. Gibt es bis dahin ein Kind, heiraten sie.", "Zur Zeit meines Großvaters war das so üblich. Der Pfarrer runzelt heute die Stirn."], mem: ["{S} sprach vom Brauch der Probezeit, ein Jahr und ein Tag, und ob er noch richtig ist."] },
  { id: "cust_stranger_ways", cat: "customs", heat: 1, who: "stranger", bond: "any", w: 1,
    angle: "ein Fremder aus der Ferne hat andere Liebesbräuche: Küssen auf dem Markt, unverheiratete Paare teilen ein Haus; das Dorf ist neugierig und misstrauisch; Hitze 1", say: ["Im Süden, {L}, küssen sie sich auf dem Platz, und keiner denkt sich etwas dabei.", "Der Händler sagt, bei seinem Volk teilt man das Bett schon vor der Hochzeit. Schamlos, sagt der Pfarrer."], mem: ["{S} erzählte von den Liebesbräuchen der Fremden, und manche fanden die Idee besser, als sie zugeben wollten."] },
  // consent and power
  { id: "cons_steward", cat: "consent", heat: 0, who: "any", bond: "any", w: 0.8,
    angle: "ein Verwalter oder reicher Bauer fasst eine Magd oder arme Frau gegen ihren Willen an; es geht um Angst, was zu tun ist und wem man glaubt", say: ["Der Verwalter hat mich am Speicher an der Hüfte gefasst, {L}. Ich habe mich losgerissen, aber er hat nur gelacht.", "Sag es laut am Brunnen. Die Frauen stehen zu dir, und der Verwalter überlegt es sich zweimal."], mem: ["{S} sagte, der Verwalter habe sie am Speicher angefasst, und sie hat Angst, wieder dorthin zu gehen."] },
  { id: "cons_refuse", cat: "consent", heat: 1, who: "any", bond: "spouse", w: 1,
    angle: "eine Frau hat ihren Mann im Bett abgewiesen, und er schmollt tagelang; es geht um das Recht der Frau, Nein zu sagen; Hitze 1", say: ["Ich habe letzte Nacht Nein gesagt, {L}, und {T} hat drei Tage geschmollt wie ein Kind.", "Eine Frau darf Nein sagen, sagt der Pfarrer. Aber dann geht der Mann eben ins Wirtshaus."], mem: ["{S} sagte, sie habe ihrem Mann Nein gesagt und bereue es nicht."] },
  { id: "cons_drunk_fair", cat: "consent", heat: 0, who: "any", bond: "any", w: 0.7,
    angle: "auf dem Jahrmarkt packte ein Betrunkener ein Mädchen; die anderen Frauen sind wütend und streiten, wer hätte eingreifen müssen", say: ["Der Betrunkene auf dem Jahrmarkt hat der Anna an den Rock gefasst, {L}. Keiner hat einen Finger gerührt.", "Nächstes Mal schrei, dann kommen die Männer. Schande über die, die gelacht haben."], mem: ["{S} erzählte vom Betrunkenen auf dem Jahrmarkt und dass die Männer lachten, als ein Mädchen angefasst wurde."] },
  { id: "cons_master", cat: "consent", heat: 0, who: "any", bond: "any", w: 0.7,
    angle: "ein Lehrling fürchtet den Meister, der unerwünschte Annäherungen macht; Macht und Abhängigkeit, vorsichtig und traurig", say: ["Der Meister hält mich abends in der Werkstatt, {L}. Ich weiß nicht, wie ich Nein sagen soll, ohne meinen Platz zu verlieren.", "Geh zum Zunftmeister. Er ist nicht dein einziger Ausweg."], mem: ["{S} hat Angst vor dem Meister, der sie abends in der Werkstatt festhält und Dinge sagt, die ihr nicht gefallen."] },
  // health: STIs, remedies, itch, sores
  { id: "health_itch", cat: "health", heat: 1, who: "any", bond: "bonded", w: 0.7,
    angle: "ein heimliches Jucken und Wunden nach intimem Kontakt; Scham, Kräuter, die Heilerin; offen, aber nicht drastisch", say: ["Es juckt mich da unten, {L}, und beim Pinkeln brennt es. Sag {T} nichts.", "Wasch dich mit Lauge und halte die Hände sauber. Dann geh zu Raffael oder zur Heilerin, nicht zum Pfarrer."], mem: ["{S} gestand ein Jucken, für das sie sich schämt, und dass die Heilerin es nicht wissen soll."] },
  { id: "health_sti", cat: "health", heat: 1, who: "any", bond: "bonded", w: 0.8,
    angle: "nach einem Fremden oder einer heimlichen Affäre fürchtet man eine Wunde oder Fäule und fragt eine Freundin, wen man fragen soll; offen, vorsichtig", say: ["Nach dem Hausierer habe ich Schwären bekommen, {L}. Soll ich es {T} sagen oder nur beten?", "Warte nicht. Geh zum Bader und koch die Bettlaken aus, bis er kommt."], mem: ["{S} hat Angst vor einer Wunde, die sie von einem Fremden hat, und fragte, was zu tun ist."] },
  { id: "health_remedy", cat: "health", heat: 1, who: "fertileWoman", bond: "any", w: 0.7,
    angle: "eine Frau fragt eine kräuterkundige Freundin nach einem Kraut, damit kein weiteres Kind kommt oder die Tage zurückkehren; die Kirche missbilligt es", say: ["Stimmt es, dass Petersiliensamen ein Kind verhindert, {L}? Ich kann jetzt keins mehr bekommen.", "Sag das nicht laut. Der Pfarrer nennt es Sünde, und das Kraut ist nicht immer harmlos."], mem: ["{S} fragte nach einem Kraut gegen ein weiteres Kind, und ich habe mich gefragt, ob sie es nimmt."] },
  // courtship, matchmaking, compatibility
  { id: "match_suggest", cat: "matching", heat: 0, who: "any", bond: "any", w: 1,
    angle: "ein Nachbar schlägt eine Verbindung zwischen zwei Ledigen vor; hoffnungsvoll, neugierig und praktisch", say: ["Ich kenne einen guten Mann für {T}, {L}. Ruhige Hände, ein Dach über dem Kopf, keine Schulden.", "Soll ich mit dem Vater reden? Der fragt zuerst nach der Mitgift."], mem: ["{S} sucht eine gute Partie für eine Ledige, und die ganze Gasse hat eine Meinung dazu."] },
  { id: "match_compat", cat: "matching", heat: 0, who: "any", bond: "any", w: 0.8,
    angle: "zwei Dorfbewohner besprechen, ob ein Paar zusammenpasst: Temperament, Arbeit, Glaube, Kinder", say: ["Die beiden würden sich jeden Tag streiten, {L}. Er will das letzte Wort und sie das letzte Brot.", "Vielleicht. Eine zänkische Ehe kann trotzdem warm werden, wenn beide sich auf die Zunge beißen."], mem: ["{S} sagte, zwei Leute würden nie zusammenpassen, und ich frage mich, ob das stimmt."] },
  { id: "match_dowry", cat: "matching", heat: 0, who: "any", bond: "any", w: 1,
    angle: "Mitgift gegen Zuneigung bei der Wahl des Ehepartners: ein Vater, eine Tochter, eine Witwe und der Preis einer guten Partie", say: ["Vierzig Taler und eine Kuh, {L}. So viel kostet eine gute Heirat in diesem Dorf.", "Liebe füllt keinen Kornspeicher. Aber meine Tochter weint, wenn ich ohne sie wähle."], mem: ["{S} sprach von Mitgift und Töchtern und davon, was eine gute Partie kostet."] },
  { id: "match_flirt", cat: "matching", heat: 1, who: "any", bond: "romantic", w: 1,
    angle: "zwei, die sich mögen, flirten offen: Komplimente, Necken, eine kühne Frage; Hitze 1, freche Anspielungen erlaubt", say: ["Du siehst müde aus, {L}, aber am Brunnen sieht niemand so gut aus wie du.", "Begleitest du mich zur Mühle? Ich trage deinen Korb, und vielleicht stehle ich unterwegs einen Kuss."], mem: ["{S} flirtete mit mir am Brunnen, und ich muss seitdem lächeln, wenn ich daran denke."] },
  // modesty, norms, reputation
  { id: "mod_bathing", cat: "modesty", heat: 0, who: "any", bond: "any", w: 0.8,
    angle: "jemand wurde am Abend im Fluss beim Baden gesehen; das Dorf redet über Anstand und darüber, wer es gesehen hat", say: ["Jemand hat {T} am Abend im Fluss baden sehen, {L}. Die halbe Gasse tut, als hätte sie nicht hingesehen.", "Die Jungen sollten da nicht allein hin. Es schickt sich nicht, und der Pfarrer wird es hören."], mem: ["{S} hat am Abend jemanden im Fluss baden sehen und will nicht sagen, wer es war."] },
  { id: "mod_linen", cat: "modesty", heat: 1, who: "any", bond: "any", w: 0.6,
    angle: "Wäsche auf der Leine; die Nachbarn tuscheln über das, was sie auf den Hemden und Laken eines Hauses sehen; Hitze 1", say: ["Ihre Wäsche hängt jeden Montag mit einem Männerhemd in der Mitte, {L}.", "Still, die Wäscherinnen hören zu. Das war nur der Mantel vom Müller."], mem: ["{S} hat ein Männerhemd auf einer Frauenleine bemerkt, und die Wäscherinnen reden seitdem."] },
  { id: "mod_church_shame", cat: "modesty", heat: 0, who: "any", bond: "any", w: 0.8,
    angle: "der Pfarrer beschämt ein Paar in der Kirche wegen einer Fleischessünde; das Dorf schaut zu; Mitleid und Urteil", say: ["Der Pfarrer hat sie von der Kanzel genannt, {L}. Alle drehten sich nach {T} um.", "Gott vergibt, aber der Platz vergibt nicht. Die Arme zeigt sich einen Monat nicht am Brunnen."], mem: ["{S} wurde in der Kirche beschämt und ist seitdem nicht mehr am Brunnen gewesen."] },
  { id: "mod_reputation", cat: "modesty", heat: 0, who: "any", bond: "romantic", w: 1,
    angle: "was die Leute sagen werden: Ruf, guter Name, die Angst, am Brunnen zerredet zu werden; zwischen zwei, die sich nahestehen", say: ["Was werden sie am Brunnen sagen, {L}, wenn ich allein mit dir gehe?", "Sollen sie reden. Ein guter Name ist mehr wert als eine volle Scheune, aber ein glückliches Bett mehr als beides."], mem: ["{S} macht sich Sorgen, was die Leute sagen, wenn die beiden zu oft zusammen gesehen werden."] },
];

export type SeedId =
  | "preg_suspect" | "preg_lover" | "heir_wish" | "baby_too_many"
  | "birth_body" | "birth_husband_away"
  | "meno_hot" | "meno_no_desire" | "old_potency" | "desire_mismatch" | "widow_again"
  | "looks_admire" | "looks_compare" | "looks_ash_vanity" | "looks_undress_gaze"
  | "gap_old_husband" | "gap_widow_younger" | "gap_gossip"
  | "tech_early_finish"
  | "cust_wedding_night" | "cust_spring_rite" | "cust_handfast" | "cust_stranger_ways"
  | "cons_steward" | "cons_refuse" | "cons_drunk_fair" | "cons_master"
  | "health_itch" | "health_sti" | "health_remedy"
  | "match_suggest" | "match_compat" | "match_dowry" | "match_flirt"
  | "mod_bathing" | "mod_linen" | "mod_church_shame" | "mod_reputation";

export const SEED_BY_ID = new Map<SeedId, Seed>(SEEDS.map((x) => [x.id, x]));
