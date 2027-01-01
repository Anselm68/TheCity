// [Blood] People data packing for render/people.blood: the two extra agent floats (job, age, wealth tier,
// carried goods, speaking, season / gesture, shown emotion, intensity). Building hearts: fx_transport.ts.
// Only data conversion — poses, looks and badges are computed in Blood.
import type { AgentInfo, AgentState, Building, Job, Season } from "../../shared/protocol.ts";

// order must match the J_* constants in render/people.blood (value = index + 1)
export const JOBS: Job[] = [
  "farmer", "woodcutter", "miller", "baker", "smith", "priest", "innkeeper", "merchant", "teacher", "scholar", "child", "elder",
  "healer", "hunter", "weaver", "watchman", "juggler", "philosopher", "mathematician", "mystic", "charcoaler", "miner", "pilgrim",
  "peddler", "carpenter", "brickmaker", "limeburner", "glassmaker", "tanner",
];
const CARRY = ["", "wheat", "flour", "bread", "wood", "tools", "herbs", "coins", "ore", "charcoal"];
const EMO = ["calm", "joy", "sadness", "anger", "fear", "curious", "love", "grief", "shame"];
const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

// gesture ids = G_* in render/people.blood
const G = {
  idle: 0, walk: 1, hoe: 2, chop: 3, pick: 4, dig: 5, sow: 6, reap: 7, saw: 8, hammer: 9, tinker: 10, knead: 11, spin: 12, preach: 13,
  sing: 14, read: 15, chalk: 16, gather: 17, milk: 18, count: 19, trade: 20, wipe: 21, bow: 22, lantern: 23, water: 24, lookout: 25,
  talk: 26, speak: 27, drink: 28, eat: 29, pray: 30, mourn: 31, sleep: 32, dance: 33, clap: 34, fiddle: 35, flute: 36, drum: 37,
  bowl: 38, setpins: 39, play: 40, skip: 41, marbles: 42, hide: 43, fish: 44, sit: 45, juggle: 46, stargaze: 47, stroll: 51, run: 52,
} as const;
type Gest = keyof typeof G;

// port of client/three/people.ts KEYS (intent text → gesture)
const KEYS: [RegExp, Gest][] = [
  [/kegel|kugel/, "bowl"], [/aufstell|kegel aufrichten/, "setpins"], [/tanzt|reigen|dreht sich/, "dance"], [/klatscht/, "clap"], [/fiedel|geige/, "fiddle"],
  [/flöte/, "flute"], [/trommel/, "drum"], [/springt seil|seilspring/, "skip"], [/murmel|schnippt/, "marbles"], [/versteckt/, "hide"], [/angel/, "fish"],
  [/jongl/, "juggle"], [/predigt/, "preach"], [/betet|gebet/, "pray"], [/trauert|weint|am grab/, "mourn"], [/singt|chor/, "sing"],
  [/jät|pflügt|eggt|hackt (auf|den|das) (feld|acker)|lockert/, "hoe"], [/sät /, "sow"], [/ernte|mäht|schneidet korn|sichel/, "reap"],
  [/hackt holz|spaltet|fällt|schlägt holz|axt/, "chop"], [/sägt|hobelt|zimmert/, "saw"], [/schmiede|hämmer|beschlag|amboss/, "hammer"],
  [/knetet|backt|teig/, "knead"], [/schaufel|gräbt|sticht|meiler|lehm|kalk/, "dig"], [/erz|stollen|keilhau/, "pick"], [/spinn|webt|wolle/, "spin"],
  [/liest|lernt|buch|unterricht|lehrt|schreibt/, "read"], [/rechnet|tafel/, "chalk"], [/kräuter|sammelt|pflückt|beeren|pilze/, "gather"],
  [/melkt/, "milk"], [/zählt münz|münzen|feilscht|preist/, "trade"], [/zapft|spült|wischt/, "wipe"], [/holt wasser/, "water"],
  [/werkelt|repariert|flickt|schnitzt|bastelt|übt sich im handwerk/, "tinker"], [/sterne|himmel/, "stargaze"],
  [/sitzt|vor dem haus und plaudert|ruht sich/, "sit"], [/schaut|aussicht|späht|hält ausschau/, "lookout"],
  [/fangen|tobt|spielt draußen|rennt|hüpft|spielt mit/, "play"],
];
const JOB_WORK: Partial<Record<Job, Gest>> = {
  farmer: "hoe", woodcutter: "chop", smith: "hammer", baker: "knead", miller: "dig", carpenter: "saw", miner: "pick", charcoaler: "dig",
  brickmaker: "dig", limeburner: "dig", glassmaker: "flute", weaver: "spin", healer: "gather", hunter: "bow", watchman: "lantern",
  priest: "preach", teacher: "read", scholar: "read", merchant: "count", innkeeper: "wipe", elder: "tinker", child: "play",
  juggler: "juggle", philosopher: "preach", mathematician: "chalk", mystic: "stargaze", pilgrim: "gather", peddler: "trade", tanner: "tinker",
};

export function gestureOf(st: AgentState, job: Job, kid: boolean): Gest {
  const it = st.intent ? st.intent.toLowerCase() : "";
  if (st.moving) return kid && /fangen|tobt|rennt/.test(it) ? "run" : /spaziert|schlendert|flaniert/.test(it) ? "stroll" : "walk";
  for (const [re, g] of KEYS) if (re.test(it)) {
    if (g === "play" && !kid && !/fangen|tobt/.test(it)) continue;
    if (g === "pray" && st.activity !== "praying" && st.activity !== "idle") continue;
    return g;
  }
  switch (st.activity) {
    case "working": return JOB_WORK[job] ?? "tinker";
    case "praying": return "pray";
    case "talking": return st.say ? "speak" : "talk";
    case "trading": return "trade";
    case "drinking": return "drink";
    case "eating": return "eat";
    case "learning": return job === "mathematician" ? "chalk" : "read";
    case "mourning": return "mourn";
    case "sleeping": return "sleep";
    case "exploring": return "lookout";
    default: return kid && /spiel/.test(it) ? "play" : "idle";
  }
}

/** Fill agent record floats 14/15 (after pack.ts packAgent). */
export function packPeople(out: Float32Array, o: number, info: AgentInfo, st: AgentState | undefined, year: number,
  season: Season | undefined, homes: Map<string, Building>) {
  const age = Math.max(0, Math.min(127, year - info.birthYear));
  const job = JOBS.indexOf(info.job) + 1;
  const tier = homes.get(info.homeId)?.look?.tier;
  const carry = st?.carrying ? Math.max(0, CARRY.indexOf(st.carrying)) : 0;
  const speaking = st?.say ? 1 : 0;
  const si = Math.max(0, SEASONS.indexOf(season ?? "spring"));
  out[o + 14] = (job & 63) | (age << 6) | ((tier === undefined ? 0 : tier + 1) << 13) | (carry << 16) | (speaking << 20) | (si << 21);
  if (!st) { out[o + 15] = 0; return; }
  const g = G[gestureOf(st, info.job, age < 13)];
  const emo = Math.max(0, EMO.indexOf(st.shown ?? st.emotion));
  const inten = Math.max(0, Math.min(7, Math.round((st.intensity ?? 0) * 7)));
  out[o + 15] = g | (emo << 6) | (inten << 10) | (1 << 13); // bit 13: record present (gesture 0 = idle is valid)
}
