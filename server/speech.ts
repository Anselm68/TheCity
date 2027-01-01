// German names and template-based speech (placeholder until real LLM dialogue).
import type { Emotion, Season } from "../shared/protocol.ts";
import type { Rng } from "./rng.ts";
import { SEED_BY_ID, type SeedId } from "./romance-seeds.ts"; // [Romance]

export const MALE = [
  "Johann", "Friedrich", "Karl", "Heinrich", "Wilhelm", "Georg", "Ludwig", "Anton", "Josef", "Franz",
  "Konrad", "Matthias", "Peter", "Paul", "Jakob", "Michael", "Martin", "Lorenz", "Kaspar", "Benedikt",
  "Valentin", "Sebastian", "Albert", "Emil", "Otto", "Hermann", "Alois", "Xaver", "Leonhard", "Simon",
];
export const FEMALE = [
  "Anna", "Maria", "Elisabeth", "Margarethe", "Katharina", "Barbara", "Magdalena", "Theresia", "Sophie", "Luise",
  "Agnes", "Rosa", "Franziska", "Helene", "Klara", "Johanna", "Gertrud", "Ottilie", "Walburga", "Christine",
  "Regina", "Veronika", "Hedwig", "Mathilde", "Emma", "Ida", "Paula", "Cäcilia", "Afra", "Lena",
];
export const STRANGER_SURNAMES = ["Lindner", "Vogt", "Haller", "Reiter", "Falk", "Kranz", "Seidl", "Wolf", "Ambros", "Thaler"];

export const SEASON_DE: Record<Season, string> = { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" };

export type Topic =
  | "greeting" | "weather" | "work" | "food" | "faith" | "gossip" | "discovery"
  | "grief" | "feelings" | "stranger" | "festival" | "purse" | "fear"
  | "courtship" | "love" | "jealousy" | "customs" | "romance"; // [Romance]

export interface SpeechCtx {
  listener: string;     // first name of the listener
  third?: string;       // a third person (gossip)
  news?: string;        // short news text
  season: Season;
  job?: string;         // speaker's work, German
  romance?: boolean;    // [Romance] talk about feelings for the partner
  seed?: SeedId;        // [Romance] the talk seed of a "romance" topic
}

type Tone = "pos" | "neg" | "angry" | "afraid";
export function toneOf(e: Emotion): Tone {
  switch (e) {
    case "joy": case "love": case "curious": case "calm": return "pos";
    case "sadness": case "grief": case "shame": return "neg";
    case "anger": return "angry";
    case "fear": return "afraid";
  }
}

const T: Record<Topic, Partial<Record<Tone, string[]>> & { any?: string[]; love?: string[] }> = {
  greeting: {
    pos: ["Grüß dich, {L}!", "Servus {L}, schön dich zu sehen.", "Na {L}, wie geht's?", "Guten Tag, {L}!"],
    neg: ["Ach, {L}… grüß dich.", "Hallo {L}. Kein guter Tag heute."],
    angry: ["Was willst du, {L}?", "{L}. Ich hab keine Zeit."],
    afraid: ["{L}! Hast du mich erschreckt.", "Ach du bist's, {L}."],
  },
  weather: {
    pos: ["Herrlicher {S} dieses Jahr!", "Bei dem Wetter wächst alles von allein.", "Riechst du das? Der {S} ist da."],
    neg: ["Dieser {S} drückt aufs Gemüt.", "Grau in grau, wie mein Herz."],
    angry: ["Das Wetter macht mich noch wahnsinnig!", "Schon wieder so ein {S}stag."],
    afraid: ["Der Himmel gefällt mir nicht.", "Ich glaub, da zieht was auf."],
  },
  work: {
    pos: ["Die Arbeit geht gut voran.", "Heute läuft's {L}, wirklich.", "Als {J} hat man nie Langeweile."],
    neg: ["Die Arbeit will heute nicht.", "Mir tut der Rücken weh vom Schuften."],
    angry: ["Ich schufte und schufte, und wofür?", "Wenn mir noch einer reinredet…"],
    afraid: ["Wenn das so weitergeht, reicht es nicht.", "Ich hab Angst, dass ich's nicht schaffe."],
  },
  food: {
    pos: ["Die Bäckerin hat heute frisches Brot.", "Die Vorräte sehen gut aus.", "Heut Abend gibt's Eintopf!"],
    neg: ["Ich hab seit gestern kaum was gegessen.", "Der Magen knurrt, {L}."],
    angry: ["Wer hortet denn da wieder das Korn?", "Die Preise beim Krug sind Wucher!"],
    afraid: ["Was, wenn der Winter zu lang wird?", "Reicht das Korn bis zur nächsten Ernte?"],
  },
  faith: {
    pos: ["Der Pfarrer hat schön gepredigt.", "Ich bete jeden Abend, das gibt mir Ruhe.", "Gott meint es gut mit uns."],
    neg: ["Ich weiß nicht mehr, was richtig ist.", "Ich sollte mal wieder zur Beichte."],
    angry: ["Der Pfarrer soll sich um seinen Kram kümmern!", "Beten füllt keinen Teller."],
    afraid: ["Ob das eine Strafe Gottes ist?", "Ich hab gesündigt, {L}…"],
  },
  gossip: {
    any: ["Hast du schon gehört? {N}", "Unter uns, {L}: {N}", "Man sagt, {N}", "Weißt du's schon? {N}"],
  },
  discovery: {
    any: ["Stell dir vor, {N}", "Ich hab's ausprobiert: {N}", "Das musst du wissen: {N}"],
  },
  grief: {
    any: ["Ich vermisse {T} so sehr.", "Seit {T} fort ist, ist alles leer.", "Möge {T} in Frieden ruhen."],
  },
  feelings: {
    pos: ["Ich bin heut einfach gut gelaunt!", "Das Leben ist schön, {L}.", "Ich bin so neugierig, was noch kommt."],
    neg: ["Mir ist schwer ums Herz.", "Ich weiß auch nicht, was mit mir los ist."],
    angry: ["Mir reicht's, {L}!", "Lass mich bloß in Ruhe."],
    afraid: ["Ich kann nachts nicht schlafen.", "Irgendwas stimmt nicht, ich spür's."],
    love: ["Ich kann an nichts anderes denken als an {T}.", "{T} geht mir den ganzen Tag nicht aus dem Kopf, {L}.", "Meinst du, {T} empfindet auch so für mich?", "Wenn {T} mich anlächelt, wird der ganze Tag hell."], // [Romance]
  },
  stranger: {
    pos: ["Der Neue scheint ganz nett zu sein.", "Ein neues Gesicht tut dem Dorf gut."],
    neg: ["Der Fremde schaut so traurig drein."],
    angry: ["Was will der Fremde hier?", "Dem Neuen trau ich nicht über den Weg."],
    afraid: ["Ich schließ jetzt nachts die Tür ab.", "Woher kommt der wohl?"],
  },
  festival: {
    any: ["Auf das Dorf! Prost!", "So ein Fest hatten wir lang nicht!", "Tanz mit mir, {L}!", "Noch ein Krug, Wirt!"],
  },
  purse: {
    any: ["Hast du was verloren, {L}?", "Ich hab da was gefunden…", "Was würdest du tun, wenn du Geld findest?"],
  },
  fear: {
    any: ["Hoffentlich trifft's uns nicht.", "Bleib gesund, {L}.", "Ich hab Angst um die Kinder."],
  },
  // [Romance]
  romance: {}, // lines come from the talk seed (romance-seeds.ts)
  courtship: {
    any: ["Du hast schöne Augen, {L}. Hoffentlich verzeihst du, dass ich's sage.", "Ich halte am Brunnen immer nach dir Ausschau, {L}.", "Gehst du ein Stück mit mir, {L}?", "Neben dir vergesse ich, was ich eigentlich wollte."],
  },
  love: {
    any: ["Komm her, {L}. Lass dich einen Augenblick halten.", "Ich habe die Stunden gezählt, bis ich dich sehe.", "Ohne dich ist das Haus kalt.", "Die Nacht verbringe ich lieber mit dir als sonstwo."],
  },
  jealousy: {
    any: ["Wo warst du gestern Abend, {L}?", "Ich hab gesehen, wie du geschaut hast. Tu nicht so.", "Bedeute ich dir nichts mehr?", "Das ganze Dorf redet, {L}. Hältst du mich für dumm?"],
  },
  customs: {
    any: ["Zu meiner Zeit ging ein Mädchen nicht allein mit einem Burschen aus.", "Herzen sollen eine Ehe schließen, nicht die Väter.", "Es schickt sich nicht, was hinter den Scheunen vorgeht.", "Eine Witwe soll ein volles Jahr trauern, keinen Tag weniger."],
  },
};

export function speak(rng: Rng, topic: Topic, emotion: Emotion, ctx: SpeechCtx): string {
  const sd = topic === "romance" && ctx.seed ? SEED_BY_ID.get(ctx.seed) : undefined; // [Romance] a talk seed brings its own lines
  if (sd) return rng.pick(sd.say).replaceAll("{L}", ctx.listener).replaceAll("{T}", ctx.third ?? "ihn");
  const set = T[topic];
  const list = (ctx.romance ? set.love : undefined) ?? set.any ?? set[toneOf(emotion)] ?? set.pos ?? ["…"];
  return rng.pick(list)
    .replaceAll("{L}", ctx.listener)
    .replaceAll("{T}", ctx.third ?? "ihn")
    .replaceAll("{N}", ctx.news ?? "nichts Neues.")
    .replaceAll("{S}", SEASON_DE[ctx.season])
    .replaceAll("{J}", ctx.job ?? "Bauer");
}

export const JOB_DE: Record<string, string> = {
  farmer: "Bauer", woodcutter: "Holzfäller", miller: "Müller", baker: "Bäcker", smith: "Schmied",
  priest: "Pfarrer", innkeeper: "Wirt", merchant: "Händler", teacher: "Lehrer", scholar: "Gelehrter",
  child: "Kind", elder: "Altenteiler",
  healer: "Heiler", hunter: "Jäger", weaver: "Weber", watchman: "Nachtwächter", // [Leben]
  juggler: "Gaukler", philosopher: "Philosoph", mathematician: "Rechenmeister", mystic: "Sterndeuterin", // [Figuren]
  charcoaler: "Köhler", miner: "Bergmann", // [Schmiede]
  pilgrim: "Pilger", peddler: "Wanderhändler", // [Engel/Dämon]
  carpenter: "Zimmermann", brickmaker: "Ziegler", limeburner: "Kalkbrenner", glassmaker: "Glasmacher", // [Wirtschaft]
  tanner: "Gerber", // [Entwicklung]
};

/** gendered job label: "Heilerin", "Bäuerin", … (JOB_DE is the masculine/neutral form) */
const JOB_DE_F: Record<string, string> = {
  farmer: "Bäuerin", woodcutter: "Holzfällerin", miller: "Müllerin", baker: "Bäckerin", smith: "Schmiedin",
  priest: "Pfarrerin", innkeeper: "Wirtin", merchant: "Händlerin", teacher: "Lehrerin", scholar: "Gelehrte",
  elder: "Altenteilerin", healer: "Heilerin", hunter: "Jägerin", weaver: "Weberin", watchman: "Nachtwächterin",
  juggler: "Gauklerin", philosopher: "Philosophin", mathematician: "Rechenmeisterin",
  charcoaler: "Köhlerin", miner: "Bergfrau", // [Schmiede]
  pilgrim: "Pilgerin", peddler: "Wanderhändlerin", // [Engel/Dämon]
  carpenter: "Zimmerin", brickmaker: "Zieglerin", limeburner: "Kalkbrennerin", glassmaker: "Glasmacherin", // [Wirtschaft]
  tanner: "Gerberin", // [Entwicklung]
};
const JOB_DE_M: Record<string, string> = { mystic: "Sterndeuter" };
export function jobDe(job: string, sex: string): string {
  return (sex === "f" ? JOB_DE_F[job] : JOB_DE_M[job]) ?? JOB_DE[job] ?? job;
}

export const EMO_DE: Record<Emotion, string> = {
  calm: "ruhig", joy: "fröhlich", sadness: "traurig", anger: "wütend", fear: "ängstlich",
  curious: "neugierig", love: "verliebt", grief: "trauernd", shame: "beschämt",
};
