// German UI labels.
import type { Activity, AgentState, ChronicleEntry, Emotion, GodEvent, Job, Season } from "../shared/protocol.ts";

export const SEASON: Record<Season, string> = { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" };

export const EMOTION: Record<Emotion, string> = {
  calm: "Ruhe", joy: "Freude", sadness: "Traurigkeit", anger: "Wut", fear: "Angst",
  curious: "Neugier", love: "Zuneigung", grief: "Trauer", shame: "Scham",
};

export const ACTIVITY: Record<Activity, string> = {
  sleeping: "schläft", walking: "unterwegs", working: "arbeitet", eating: "isst", praying: "betet",
  drinking: "trinkt", talking: "redet", trading: "handelt", exploring: "erkundet", learning: "lernt",
  idle: "ruht", mourning: "trauert",
};

const JOB_M: Record<Job, string> = {
  farmer: "Bauer", woodcutter: "Holzfäller", miller: "Müller", baker: "Bäcker", smith: "Schmied",
  priest: "Pfarrer", innkeeper: "Wirt", merchant: "Händler", teacher: "Lehrer", scholar: "Gelehrter",
  child: "Kind", elder: "Alter",
  healer: "Heiler", hunter: "Jäger", weaver: "Weber", watchman: "Nachtwächter", // [Leben]
  juggler: "Gaukler", philosopher: "Philosoph", mathematician: "Rechenmeister", mystic: "Sterndeuter", // [Figuren]
  charcoaler: "Köhler", miner: "Bergmann", // [Schmiede]
  pilgrim: "Pilger", peddler: "Wanderhändler", // [Engel/Dämon]
  carpenter: "Zimmermann", brickmaker: "Ziegler", limeburner: "Kalkbrenner", glassmaker: "Glasmacher", // [Wirtschaft]
  tanner: "Gerber", // [Entwicklung]
};
const JOB_F: Record<Job, string> = {
  farmer: "Bäuerin", woodcutter: "Holzfällerin", miller: "Müllerin", baker: "Bäckerin", smith: "Schmiedin",
  priest: "Pfarrerin", innkeeper: "Wirtin", merchant: "Händlerin", teacher: "Lehrerin", scholar: "Gelehrte",
  child: "Kind", elder: "Alte",
  healer: "Heilerin", hunter: "Jägerin", weaver: "Weberin", watchman: "Nachtwächterin", // [Leben]
  juggler: "Gauklerin", philosopher: "Philosophin", mathematician: "Rechenmeisterin", mystic: "Sterndeuterin", // [Figuren]
  charcoaler: "Köhlerin", miner: "Bergfrau", // [Schmiede]
  pilgrim: "Pilgerin", peddler: "Wanderhändlerin", // [Engel/Dämon]
  carpenter: "Zimmerin", brickmaker: "Zieglerin", limeburner: "Kalkbrennerin", glassmaker: "Glasmacherin", // [Wirtschaft]
  tanner: "Gerberin", // [Entwicklung]
};
export const job = (j: Job, sex: "f" | "m") => (sex === "f" ? JOB_F : JOB_M)[j];

export const CARRY: Record<NonNullable<AgentState["carrying"]>, string> = {
  wheat: "Weizen", flour: "Mehl", bread: "Brot", wood: "Holz", tools: "Werkzeug", herbs: "Kräuter", coins: "Münzen", ore: "Erz", charcoal: "Holzkohle", // [Schmiede]
};

export const GOD: { ev: GodEvent; label: string; tip: string }[] = [
  { ev: "harvest_fail", label: "Missernte", tip: "Die Ernte fällt aus – teilen oder horten?" },
  { ev: "stranger", label: "Fremder", tip: "Ein Fremder kommt ins Dorf" },
  { ev: "storm", label: "Unwetter", tip: "Sturm und Regen" },
  { ev: "festival", label: "Fest", tip: "Ein Dorffest" },
  { ev: "plague", label: "Seuche", tip: "Eine Krankheit geht um" },
  { ev: "new_priest", label: "Neuer Pfarrer", tip: "Ein neuer Pfarrer übernimmt die Kirche" },
  { ev: "found_purse", label: "Geldbörse", tip: "Jemand findet eine Geldbörse" },
];

export const KIND_COLOR: Record<ChronicleEntry["kind"], string> = {
  birth: "#8fd08a", death: "#a0a0b8", event: "#e0c070", discovery: "#60d0e0", conflict: "#e06a5a",
  festival: "#f0a0d0", arrival: "#c0a0f0", misc: "#d0c0a0",
  wesen: "#f4e2a0", // [Wesen]
  love: "#f07aa8", // [Romance]
};
export const KIND_LABEL: Record<ChronicleEntry["kind"], string> = {
  birth: "Geburt", death: "Tod", event: "Ereignis", discovery: "Entdeckung", conflict: "Streit",
  festival: "Fest", arrival: "Ankunft", misc: "Notiz",
  wesen: "Das Wesen", // [Wesen]
  love: "Liebe", // [Romance]
};
