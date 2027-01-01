// Drama: "Schicksal" (automatic event director), feuds & reputation ("Ruf"), theft & Dorfgericht,
// the Dorfrat (votes that change real village rules), the village treasury and the automatic new priest.
//
// Everything lives in this module; sim.ts only calls a few hooks (marked "drama:" there):
//   daily(), step(), god(ev), onDispute(a,b,w), onAmity(a,b), onArrival(s), onDeath(a),
//   priestVacancy(), view() (Stats.village), detail(a) (AgentDetail.ruf/feuds/standing), personaLine(a).
// Decisions: Jeff (via AIBrain.askNoul/askChoice, small own budget) with rule fallbacks; offline / without
// AI everything is decided synchronously by the rules.
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type ChronicleEntry, type Emotion, type GodEvent, type Season, type VillageView } from "../shared/protocol.ts";
import { clamp, r2, REAKTION } from "./rng.ts";
import type { Agent, Sim } from "./sim.ts";
import { conscienceCurve } from "./ai/brain.ts";
import { persona } from "./ai/persona.ts";
import { FEMALE, JOB_DE, MALE, STRANGER_SURNAMES } from "./speech.ts";
import { IMP } from "./memory.ts";

interface Pt { x: number; y: number }
type Belief = "Glaube" | "Teilen" | "Fremde" | "Neues" | "Obrigkeit";
const BELIEFS: Belief[] = ["Glaube", "Teilen", "Fremde", "Neues", "Obrigkeit"];

/** god-mode events handled by this module (new ones) */
export const DRAMA_GODS: GodEvent[] = ["comet", "fire", "wolves", "flood", "traders", "tax_collector", "preacher", "inheritance", "missing_child", "theft", "council"];

const STAGE_DE = ["", "Kränkung", "Fehde", "Handgreiflichkeit", "Dorfgericht"] as const;

interface Feud { g: number; st: number; day: number; fights: number; why?: string; court?: boolean; fightAt?: number; again?: boolean; /** [Folgen] times this pair stood before the Dorfgericht; oath of peace until village day */ courts?: number; oathUntil?: number }

type QKind = "tax" | "poor_relief" | "strangers" | "stranger_stay" | "banish" | "wolf_hunt" | "project" | "refuse_tax" | "depose_priest"
  | "ext"; // [Figuren] motion of another module (handler in Drama.extMotions, e.g. server/figures.ts)
export interface Question { kind: QKind; subject?: string; dir?: 1 | -1; project?: string; prio: number; /** [Figuren] */ ext?: string; arg?: string; by?: string; /** [Orphans] voting round and guardians already voted down */ round?: number; tried?: string[] }
/** [Figuren] handler for council motions filed by other modules (registered at runtime; questions persist as plain data) */
export interface ExtMotion {
  text(q: Question): { title: string; yes: string; no: string; lage: string };
  lean(a: Agent, q: Question): number;
  apply(q: Question, pass: boolean): string;
}

interface Timer { at: number; kind: string; a?: string; b?: string; n?: number; s?: string }

interface Project { id: string; progress: number }
const PROJECTS: Record<string, { name: string; the: string; what: string; cost: number; days: number; benefit: string }> = {
  brunnen: { name: "neuer Brunnen", the: "Der neue Brunnen", what: "einen zweiten Brunnen graben", cost: 250, days: 15, benefit: "sauberes Wasser – Seuchen klingen schneller ab" },
  kornspeicher: { name: "Kornspeicher", the: "Der Kornspeicher", what: "einen gemeinsamen Kornspeicher bauen", cost: 400, days: 25, benefit: "weniger Verderb, Reserve bei Missernten" },
  bruecke: { name: "neue Brücke", the: "Die neue Brücke", what: "die Brücke über den Fluss neu bauen", cost: 300, days: 20, benefit: "mehr Handel, weniger Schaden bei Hochwasser" },
  palisade: { name: "Palisade am Waldrand", the: "Die Palisade am Waldrand", what: "eine Palisade am Waldrand errichten", cost: 300, days: 20, benefit: "Schutz vor Wölfen" },
};
const TAX_STEPS = [0, 0.005, 0.01, 0.02, 0.03];

interface Burned { since: number; rebuildDay: number; family: string[]; host?: string }
interface Secret { thief: string; victim: string; amount: number; food: boolean; day: number }

export interface DramaSave {
  tension: number; nextEventDay: number; lastCrisisDay: number;
  history: { ev: string; day: number }[];
  feuds: Record<string, Feud>;
  rep: Record<string, number>;
  record: Record<string, number>;
  rules: { tax: number; strangers: boolean; poorRelief: boolean; refuseTax: boolean; projects: Project[]; built: string[] };
  agenda: Question[]; lastCouncilDay: number; councils: { day: number; kind: string }[];
  timers: Timer[];
  burned: Record<string, Burned>;
  wolvesUntil: number; lordAngry: boolean; millBrokenUntil: number;
  /** [Folgen] court convictions per person (decay slowly) */ conv?: Record<string, { n: number; day: number }>;
  /** [Komet] comet visible until T */ cometUntil?: number;
  preacher?: { id: string; until: number };
  missing?: { child: string; since: number; nights: number };
  injured: Record<string, number>;
  secrets: Secret[];
  fireVictims?: string[];
  priestSince: number; noPriestDays: number; priestComing: boolean; lastDoctrine?: string;
  stats: Record<string, number>;
}

const sig = (x: number) => 1 / (1 + Math.exp(-x));

const OUTSIDE_NEWS = [
  "im Süden sei ein neuer Herzog an der Macht, der hohe Zölle verlangt",
  "in der Stadt am Strom habe man eine Brücke ganz aus Stein gebaut",
  "jenseits der Berge sei ein Krieg ausgebrochen",
  "ein Schweifstern sei über dem Bistum gesehen worden – ein böses Omen",
  "in den Städten trage man jetzt Knöpfe statt Schnüre an den Kleidern",
  "im Nachbartal sei die Hälfte des Viehs an einer Seuche verendet",
  "der Bischof wolle alle Dorfpfarrer prüfen lassen",
  "in der Stadt lernten schon die Kinder der Handwerker das Lesen",
  "ein Müller im Westen mahle mit Windkraft statt mit Wasser",
  "auf den Märkten gebe es jetzt Pfeffer – teurer als Silber",
  "Räuber machten die Waldstraße nach Norden unsicher",
  "ein Wanderarzt heile das Fieber mit Weidenrinde",
];
const GOODS = ["ein Stück flandrisches Tuch", "einen Beutel Salz", "Pfeffer und Nelken", "ein Messer aus Stahl", "bunte Bänder", "einen Kupferkessel", "ein Gebetbuch", "Glasperlen", "einen neuen Pflug", "Wolle aus dem Süden"];

const DOCTRINES: { id: string; label: string; b: Partial<Record<Belief, number>> }[] = [
  { id: "streng", label: "predigt strenge Gottesfurcht, Gehorsam und Misstrauen gegen alles Neue", b: { Glaube: 0.95, Neues: -0.75, Fremde: -0.5, Obrigkeit: 0.7 } },
  { id: "milde", label: "predigt Nächstenliebe, Offenheit für Fremde und Teilen mit den Armen", b: { Glaube: 0.6, Teilen: 0.85, Fremde: 0.7, Neues: 0.3 } },
  { id: "aufgeklärt", label: "predigt, dass Gott auch durch Wissen und Neuerungen wirkt", b: { Glaube: 0.45, Neues: 0.8, Fremde: 0.3, Obrigkeit: -0.2 } },
  { id: "fleiß", label: "predigt Fleiß, Eigenverantwortung und Ordnung", b: { Glaube: 0.75, Teilen: -0.55, Obrigkeit: 0.6, Neues: -0.2 } },
  { id: "armut", label: "predigt Armut und Demut und wettert gegen die Reichen und die Herren", b: { Glaube: 0.85, Teilen: 0.9, Obrigkeit: -0.6, Fremde: 0.2 } },
];

/** Schicksal event catalogue: tier 1 light, 2 medium, 3 crisis; seasonal weights; minimum gap in days */
const EVENTS: { ev: GodEvent; tier: 1 | 2 | 3; gap: number; s: Record<Season, number> }[] = [
  { ev: "storm", tier: 1, gap: 14, s: { spring: 1, summer: 1.4, autumn: 1, winter: 0.3 } },
  { ev: "festival", tier: 1, gap: 25, s: { spring: 0.7, summer: 1.2, autumn: 1.4, winter: 0.5 } },
  { ev: "stranger", tier: 1, gap: 20, s: { spring: 1.2, summer: 1.2, autumn: 0.8, winter: 0.3 } },
  { ev: "found_purse", tier: 1, gap: 25, s: { spring: 1, summer: 1, autumn: 1, winter: 1 } },
  { ev: "traders", tier: 1, gap: 25, s: { spring: 1, summer: 1.3, autumn: 1.1, winter: 0 } },
  { ev: "preacher", tier: 1, gap: 50, s: { spring: 1, summer: 1, autumn: 0.8, winter: 0.2 } },
  { ev: "missing_child", tier: 2, gap: 50, s: { spring: 0.8, summer: 1.2, autumn: 1, winter: 0.3 } },
  { ev: "wolves", tier: 2, gap: 80, s: { spring: 0.4, summer: 0.1, autumn: 1, winter: 2 } },
  { ev: "fire", tier: 2, gap: 90, s: { spring: 0.6, summer: 0.8, autumn: 1, winter: 1.5 } },
  { ev: "tax_collector", tier: 2, gap: 150, s: { spring: 0.2, summer: 0.4, autumn: 2.5, winter: 0.5 } },
  { ev: "harvest_fail", tier: 3, gap: 150, s: { spring: 0, summer: 0.8, autumn: 2, winter: 0 } },
  { ev: "flood", tier: 3, gap: 120, s: { spring: 2.5, summer: 0.3, autumn: 0.8, winter: 0 } },
  { ev: "comet", tier: 2, gap: 300, s: { spring: 0.6, summer: 0.5, autumn: 0.8, winter: 1 } }, // [Komet]
  { ev: "plague", tier: 3, gap: 240, s: { spring: 0.4, summer: 0.5, autumn: 0.4, winter: 0.3 } },
];

export class Drama {
  tension = 0.35;
  nextEventDay = -1;
  lastCrisisDay = -1;
  history: { ev: string; day: number }[] = [];
  feuds: Record<string, Feud> = {};
  rep: Record<string, number> = {};
  record: Record<string, number> = {};
  /** [Folgen] court convictions for feuds */
  conv: Record<string, { n: number; day: number }> = {};
  /** [Komet] */
  cometUntil = 0;
  rules = { tax: 0.01, strangers: true, poorRelief: false, refuseTax: false, projects: [] as Project[], built: [] as string[] };
  agenda: Question[] = [];
  lastCouncilDay = -99;
  councils: { day: number; kind: string }[] = [];
  timers: Timer[] = [];
  burned: Record<string, Burned> = {};
  wolvesUntil = 0; lordAngry = false; millBrokenUntil = 0;
  preacher?: { id: string; until: number };
  missing?: { child: string; since: number; nights: number };
  injured: Record<string, number> = {};
  secrets: Secret[] = [];
  fireVictims: string[] = [];
  priestSince = 0; noPriestDays = 0; priestComing = false; lastDoctrine?: string;
  /** counters for tuning / tests */
  stats: Record<string, number> = {};
  private viewCache?: VillageView;
  /** [Figuren] handlers for "ext" motions (not persisted; registered by their modules) */
  extMotions: Record<string, ExtMotion> = {};
  /** [Figuren] put a question on the Dorfrat agenda (e.g. a motion by a special figure) */
  motion(q: Question) { this.ask(q); }
  /** [Figuren] is a question of this ext kind (and subject) already pending? */
  hasMotion(ext: string, key?: string) { const m = (q?: Question) => !!q && q.kind === "ext" && q.ext === ext && (key === undefined || q.subject === key || q.arg === key); return this.agenda.some(m) || m(this.pending); }
  private councilBusy = false;
  private autoFlag = false;
  private viewAt = -1;

  constructor(private s: Sim) {}

  // ================================================================== persistence
  save(): DramaSave {
    return {
      tension: this.tension, nextEventDay: this.nextEventDay, lastCrisisDay: this.lastCrisisDay, history: this.history,
      feuds: this.feuds, rep: this.rep, record: this.record, rules: this.rules, agenda: this.agenda,
      lastCouncilDay: this.lastCouncilDay, councils: this.councils, timers: this.timers, burned: this.burned,
      wolvesUntil: this.wolvesUntil, lordAngry: this.lordAngry, millBrokenUntil: this.millBrokenUntil,
      preacher: this.preacher, missing: this.missing, injured: this.injured, secrets: this.secrets, fireVictims: this.fireVictims,
      priestSince: this.priestSince, noPriestDays: this.noPriestDays, priestComing: this.priestComing, lastDoctrine: this.lastDoctrine,
      stats: this.stats, conv: this.conv, cometUntil: this.cometUntil,
    };
  }
  load(d?: Partial<DramaSave>) {
    const day = this.s.dayAbs();
    if (!d) { // old save: start calm-ish, first event in a few days, no crisis for a month
      this.nextEventDay = day + 3; this.lastCrisisDay = day - 30; this.priestSince = day - 2000;
      return;
    }
    Object.assign(this, {
      tension: d.tension ?? 0.35, nextEventDay: d.nextEventDay ?? day + 3, lastCrisisDay: d.lastCrisisDay ?? day - 30,
      history: d.history ?? [], feuds: d.feuds ?? {}, rep: d.rep ?? {}, record: d.record ?? {},
      agenda: d.agenda ?? [], lastCouncilDay: d.lastCouncilDay ?? -99, councils: d.councils ?? [], timers: d.timers ?? [],
      burned: d.burned ?? {}, wolvesUntil: d.wolvesUntil ?? 0, lordAngry: d.lordAngry ?? false, millBrokenUntil: d.millBrokenUntil ?? 0,
      preacher: d.preacher, missing: d.missing, injured: d.injured ?? {}, secrets: d.secrets ?? [], fireVictims: d.fireVictims ?? [],
      priestSince: d.priestSince ?? day - 2000, noPriestDays: d.noPriestDays ?? 0, priestComing: d.priestComing ?? false,
      lastDoctrine: d.lastDoctrine, stats: d.stats ?? {}, conv: d.conv ?? {}, cometUntil: d.cometUntil ?? 0,
    });
    this.rules = { tax: 0.01, strangers: true, poorRelief: false, refuseTax: false, projects: [], built: [], ...(d.rules ?? {}) };
    this.viewCache = undefined;
  }

  // ================================================================== small helpers
  private get r() { return this.s.rng; }
  private T() { return this.s.T; }
  private day() { return this.s.dayAbs(); }
  private count(k: string, n = 1) { this.stats[k] = (this.stats[k] ?? 0) + n; }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return this.s.first(a); }
  private er(a: Agent) { return a.info.sex === "f" ? "sie" : "er"; }
  private sein(a: Agent) { return a.info.sex === "f" ? "ihr" : "sein"; }
  private adults(min = 18) { return this.s.living().filter((a) => this.s.age(a) >= min && a.info.job !== "child"); }
  private addRel(a: Agent, b: Agent, d: number) { this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); }
  private emo(a: Agent, e: Emotion, i: number) { this.s.setEmotion(a, e, i); }
  private everyoneLearns() { const e = this.s.chronicle[this.s.chronicle.length - 1]; if (e) for (const a of this.s.living()) this.s.learn(a, e.id); }
  private chron(kind: ChronicleEntry["kind"], text: string, ids: string[], all = false, witness = 6) {
    this.s.addChron(kind, text, ids, witness);
    if (all) this.everyoneLearns();
    this.dirty();
  }
  /** recurring / smaller drama news: through sim.story() (rate limit + novelty filter); returns false if not told */
  private tell(key: string, coolDays: number, kind: ChronicleEntry["kind"], text: string, ids: string[], all = false, witness = 6): boolean {
    const ok = this.s.story(key, coolDays, kind, text, ids, witness);
    if (ok && all) this.everyoneLearns();
    if (ok) this.dirty();
    return ok;
  }
  /** Leben: night watch protection 0..0.7 (0 if the module is missing) */
  private watch(): number { try { return clamp(this.s.life?.nightWatch?.() ?? 0, 0, 0.7); } catch { return 0; } }
  private dirty() { this.viewCache = undefined; }
  private awake(a: Agent) { return a.task?.kind !== "sleep" && this.s.age(a) >= 3; }
  private byKind(k: Building["kind"]) { return this.s.buildings.find((b) => b.kind === k); }
  private atHour(h: number, dayOffset = 0) { return (this.day() + dayOffset) * MINUTES_PER_DAY + h * 60; }
  private nextHour(h: number) { const t = this.atHour(h); return t > this.T() ? t : t + MINUTES_PER_DAY; }
  private timer(t: Timer) {
    this.timers.push(t);
    this.timers.sort((x, y) => x.at - y.at);
  }
  private household(a: Agent) { return this.s.living().filter((x) => x.info.homeId === a.info.homeId); }
  private isFamily(a: Agent, b: Agent) {
    return a.spouse === b.info.id || a.info.parents.includes(b.info.id) || b.info.parents.includes(a.info.id) || a.info.parents.some((p) => b.info.parents.includes(p));
  }
  priest() { return this.s.living().find((p) => p.info.job === "priest"); }
  repOf(a: Agent) { return this.rep[a.info.id] ?? 0; }
  addRep(a: Agent, d: number) { this.rep[a.info.id] = clamp(this.repOf(a) + d, -1, 1); }

  /** send agents somewhere visible (outdoor tiles) for a while */
  private gather(list: Agent[], tiles: Pt[], activity: "working" | "talking" | "idle" | "praying" | "mourning" | "exploring" | "trading", minutes: number, intentWalk: string, intentDo: string | ((a: Agent) => string), kind = "drama") {
    for (const a of list) {
      if (!a.alive || this.s.age(a) < 3) continue;
      const { outside } = this.s.taskHelpers(a);
      this.s.assign(a, outside(tiles, activity, minutes * this.r.range(0.8, 1.2), intentWalk, typeof intentDo === "string" ? intentDo : intentDo(a), { kind, noTalk: kind === "pranger" || kind === "lost" }));
    }
  }

  /**
   * yes/no decision of agent `a`: Jeff (persona + situation) if available, otherwise the rule
   * probability. `need` given → Jeff's answer is shaped by the conscience curve (moral decisions).
   * Without AI the callback runs synchronously.
   */
  private yesNo(a: Agent, present: Agent[], lage: string, instr: string, yes: string, no: string, ruleP: number, cb: (yes: boolean, p: number) => void, need?: number) {
    const ai = this.s.ai;
    const pr = ai?.askNoul(persona(this.s, a, present) + "\nLage: " + lage, instr, yes, no);
    if (pr) {
      void pr.then((p) => {
        const q = p === null ? ruleP : need !== undefined ? conscienceCurve(p, a, need) : 0.7 * p + 0.3 * ruleP;
        if (p !== null) this.count("jeff");
        cb(this.r.chance(q), q);
      });
      return;
    }
    cb(this.r.chance(ruleP), ruleP);
  }

  // ================================================================== hooks from sim.ts
  /** heated dispute between a and b (w: 0.3 small … 1 real quarrel) */
  onDispute(a: Agent, b: Agent, w: number, why?: string) {
    if (!a.alive || !b.alive || a === b) return;
    if (this.s.age(a) < 12 || this.s.age(b) < 12) return;
    const k = this.s.pair(a, b);
    const f = this.feuds[k] ??= { g: 0, st: 0, day: this.day(), fights: 0 };
    const stub = (a.info.temperament.stubbornness + b.info.temperament.stubbornness) / 2;
    const angry = (a.emotion === "anger" ? 0.04 : 0) + (b.emotion === "anger" ? 0.04 : 0);
    const fam = this.isFamily(a, b) ? 0.6 : 1;
    f.g = clamp(f.g + w * REAKTION * (0.1 + 0.12 * stub + angry) * (f.st >= 1 ? 1.4 : 1) * (1 - 0.6 * Math.max(0, this.s.mutual(a, b))) * fam);
    // [Folgen] under an oath of peace sworn before the court, people hold back (fear of harsher punishment)
    if ((f.oathUntil ?? 0) > this.day()) { f.g = Math.max(0, f.g - w * REAKTION * 0.05); this.count("oath_held"); }
    f.day = this.day();
    if (why) f.why = why;
    this.count("disputes");
    this.escalate(a, b, f);
  }
  /** friendly conversation / consolation: grudges melt a little */
  onAmity(a: Agent, b: Agent) {
    const f = this.feuds[this.s.pair(a, b)];
    if (f) f.g = Math.max(0, f.g - 0.06);
  }
  /** a newcomer arrived (stranger event or migration): the Dorfrat may decide whether they may stay */
  onArrival(s: Agent) {
    if (!this.rules.strangers) {
      this.timer({ at: this.T() + this.r.range(1, 2) * MINUTES_PER_DAY, kind: "stranger_leave", a: s.info.id });
      return;
    }
    if (this.r.chance(0.5)) this.ask({ kind: "stranger_stay", subject: s.info.id, prio: 2 });
  }
  /** may newcomers settle at all? (rule decided by the Dorfrat; for migration code) */
  strangersAllowed() { return this.rules.strangers; }
  /** [Geld] a council work that is built and not decayed */
  private works(id: string) { return this.rules.built.includes(id) && (this.s.geld?.eff(id) ?? 1) > 0.5; }
  /** priest gone: drama sends a new priest instead of making a farmer the priest (returns true = handled) */
  priestVacancy(): boolean {
    if (!this.priestComing) {
      this.priestComing = true;
      this.timer({ at: this.T() + this.r.range(2, 5) * MINUTES_PER_DAY, kind: "priest_arrive", s: "vakant" });
    }
    return true;
  }
  onDeath(a: Agent) {
    for (const k of Object.keys(this.feuds)) if (k.split("+").includes(a.info.id)) delete this.feuds[k];
    delete this.injured[a.info.id];
    this.inheritance(a);
    if (this.missing?.child === a.info.id) this.missing = undefined;
    this.dirty();
  }

  // ================================================================== time
  step() {
    while (this.timers.length && this.timers[0]!.at <= this.T()) {
      const t = this.timers.shift()!;
      try { this.runTimer(t); } catch (e) { console.error("[drama] timer", t.kind, e); }
    }
  }

  daily() {
    const d = this.day();
    const living = this.s.living();
    // reputation drifts back to 0, rep effects on how others treat someone
    for (const [id, v] of Object.entries(this.rep)) {
      const a = this.ag(id);
      if (!a) { delete this.rep[id]; continue; }
      this.rep[id] = v * 0.996;
      if (v < -0.3) { // shunned
        for (const o of this.r.shuffle(living.filter((x) => x !== a && this.s.age(x) >= 14)).slice(0, 3)) this.addRel(o, a, -0.015 * -v);
        a.needs.social = clamp(a.needs.social + 0.05);
      } else if (v > 0.3) for (const o of this.r.shuffle(living.filter((x) => x !== a)).slice(0, 3)) this.addRel(o, a, 0.01 * v);
    }
    // injuries
    for (const [id, until] of Object.entries(this.injured)) {
      const a = this.ag(id);
      if (!a || until < this.T()) { delete this.injured[id]; continue; }
      a.needs.energy = Math.min(a.needs.energy, 0.35);
    }
    for (const [id, c] of Object.entries(this.conv)) { // [Folgen] convictions are forgiven slowly
      if (!this.ag(id)) { delete this.conv[id]; continue; }
      if (d - c.day > 90) { c.n--; c.day = d; if (c.n <= 0) delete this.conv[id]; }
    }
    this.dailyFeuds();
    this.dailyEconomy(d);
    this.dailyPriest(d);
    this.dailyWolves();
    this.dailyBurned(d);
    this.dailySecrets();
    this.dailyThieves();
    this.schicksal(d);
    this.dailyCouncil(d);
    this.dirty();
  }

  private runTimer(t: Timer) {
    const a = this.ag(t.a), b = this.ag(t.b);
    switch (t.kind) {
      case "event": this.fire(t.s as GodEvent, true); break;
      case "theft": if (a) this.theft(a, t.n === 1); break;
      case "fight": if (a && b) this.fight(a, b); break;
      case "court": if (a) this.court(a, b, t.s ?? "theft", t.n ?? 0); break;
      case "pranger": if (a) this.pranger(a); break;
      case "council": this.councilOpen(); break;
      case "council_tally": this.councilTally(); break;
      case "hunt": this.huntStart(); break;
      case "hunt_end": this.huntEnd(t.s ?? ""); break;
      case "search_end": this.searchEnd(); break;
      case "preach": this.preach(); break;
      case "preacher_leave": this.preacherLeave(); break;
      case "stranger_leave": if (a) this.depart(a, "weitergezogen", `${this.name(a)} darf nach dem Willen des Dorfrats nicht bleiben und zieht weiter.`, "arrival"); break;
      case "priest_arrive": this.newPriest(t.s ?? "vakant"); break;
      case "traders_day2": this.tradersDay2(); break;
      case "fire_out": this.fireOut(t.s ?? ""); break;
      case "comet": this.cometStep(t.s ?? "", t.n ?? 0); break;
      case "plague_over": {
        if (this.s.plagueUntil > this.T()) { this.timer({ at: this.s.plagueUntil + 600, kind: "plague_over" }); break; }
        const pr = this.priest();
        for (const a of this.s.living()) { this.emo(a, "joy", 0.6); a.needs.faith = clamp(a.needs.faith - 0.2); }
        this.chron("festival", `Die Seuche ist überstanden! ${pr ? `Pfarrer ${this.name(pr)} hält einen Dankgottesdienst, ` : ""}das ganze Dorf atmet auf.`, pr ? [pr.info.id] : [], true);
        break;
      }
    }
  }

  // ================================================================== Schicksal (event director)
  private schicksal(d: number) {
    const feudHeat = Object.values(this.feuds).filter((f) => f.st >= 2).length;
    this.tension = clamp(this.tension + 0.014 + 0.003 * feudHeat - (this.s.festivalUntil > this.T() ? 0.02 : 0));
    if (this.nextEventDay < 0) this.nextEventDay = d + 3;
    if (this.lastCrisisDay < -1) this.lastCrisisDay = d - 30;
    if (d < this.nextEventDay) return;
    const ev = this.pickEvent(d);
    if (!ev) { this.nextEventDay = d + 2; return; }
    // the event happens during the day
    const h = ev === "fire" ? this.r.range(17, 22) : ev === "missing_child" ? this.r.range(14, 16) : this.r.range(8, 15);
    this.timer({ at: this.atHour(h), kind: "event", s: ev });
    this.nextEventDay = d + 99; // set properly when it fires
  }

  private pickEvent(d: number): GodEvent | undefined {
    const season = this.s.season();
    const st = this.s.stats();
    const pop = st.population;
    const last = this.history.slice(-3).map((h) => h.ev);
    const lastDay = (ev: string) => { for (let i = this.history.length - 1; i >= 0; i--) if (this.history[i]!.ev === ev) return this.history[i]!.day; return -9999; };
    const kids = this.s.living().some((a) => a.info.job === "child" && this.s.age(a) >= 4 && this.s.age(a) <= 12);
    const sinceCrisis = d - this.lastCrisisDay;
    const cands = EVENTS.filter((e) => d - lastDay(e.ev) >= e.gap && e.s[season] > 0).filter((e) => {
      if (e.ev === "missing_child" && !kids) return false;
      if (e.ev === "plague" && (pop < 40 || this.s.plagueUntil > this.T() || sinceCrisis < 70)) return false;
      if (e.ev === "harvest_fail" && this.s.food < pop * 40) return false;
      if (e.ev === "preacher" && this.preacher) return false;
      if (e.ev === "wolves" && this.wolvesUntil > this.T()) return false;
      if (e.ev === "comet" && this.cometUntil > this.T()) return false;
      if (e.ev === "tax_collector" && this.s.geld?.enabled) return false; // [Geld] the liege lord demands his Zins on a fixed day (server/geld.ts)
      if (e.tier === 3 && (sinceCrisis < 45 || this.tension < 0.4 || st.avgMood < -0.25)) return false;
      return true;
    });
    if (!cands.length) return undefined;
    const w = (e: typeof EVENTS[number]) => {
      let x = e.s[season];
      if (e.tier === 1) x *= 1.2;
      if (e.tier === 2) x *= 0.4 + this.tension * 1.4;
      if (e.tier === 3) x *= 3 * (this.tension - 0.3) + Math.max(0, sinceCrisis - 55) * 0.05;
      if (last.includes(e.ev)) x *= 0.1;
      if (st.avgMood < 0.1 && (e.ev === "festival" || e.ev === "traders")) x *= 2.5;
      if (e.ev === "traders" && this.works("bruecke")) x *= 1.8;
      if (e.ev === "wolves" && this.works("palisade")) x *= 0.5;
      if (e.ev === "plague" && this.works("brunnen")) x *= 0.5;
      return x;
    };
    return this.r.weighted(cands, w).ev;
  }

  private note(ev: string, auto: boolean) {
    const d = this.day();
    this.history.push({ ev, day: d });
    if (this.history.length > 40) this.history.shift();
    const def = EVENTS.find((e) => e.ev === ev);
    const tier = def?.tier ?? 1;
    if (tier === 3) { this.tension = 0.05; this.lastCrisisDay = d; }
    else if (tier === 2) this.tension = Math.max(0, this.tension - 0.18);
    else this.tension = Math.max(0, this.tension - 0.05);
    // cool-down after crises, otherwise one notable event every ~1–2 weeks
    if (auto || d + 3 > this.nextEventDay) this.nextEventDay = d + (tier === 3 ? this.r.int(14, 20) : tier === 2 ? this.r.int(8, 13) : this.r.int(6, 11));
    this.count("ev:" + ev);
  }

  /** run an event now (auto = chosen by Schicksal) */
  private fire(ev: GodEvent, auto: boolean) {
    const s = this.s;
    if (auto && ["harvest_fail", "stranger", "storm", "festival", "plague", "found_purse"].includes(ev)) {
      // classic events live in sim.god(); it calls back into god() → note()
      const food0 = s.food;
      this.autoFlag = true;
      try { s.god(ev); } finally { this.autoFlag = false; }
      if (ev === "harvest_fail") {
        if (this.rules.built.includes("kornspeicher")) {
          s.food += food0 * 0.3;
          this.chron("event", "Der Kornspeicher rettet einen Teil der Vorräte – es hätte schlimmer kommen können.", [], true);
        }
        this.hardship();
      }
      if (ev === "plague") {
        s.plagueUntil = this.T() + this.r.int(8, 13) * MINUTES_PER_DAY;
        this.timer({ at: s.plagueUntil + 600, kind: "plague_over" });
        this.hardship();
      }
      return;
    }
    this.god(ev, auto);
  }

  /** god-mode / Schicksal entry point; returns true if handled here (otherwise sim.god continues) */
  god(ev: GodEvent, auto = false): boolean {
    if (ev !== "council" && ev !== "theft") this.note(ev, auto || this.autoFlag);
    switch (ev) {
      case "new_priest": this.newPriest("gott"); return true;
      case "comet": this.comet(); return true;
      case "fire": this.fireEvent(); return true;
      case "wolves": this.wolves(); return true;
      case "flood": this.flood(); return true;
      case "traders": this.traders(); return true;
      case "tax_collector": this.taxCollector(); return true;
      case "preacher": this.preacherArrives(); return true;
      case "inheritance": this.godInheritance(); return true;
      case "missing_child": this.missingChild(); return true;
      case "theft": {
        const cands = this.adults(12).filter((a) => a.info.job !== "priest").sort((a, b) => a.coins - b.coins);
        const t = cands[this.r.int(0, Math.min(3, cands.length - 1))];
        if (t) this.theft(t, true);
        return true;
      }
      case "council": {
        if (!this.agenda.length) { const q = this.seasonalQuestion(); if (q) this.agenda.push(q); }
        this.councilOpen(true);
        return true;
      }
      case "stranger": if (!this.rules.strangers) this.count("stranger_blocked"); return false;
      default: return false;
    }
  }

  // ================================================================== [Komet] a sign in the sky
  private comet() {
    if (this.cometUntil > this.T()) return;
    const nights = this.r.int(5, 8);
    this.cometUntil = this.atHour(6, nights);
    this.chron("event", "Am Abendhimmel steht ein Komet mit langem, fahl leuchtendem Schweif. Die Alten sagen, so etwas habe es seit Menschengedenken nicht gegeben. Was hat das zu bedeuten?", [], true);
    this.everyoneLearns();
    for (const a of this.s.living()) this.emo(a, a.info.temperament.anxiety > 0.55 ? "fear" : "curious", 0.5);
    for (let n = 0; n < nights; n++) this.timer({ at: this.atHour(21, n), kind: "comet", s: "night", n });
    this.timer({ at: this.atHour(10, 1), kind: "comet", s: "sermon" });
    this.timer({ at: this.atHour(15, 1), kind: "comet", s: "omen" });
    this.timer({ at: this.atHour(11, 2), kind: "comet", s: "study" });
    this.timer({ at: this.atHour(16, 3), kind: "comet", s: "amulet" });
    this.timer({ at: this.atHour(9, nights), kind: "comet", s: "end" });
    this.timers.sort((x, y) => x.at - y.at);
    this.count("comet");
  }
  private cometStep(what: string, n: number) {
    const s = this.s, living = s.living();
    const job = (j: string) => living.find((x) => x.info.job === j);
    const adults = this.adults(14);
    switch (what) {
      case "night": { // people gather on the plaza to watch
        const watchers = this.r.shuffle(adults.filter((a) => this.awake(a) && !this.injured[a.info.id] && (a.info.temperament.curiosity > 0.35 || this.r.chance(0.3)))).slice(0, this.r.int(12, 30));
        if (!watchers.length) return;
        this.gather(watchers, s.tiles.plaza, "idle", 75, "geht hinaus, den Kometen zu sehen", "schaut zum Kometen hinauf", "comet");
        // standing together under the sky: grudges soften a little, friendships grow
        for (let i = 0; i < watchers.length; i++) for (let j = i + 1; j < watchers.length; j++) {
          const x = watchers[i]!, y = watchers[j]!;
          const f = this.feuds[s.pair(x, y)];
          if (f) f.g = Math.max(0, f.g - 0.05);
          else if (this.r.chance(0.05)) { this.addRel(x, y, 0.03); this.addRel(y, x, 0.03); }
        }
        if (n === 0) this.chron("event", `${watchers.length} Menschen stehen am späten Abend auf dem Dorfplatz und starren schweigend zum Kometen hinauf. Niemand streitet in dieser Nacht.`, watchers.slice(0, 4).map((a) => a.info.id), false, 8);
        break;
      }
      case "sermon": { // the priest: a call to repentance → believers make peace
        const pr = this.priest();
        if (!pr) return;
        const church = this.byKind("church");
        const flock = adults.filter((a) => a !== pr && a.beliefs.Glaube! > 0.15);
        this.gather([pr, ...flock.slice(0, 40)], church ? s.neighbourTiles(church.door, 3) : s.tiles.plaza, "praying", 90, "eilt zur Kirche", "hört die Predigt über das Zeichen am Himmel", "sermon");
        this.chron("event", `Pfarrer ${this.name(pr)} predigt über den Kometen: „Der Herr zeigt uns ein Zeichen. Wer mit seinem Nächsten in Feindschaft lebt, der versöhne sich, solange noch Zeit ist!“ ${flock.length} Gläubige hören zu.`, [pr.info.id], true);
        this.everyoneLearns();
        let made = 0;
        for (const [k, f] of Object.entries(this.feuds)) {
          if (f.st < 1 || f.st >= 4) continue;
          const [x, y] = k.split("+").map((id) => this.ag(id));
          if (!x || !y || x.beliefs.Glaube! < 0.15 || y.beliefs.Glaube! < 0.15) continue;
          const p = 0.2 + 0.25 * (x.info.conscience + y.info.conscience) / 2 + 0.15 * ((x.beliefs.Glaube! + y.beliefs.Glaube!) / 2);
          if (this.r.chance(p)) { made++; if (f.st >= 2) this.reconcile(x, y, made === 1 ? "Im Angesicht des Kometen" : "Auch", pr); else delete this.feuds[k]; }
        }
        for (const a of flock) { a.needs.faith = clamp(a.needs.faith - 0.3); a.beliefs.Glaube = clamp(a.beliefs.Glaube! + 0.04 * REAKTION, -1, 1); }
        this.addRep(pr, made > 3 ? 0.1 : 0.02);
        this.count("comet_peace", made);
        if (made) this.chron("misc", `Nach der Predigt über den Kometen legen ${made} zerstrittene Paare ihren Streit bei.`, [pr.info.id], true);
        break;
      }
      case "omen": { // the demon / a fearful soul: doom and envy
        const bart = living.find((x) => x.info.job === "peddler" && x.info.name.startsWith("Bartimäus"));
        const voice = bart ?? adults.filter((a) => a.info.temperament.anxiety > 0.6).sort((x, y) => y.info.temperament.anxiety - x.info.temperament.anxiety)[0];
        if (!voice) return;
        const tav = this.byKind("tavern");
        this.chron("event", `${this.name(voice)} raunt im ${tav?.name ?? "Wirtshaus"}: „Ein Komet bringt Krieg, Pest oder Hunger. Wer klug ist, legt jetzt Vorräte an – und traut seinem Nachbarn nicht.“`, [voice.info.id], false);
        this.everyoneLearns();
        for (const a of adults) if (a !== voice && a.info.temperament.anxiety > 0.5 && a.beliefs.Glaube! < 0.4) {
          this.emo(a, "fear", 0.6);
          a.mood = Math.max(-1, a.mood - 0.1);
          this.addRel(a, voice, -0.02);
        }
        this.tension = clamp(this.tension + 0.05);
        break;
      }
      case "study": { // the curious: observe, measure, argue with the believers
        const scholar = job("mathematician") ?? job("scholar") ?? job("philosopher") ?? adults.sort((x, y) => y.info.temperament.curiosity - x.info.temperament.curiosity)[0];
        if (!scholar) return;
        this.chron("discovery", `${this.name(scholar)} beobachtet den Kometen Nacht für Nacht und zeichnet seine Bahn auf: „Er wandert wie die Planeten. Ein Stein am Himmel, kein Zeichen.“ Die Frommen sind empört, die Neugierigen fasziniert.`, [scholar.info.id], true);
        this.everyoneLearns();
        this.s.remember(scholar, "Ich habe die Bahn des Kometen vermessen. Er folgt Regeln, nicht dem Zorn Gottes.", IMP.important);
        for (const a of adults) {
          if (a === scholar) continue;
          if (a.info.temperament.curiosity > 0.6 && a.beliefs.Glaube! < 0.3) { a.beliefs.Neues = clamp(a.beliefs.Neues! + 0.05 * REAKTION, -1, 1); this.addRel(a, scholar, 0.03); }
          else if (a.beliefs.Glaube! > 0.5) this.addRel(a, scholar, -0.04);
        }
        this.addRep(scholar, 0.03);
        break;
      }
      case "amulet": { // someone makes money from the fear
        const seller = job("mystic") ?? living.find((x) => x.info.job === "peddler");
        if (!seller) return;
        let buyers = 0, coins = 0;
        for (const a of adults) if (a !== seller && a.coins >= 3 && (a.emotion === "fear" || a.info.temperament.anxiety > 0.65) && this.r.chance(0.4)) {
          const p = this.r.int(1, 3); a.coins -= p; seller.coins += p; buyers++; coins += p;
          this.emo(a, "calm", 0.3);
        }
        if (buyers) this.chron("event", `${this.name(seller)} verkauft Amulette gegen das Unheil des Kometen – ${buyers} Leute zahlen zusammen ${coins} Taler. Pfarrer und Gelehrte schütteln den Kopf.`, [seller.info.id], false);
        this.count("comet_amulets", buyers);
        break;
      }
      case "end": {
        this.cometUntil = 0;
        this.chron("event", "Der Komet ist verblasst. Das Dorf streitet noch lange darüber, was er bedeutet hat.", [], true);
        this.tension = Math.max(0, this.tension - 0.1);
        break;
      }
    }
  }

  // ================================================================== feuds
  private escalate(a: Agent, b: Agent, f: Feud) {
    const why = f.why ?? "";
    const want = f.g >= 0.85 || f.fights >= 2 ? 4 : f.g >= 0.68 ? 3 : f.g >= 0.42 ? 2 : f.g >= 0.18 ? 1 : 0;
    while (f.st < want) {
      f.st++;
      this.count("feud_st" + f.st);
      const [x, y] = this.r.chance(0.5) ? [a, b] : [b, a];
      if (f.st === 1) {
        this.s.story(`kraenkung:${this.s.pair(a, b)}`, 20, "conflict", `${this.name(x)} fühlt sich von ${this.name(y)} gekränkt${why}.`, [x.info.id, y.info.id]);
        this.s.remember(x, `${this.name(y)} hat mich gekränkt${why}.`);
      } else if (f.st === 2) {
        this.tell(`fehde:${this.s.pair(a, b)}`, 10, "conflict", f.again ? `Die Fehde zwischen ${this.name(a)} und ${this.name(b)} flammt wieder auf${why} – der Schwur vor dem Dorfgericht ist vergessen.` : `Zwischen ${this.name(a)} und ${this.name(b)} herrscht nun offene Fehde${why}. Sie gehen einander aus dem Weg.`, [a.info.id, b.info.id]);
        for (const p of [a, b]) this.s.remember(p, `Ich liege in Fehde mit ${this.name(p === a ? b : a)}.`);
        this.s.setRel(a, b, Math.min(a.rel[b.info.id] ?? 0, -0.35)); this.s.setRel(b, a, Math.min(b.rel[a.info.id] ?? 0, -0.35));
      } else if (f.st === 3) {
        if (!f.fightAt || f.fightAt < this.T()) {
          f.fightAt = this.nextHour(this.r.range(18, 21));
          this.timer({ at: f.fightAt, kind: "fight", a: a.info.id, b: b.info.id });
        }
      } else if (f.st === 4 && !f.court) {
        f.court = true;
        this.timer({ at: this.nextHour(10), kind: "court", a: a.info.id, b: b.info.id, s: "feud" });
      }
    }
  }

  private fight(a: Agent, b: Agent) {
    const k = this.s.pair(a, b), f = this.feuds[k];
    if (!f || f.st < 3) return;
    const tavern = this.byKind("tavern");
    const spot = tavern ? this.s.neighbourTiles(tavern.door, 2) : this.s.tiles.plaza;
    // who loses: the weaker / older one
    const strength = (x: Agent) => (x.info.sex === "m" ? 0.3 : 0) - Math.abs(this.s.age(x) - 30) * 0.01 + x.info.temperament.stubbornness * 0.3 + this.r.range(0, 0.5);
    const [win, lose] = strength(a) >= strength(b) ? [a, b] : [b, a];
    f.fights++;
    this.count("fights");
    this.gather([a, b], spot, "talking", 20, "stürmt wütend los", (x) => `gerät mit ${this.first(x === a ? b : a)} aneinander`, "fight");
    this.injured[lose.info.id] = this.T() + this.r.int(3, 7) * MINUTES_PER_DAY;
    lose.needs.energy = Math.min(lose.needs.energy, 0.2);
    for (const p of [a, b]) { p.mood = Math.max(-1, p.mood - 0.3); this.addRep(p, -0.08); }
    this.emo(win, "anger", 0.8); this.emo(lose, this.r.chance(0.5) ? "shame" : "anger", 0.8);
    const hurt = this.r.pick(["ein blaues Auge", "eine Platzwunde", "eine gebrochene Nase", "eine verstauchte Hand", "Prellungen"]);
    const told = this.tell(`handgemenge:${k}`, 5, "conflict", `Handgreiflichkeit${tavern ? " vor dem " + tavern.name : ""}: ${this.name(a)} und ${this.name(b)} prügeln sich${f.why ? " – es ging" + f.why : ""}. ${this.name(lose)} trägt ${hurt} davon.`, [a.info.id, b.info.id], false, 10);
    // witnesses gossip
    const e = this.s.chronicle[this.s.chronicle.length - 1]!;
    if (told) for (const w of this.r.shuffle(this.s.living().filter((x) => x !== a && x !== b && this.s.age(x) >= 10)).slice(0, 6)) { this.s.learn(w, e.id); this.emo(w, "fear", 0.3); }
    this.s.remember(lose, `${this.name(win)} hat mich verprügelt (${hurt}).`);
    this.s.remember(win, `Habe mich mit ${this.name(lose)} geprügelt.`);
    this.s.setRel(a, b, Math.min(a.rel[b.info.id] ?? 0, -0.6)); this.s.setRel(b, a, Math.min(b.rel[a.info.id] ?? 0, -0.6));
    f.g = clamp(f.g + 0.1);
    this.escalate(a, b, f);
  }

  private dailyFeuds() {
    const pr = this.priest();
    for (const [k, f] of Object.entries(this.feuds)) {
      const [ia, ib] = k.split("+");
      const a = this.ag(ia), b = this.ag(ib);
      if (!a || !b) { delete this.feuds[k]; continue; }
      // time heals (faster for people who still like each other); [Folgen] and faster the longer nothing happened
      const quiet = this.day() - f.day;
      const fest = this.s.festivalUntil > this.T();
      f.g = Math.max(0, f.g - 0.005 - (this.s.mutual(a, b) > 0 ? 0.006 : 0) - (quiet > 15 ? 0.008 : 0) - (quiet > 40 ? 0.012 : 0) - (fest ? 0.02 : 0));
      if (quiet > 60 && f.st >= 2 && f.st < 4 && this.r.chance(0.1)) { f.st--; f.day = this.day() - 30; this.count("feud_faded"); }
      if (fest && f.st >= 2 && f.st < 4 && f.g < 0.4 && this.r.chance(0.08)) { this.reconcile(a, b, "Beim Fest auf dem Dorfplatz", undefined); continue; }
      if (f.st >= 2 && f.g >= 0.3 && this.r.chance(0.06 * (a.info.temperament.stubbornness + b.info.temperament.stubbornness))) {
        // a fresh incident keeps the feud burning
        f.g = clamp(f.g + 0.07);
        const [x, y] = this.r.chance(0.5) ? [a, b] : [b, a];
        const what = this.r.pick([`beschimpft ${this.name(y)} auf offener Straße`, `spuckt vor ${this.name(y)} aus`, `verbreitet üble Nachrede über ${this.name(y)}`, `lässt ${this.name(y)} vor allen Leuten stehen`]);
        this.s.story(`fehde:${k}`, 8, "conflict", `${this.name(x)} ${what}.`, [x.info.id, y.info.id]);
        this.emo(y, "anger", 0.5);
        this.escalate(a, b, f);
        continue;
      }
      if (f.st >= 2 && f.g < 0.12) { this.reconcile(a, b, "Die Zeit heilt alle Wunden:", undefined); continue; }
      if (f.st === 1 && f.g < 0.08) { f.st = 0; continue; }
      if (f.st === 0 && f.g < 0.03) { delete this.feuds[k]; continue; }
      // reconciliation attempt: priest, a common friend, or on their own
      if (f.st >= 2 && f.st < 4 && this.r.chance(0.09)) {
        // [Folgen] many possible peacemakers: priest, a common friend, family, the innkeeper, a respected elder
        const ok = (x: Agent) => x !== a && x !== b && this.s.age(x) >= 16;
        const friend = this.s.living().find((x) => ok(x) && (x.rel[a.info.id] ?? 0) > 0.25 && (x.rel[b.info.id] ?? 0) > 0.25);
        const kin = this.s.living().find((x) => ok(x) && ((this.isFamily(x, a) && (x.rel[b.info.id] ?? 0) > 0.1) || (this.isFamily(x, b) && (x.rel[a.info.id] ?? 0) > 0.1)));
        const wirt = this.s.living().find((x) => ok(x) && x.info.job === "innkeeper");
        const elder = this.s.living().filter((x) => ok(x) && (x.info.job === "elder" || this.s.age(x) >= 60) && this.repOf(x) > 0.1).sort((x, y) => this.repOf(y) - this.repOf(x))[0];
        const viaPriest = !!pr && pr !== a && pr !== b && a.beliefs.Glaube! > -0.1 && b.beliefs.Glaube! > -0.1 && this.r.chance(0.5);
        const opts: [Agent | undefined, number][] = [[viaPriest ? pr : undefined, 0.8], [friend, 0.5], [kin, 0.6], [elder, 0.5], [wirt, 0.4]];
        const avail = opts.filter((o): o is [Agent, number] => !!o[0]);
        const pick = avail.length ? this.r.pick(avail) : undefined;
        const mediator = pick?.[0];
        const bonus = pick?.[1] ?? 0;
        const [hard, soft] = a.info.temperament.stubbornness >= b.info.temperament.stubbornness ? [a, b] : [b, a];
        const t = hard.info.temperament;
        const ruleP = sig(2.2 * (hard.info.conscience + 0.4 * t.sociability - t.stubbornness - f.g + bonus * 0.6 + 0.1));
        this.yesNo(hard, [soft, ...(mediator ? [mediator] : [])], `${this.name(hard)} liegt mit ${this.name(soft)} in Fehde${f.why ?? ""}.${mediator ? ` ${this.name(mediator)} will vermitteln.` : ""}`,
          `Ist ${this.name(hard)} bereit, sich mit ${this.name(soft)} zu versöhnen?`, "reicht die Hand", "bleibt unversöhnlich", ruleP, (yes) => {
            if (!a.alive || !b.alive || !this.feuds[k]) return;
            if (yes) this.reconcile(a, b, mediator ? (mediator === pr ? `Durch Vermittlung von Pfarrer ${this.name(mediator)}` : mediator === wirt ? `Bei einem Krug, den ${this.name(mediator)} im Wirtshaus ausgibt,` : mediator === kin ? `Auf Drängen der Familie (${this.name(mediator)})` : `Auf Zureden von ${this.name(mediator)}`) : "Nach langem Groll", mediator);
            else {
              this.count("reconcile_refused");
              if (mediator) this.s.story(`unversoehnlich:${k}`, 30, "conflict", `${this.name(mediator)} versucht zwischen ${this.name(hard)} und ${this.name(soft)} zu vermitteln – vergeblich.`, [mediator.info.id, hard.info.id, soft.info.id]);
            }
          });
      }
    }
  }

  private reconcile(a: Agent, b: Agent, how: string, mediator?: Agent) {
    const k = this.s.pair(a, b), f = this.feuds[k];
    if (!f) return;
    const wasFeud = f.st >= 2;
    delete this.feuds[k];
    this.count("reconciliations");
    for (const [x, y] of [[a, b], [b, a]] as [Agent, Agent][]) {
      this.s.setRel(x, y, Math.max(x.rel[y.info.id] ?? 0, 0) + 0.15);
      this.emo(x, "joy", 0.5);
      x.needs.faith = clamp(x.needs.faith - 0.2);
      this.s.remember(x, `Habe mich mit ${this.name(y)} versöhnt.`);
    }
    if (mediator) { this.addRep(mediator, 0.08); this.addRel(a, mediator, 0.1); this.addRel(b, mediator, 0.1); }
    if (wasFeud) this.tell(`versoehnung:${k}`, 10, "misc", `${how.endsWith(":") ? `${how} ${this.name(a)} und ${this.name(b)} reichen sich` : `${how} reichen sich ${this.name(a)} und ${this.name(b)}`} die Hand – die Fehde ist beigelegt.`, [a.info.id, b.info.id, ...(mediator ? [mediator.info.id] : [])]);
  }

  /** shared hardship: some feuds are forgotten */
  private hardship() {
    let told = false;
    for (const [k, f] of Object.entries(this.feuds)) {
      if (!this.r.chance(0.4)) continue;
      f.g = Math.max(0, f.g - 0.3);
      if (f.st >= 2 && f.g < 0.2) {
        const [ia, ib] = k.split("+"); const a = this.ag(ia), b = this.ag(ib);
        if (a && b) {
          if (!told) { told = true; this.reconcile(a, b, "Das Unglück schweißt zusammen:", undefined); }
          else this.reconcile(a, b, "Auch", undefined);
        }
      }
    }
  }

  // ================================================================== theft, Dorfgericht
  private dailyThieves() {
    const cands = this.s.living().filter((a) => this.s.age(a) >= 12 && a.coins < 4 && a.info.job !== "priest" && !this.injured[a.info.id] && (a.needs.hunger > 0.45 || this.s.food < this.s.living().length * 4 || this.r.chance(0.35)));
    for (const a of cands) {
      // temptation grows with poverty, envy (rich neighbours) and earlier wrongs
      const p = 0.016 * (1 - this.watch() * 0.5) * (1 + a.numbness) * (a.needs.hunger > 0.6 ? 2 : 1) * (1.2 - a.info.conscience) * (this.s.gilden?.theftMult(a) ?? 1); // [Gilden] thieves' guild / paid night watch
      if (this.r.chance(p)) this.timer({ at: this.atHour(this.r.range(20, 23)), kind: "theft", a: a.info.id });
    }
  }

  private theft(a: Agent, forced = false) {
    const s = this.s;
    const victims = this.adults(18).filter((v) => v !== a && v.info.homeId !== a.info.homeId && v.coins >= 20);
    if (!victims.length) return;
    const victim = this.r.weighted(victims, (v) => Math.sqrt(v.coins) * (1 - (a.rel[v.info.id] ?? 0)));
    const hungry = a.needs.hunger > 0.5 && this.r.chance(0.6);
    const amount = hungry ? 0 : Math.min(Math.round(victim.coins * 0.1), this.r.int(4, 15));
    const what = hungry ? (victim.info.job === "baker" ? "Brot aus der Backstube" : "Vorräte aus der Speisekammer") : `${amount} Taler`;
    const need = clamp(1 - a.coins / 40) * 0.8 + a.needs.hunger * 0.6;
    const x = a.info.conscience * 4 - 2 - need * 1.8 - a.numbness * 2 + a.beliefs.Teilen! * 0.3 + this.repOf(a) * 0.5 + 0.9 - (forced ? 0.8 : 0);
    const ruleP = sig(1.6 * x); // p(resist)
    this.count("temptations");
    this.yesNo(a, [victim], `${this.name(a)} ist arm (${Math.round(a.coins)} Taler) und ${a.needs.hunger > 0.5 ? "hungrig" : "neidisch"}. Bei ${this.name(victim)} (${Math.round(victim.coins)} Taler) liegt ${what} unbewacht herum. Es ist Abend, niemand scheint hinzusehen.`,
      `Widersteht ${this.name(a)} der Versuchung, ${this.name(victim)} zu bestehlen?`, "lässt die Finger davon", "stiehlt", ruleP, (resist) => {
        if (!a.alive || !victim.alive) return;
        if (resist) {
          a.needs.faith = clamp(a.needs.faith + 0.1 * a.info.conscience);
          this.s.remember(a, `Hätte beinahe bei ${this.name(victim)} gestohlen – habe es gelassen.`);
          return;
        }
        this.count("thefts");
        if (hungry) { a.needs.hunger = 0.1; victim.coins = Math.max(0, victim.coins - 3); }
        else { a.coins += amount; victim.coins -= amount; }
        a.numbness = clamp(a.numbness + 0.12);
        a.needs.faith = clamp(a.needs.faith + 0.4 * a.info.conscience * (1 - a.numbness));
        this.emo(a, a.info.conscience > 0.4 ? "shame" : "fear", 0.4 + a.info.conscience * 0.4);
        const home = s.bById.get(victim.info.homeId);
        if (home) { const { inside } = s.taskHelpers(a); s.assign(a, inside(s.bById.get(a.info.homeId) ?? home, "idle", 30, "schleicht durch die Dunkelheit", "versteckt etwas", { kind: "hide", noTalk: true, carryWalk: hungry ? "bread" : "coins" })); }
        // discovered?
        const household = this.household(victim).filter((h) => h !== victim && this.s.age(h) >= 8);
        const pDisc = 0.25 + 0.07 * household.length + (this.repOf(a) < -0.2 ? 0.1 : 0) + this.watch() * 0.5 + (this.s.gilden?.discAdd(a) ?? 0); // Leben: Nachtwache; [Gilden] lookouts / paid watch
        if (this.r.chance(Math.min(0.8, pDisc))) {
          const w = this.r.chance(0.5) && household.length ? this.r.pick(household) : victim;
          this.count("thefts_caught");
          this.s.gilden?.onCaught(a, victim); // [Gilden] a caught guild thief may talk
          if (!hungry) { a.coins -= amount; victim.coins += amount; }
          this.addRep(a, -0.3);
          this.record[a.info.id] = (this.record[a.info.id] ?? 0) + 1;
          this.emo(victim, "anger", 0.8); this.emo(a, "shame", 0.9);
          const told = this.tell(`diebstahl:${a.info.id}`, 3, "conflict", w === victim
            ? `Diebstahl! ${this.name(victim)} erwischt ${this.name(a)} dabei, wie ${this.er(a)} ${what} stehlen will.`
            : `Diebstahl! ${this.name(w)} erwischt ${this.name(a)} dabei, wie ${this.er(a)} ${what} von ${this.name(victim)} stehlen will.`, [a.info.id, victim.info.id, w.info.id], false, 8);
          if (told) for (const h of [...this.household(victim), ...this.household(a)]) this.s.learn(h, s.chronicle[s.chronicle.length - 1]!.id);
          this.s.remember(victim, `${this.name(a)} wollte mich bestehlen!`);
          this.s.remember(a, `Man hat mich beim Stehlen erwischt. Die Schande!`);
          this.onDispute(a, victim, 3, " wegen des Diebstahls");
          this.timer({ at: this.nextHour(10), kind: "court", a: a.info.id, b: victim.info.id, s: "theft", n: hungry ? 5 : amount });
        } else {
          this.secrets.push({ thief: a.info.id, victim: victim.info.id, amount, food: hungry, day: this.day() });
          this.s.gilden?.onLoot(a, amount); // [Gilden] share of the loot for the thieves' guild
          this.emo(victim, this.r.chance(0.5) ? "anger" : "fear", 0.6);
          this.tell(`diebstahl:${victim.info.id}`, 5, "conflict", `Bei ${this.name(victim)} ${hungry ? "fehlen Vorräte" : `sind ${amount} Taler verschwunden`}. Vom Dieb fehlt jede Spur.`, [victim.info.id], false, 0);
          // suspicion falls on someone poor – maybe the wrong one
          const poor = this.adults(12).filter((p) => p !== victim && p.coins < 10 && p.info.homeId !== victim.info.homeId);
          const suspect = this.r.chance(0.4) ? a : poor.length ? this.r.pick(poor) : a;
          this.addRel(victim, suspect, -0.15);
          this.s.remember(victim, `Jemand hat mich bestohlen. Ich habe ${this.name(suspect)} im Verdacht.`);
          if (suspect !== a) this.count("wrong_suspicion");
        }
      }, need);
  }

  /** undiscovered thieves with a strong conscience may confess */
  private dailySecrets() {
    for (const sc of [...this.secrets]) {
      const a = this.ag(sc.thief), v = this.ag(sc.victim);
      if (!a || !v || this.day() - sc.day > 120) { this.secrets.splice(this.secrets.indexOf(sc), 1); continue; }
      if (a.info.conscience > 0.5 && a.needs.faith > 0.5 && this.r.chance(0.04 * a.info.conscience)) {
        this.secrets.splice(this.secrets.indexOf(sc), 1);
        const pr = this.priest();
        if (!sc.food) { const back = Math.min(a.coins, sc.amount); a.coins -= back; v.coins += back; }
        this.addRep(a, -0.08);
        a.needs.faith = 0.05; a.numbness = Math.max(0, a.numbness - 0.1);
        this.addRel(v, a, 0.05);
        this.emo(a, "shame", 0.5);
        this.count("confessions");
        this.tell(`gestaendnis:${a.info.id}`, 10, "misc", `${this.name(a)} gesteht${pr ? ` nach einem Gespräch mit Pfarrer ${this.name(pr)}` : ""}, ${this.name(v)} bestohlen zu haben, und bittet um Vergebung.`, [a.info.id, v.info.id]);
      }
    }
  }

  /** the court: priest, elders and respected villagers judge */
  private court(a: Agent, b: Agent | undefined, kind: string, amount: number) {
    const s = this.s;
    const panel = [this.priest(), ...this.adults(18).filter((x) => x.info.job === "elder" || this.s.age(x) >= 60), ...this.adults(25).sort((x, y) => this.repOf(y) - this.repOf(x))]
      .filter((x, i, arr): x is Agent => !!x && x !== a && x !== b && arr.indexOf(x) === i).slice(0, 4);
    const head = panel[0];
    if (!head) return;
    this.count("courts");
    const pf = this.byKind("church")?.door ?? s.tiles.plaza[0]!;
    this.gather([a, ...(b ? [b] : []), ...panel], s.neighbourTiles(pf, 2).length ? s.neighbourTiles(pf, 2) : s.tiles.plaza, "talking", 45, "geht zum Dorfgericht", "steht vor dem Dorfgericht", "court");
    const vorsitz = `Dorfgericht unter Vorsitz von ${head.info.job === "priest" ? "Pfarrer " : ""}${this.name(head)}`;
    if (kind === "feud" && b) {
      // [Folgen] punishment grows with every conviction; the third time for the same pair the Dorfrat decides on banishment
      const f = this.feuds[s.pair(a, b)];
      const pc = (f?.courts ?? 0) + 1;
      const n = (p: Agent) => { const c = this.conv[p.info.id] ??= { n: 0, day: this.day() }; c.n++; c.day = this.day(); return c.n; };
      const na = n(a), nb = n(b);
      const fineOf = (k: number) => Math.min(40, 5 * k);
      const paidTxt: string[] = [];
      for (const [p, k] of [[a, na], [b, nb]] as [Agent, number][]) {
        const fine = fineOf(k), paid = Math.min(p.coins, fine);
        p.coins -= paid; s.treasury += paid; this.addRep(p, -0.05 * k); this.emo(p, "shame", 0.5 + 0.1 * k);
        paidTxt.push(`${this.name(p)} ${fine} Taler${k > 1 ? ` (${k}. Verurteilung)` : ""}`);
        if (k >= 3) this.s.remember(p, `Schon ${k}-mal vom Dorfgericht verurteilt – die Leute reden über mich.`, IMP.important);
      }
      // the more guilty one: more convictions, then the more stubborn
      const [worse, other] = (na !== nb ? na > nb : a.info.temperament.stubbornness >= b.info.temperament.stubbornness) ? [a, b] : [b, a];
      if (f) { f.g = 0.12; f.st = 1; f.court = false; f.fights = 0; f.again = true; f.courts = pc; f.oathUntil = this.day() + 30 + 15 * pc; }
      this.count("court_feud_" + Math.min(pc, 3));
      let extra = ` Beide schwören, ${30 + 15 * pc} Tage Frieden zu halten.`;
      if (pc === 2) {
        extra += ` Weil es schon das zweite Mal ist, muss ${this.name(worse)} außerdem einen Vormittag an den Pranger.`;
        this.timer({ at: this.nextHour(9) + MINUTES_PER_DAY * (this.s.hour() < 9 ? 1 : 0), kind: "pranger", a: worse.info.id });
      } else if (pc >= 3 || Math.max(na, nb) >= 5) {
        extra += ` Das Gericht hat genug: Der Dorfrat soll entscheiden, ob ${this.name(worse)} das Dorf verlassen muss.`;
        if (!this.agenda.some((q) => q.kind === "banish" && q.subject === worse.info.id)) this.ask({ kind: "banish", subject: worse.info.id, arg: "fehde", by: other.info.id, prio: 5 });
      }
      this.chron("conflict", `${vorsitz}: Sühne für die Fehde zwischen ${this.name(a)} und ${this.name(b)} – ${paidTxt.join(", ")} in die Gemeinschaftskasse.${extra}`, [a.info.id, b.info.id, head.info.id], true);
      return;
    }
    // theft
    const rec = this.record[a.info.id] ?? 0;
    if (rec >= 3 && this.s.age(a) >= 16) {
      this.chron("conflict", `${vorsitz}: ${this.name(a)} ist nicht zum ersten Mal beim Stehlen erwischt worden. Der Dorfrat soll über eine Verbannung entscheiden.`, [a.info.id, head.info.id], true);
      this.ask({ kind: "banish", subject: a.info.id, prio: 5 });
      return;
    }
    const fine = Math.max(5, amount * 2);
    const opts: Record<string, string> = { strafe: `Buße von ${fine} Talern in die Gemeinschaftskasse`, pranger: "Einen Vormittag an den Pranger auf dem Dorfplatz", dienst: `Eine Woche Arbeitsdienst bei ${b ? this.name(b) : "der Gemeinde"}` };
    const rule = (): string => {
      const score: Record<string, number> = { strafe: 0, pranger: 0, dienst: 0 };
      for (const p of panel) {
        score.strafe! += 1 + p.beliefs.Teilen! * -0.2 + (a.coins >= fine ? 0.5 : -1);
        score.pranger! += 0.4 + p.beliefs.Obrigkeit! * 0.5 + p.beliefs.Glaube! * 0.2 - p.info.conscience * 0.3 - (p.rel[a.info.id] ?? 0);
        score.dienst! += 0.6 + p.beliefs.Teilen! * 0.4 + p.info.conscience * 0.3;
      }
      return Object.entries(score).sort((x, y) => y[1] - x[1])[0]![0];
    };
    const apply = (choice: string) => {
      if (!a.alive) return;
      if (rec >= 2 && choice !== "pranger") choice = "pranger"; // repeat offender: public shame
      let txt = "";
      if (choice === "strafe") { const paid = Math.min(a.coins, fine); a.coins -= paid; s.treasury += paid; txt = `${this.name(a)} muss ${Math.round(paid)} Taler Buße in die Gemeinschaftskasse zahlen.`; this.addRep(a, -0.05); }
      else if (choice === "pranger") { txt = `${this.name(a)} muss morgen einen Vormittag am Pranger stehen.`; this.timer({ at: this.nextHour(9) + MINUTES_PER_DAY * (this.s.hour() < 9 ? 1 : 0), kind: "pranger", a: a.info.id }); }
      else { txt = `${this.name(a)} muss eine Woche lang ${b ? `bei ${this.name(b)}` : "für die Gemeinde"} Arbeitsdienst leisten.`; if (b) { this.addRel(b, a, 0.1); this.addRel(a, b, 0.05); } this.addRep(a, -0.03); }
      this.count("verdict:" + choice);
      this.emo(a, "shame", 0.8);
      this.s.remember(a, `Das Dorfgericht hat mich verurteilt: ${opts[choice]}.`);
      this.chron("conflict", `${vorsitz}: ${txt}`, [a.info.id, head.info.id, ...(b ? [b.info.id] : [])], true);
    };
    if (rec >= 2) { apply("pranger"); return; }
    const ai = s.ai;
    const pr = ai?.askChoice(persona(s, head, [a, ...(b ? [b] : [])]) + `\nLage: ${this.name(head)} leitet das Dorfgericht. ${this.name(a)} wurde beim Stehlen bei ${b ? this.name(b) : "jemandem"} erwischt (${rec >= 2 ? "wiederholtes" : "erstes"} Vergehen, besitzt ${Math.round(a.coins)} Taler).`,
      `Welche Strafe verhängt ${this.name(head)}?`, opts);
    if (pr) void pr.then((c) => apply(c && opts[c] ? c : rule()));
    else apply(rule());
  }

  private pranger(a: Agent) {
    this.gather([a], this.s.tiles.plaza, "idle", 180, "wird zum Pranger geführt", "steht am Pranger", "pranger");
    this.emo(a, "shame", 1);
    a.mood = Math.max(-1, a.mood - 0.4);
    this.addRep(a, -0.1);
    this.s.story(`pranger:${a.info.id}`, 30, "conflict", `${this.name(a)} steht am Pranger auf dem Dorfplatz. Kinder werfen faules Obst.`, [a.info.id], 10);
  }

  // ================================================================== reputation (exposed)
  detail(a: Agent): { ruf: number; feuds: { id: string; name: string; stage: string }[]; standing: string[] } {
    const feuds: { id: string; name: string; stage: string }[] = [];
    for (const [k, f] of Object.entries(this.feuds)) {
      if (f.st < 1) continue;
      const ids = k.split("+");
      if (!ids.includes(a.info.id)) continue;
      const o = this.s.agents.get(ids[0] === a.info.id ? ids[1]! : ids[0]!);
      if (o) feuds.push({ id: o.info.id, name: o.info.name, stage: STAGE_DE[f.st]! });
    }
    const standing: string[] = [];
    if (this.injured[a.info.id]) standing.push("verletzt");
    const rec = this.record[a.info.id] ?? 0;
    if (rec) standing.push(`${rec}× beim Stehlen erwischt`);
    if (this.preacher?.id === a.info.id) standing.push("Wanderprediger");
    return { ruf: r2(this.repOf(a)), feuds, standing };
  }
  personaLine(a: Agent): string | undefined {
    const v = this.repOf(a);
    const d = this.detail(a);
    const parts: string[] = [];
    if (Math.abs(v) > 0.15) parts.push(`Ruf im Dorf: ${v > 0.5 ? "sehr angesehen" : v > 0.15 ? "angesehen" : v < -0.5 ? "verrufen" : "zweifelhaft"} (${v.toFixed(2)})`);
    if (d.standing.length) parts.push(d.standing.join(", "));
    if (d.feuds.length) parts.push("in Fehde mit " + d.feuds.map((f) => `${f.name} (${f.stage})`).join(", "));
    return parts.length ? parts.join("; ") + "." : undefined;
  }

  // ================================================================== economy: Abgabe, Armenhilfe, projects, inheritance
  private dailyEconomy(d: number) {
    const s = this.s;
    // weekly Abgabe into the Gemeinschaftskasse (only on coins above 30)
    if (d % 7 === 0 && this.rules.tax > 0) {
      let sum = 0;
      for (const a of this.adults(16)) {
        if (a.coins <= 30) continue;
        const pay = Math.floor((a.coins - 30) * this.rules.tax);
        if (pay <= 0) continue;
        a.coins -= pay; sum += pay;
      }
      s.treasury += sum;
      this.count("tax_in", sum);
      if (sum > 0) s.story("abgabe", 28, "misc", `Die Wochenabgabe bringt ${sum} Taler in die Gemeinschaftskasse (jetzt ${Math.round(s.treasury)} Taler).`, [], 0);
    }
    // weekly Armenhilfe
    if (d % 7 === 3 && this.rules.poorRelief && s.treasury > 10) {
      const poor = this.adults(14).filter((a) => a.coins < 6);
      const each = Math.min(6, Math.floor(s.treasury / Math.max(1, poor.length)));
      if (poor.length && each > 0) {
        for (const a of poor) { a.coins += each; a.needs.hunger = clamp(a.needs.hunger - 0.3); a.needs.faith = clamp(a.needs.faith - 0.05); }
        s.treasury -= each * poor.length;
        this.count("relief_out", each * poor.length);
        s.story("armen", 21, "event", `Aus der Gemeinschaftskasse bekommen ${poor.length} Arme je ${each} Taler und Brot.`, poor.slice(0, 3).map((a) => a.info.id), 0);
      }
    }
    // public works
    for (const p of [...this.rules.projects]) {
      const def = PROJECTS[p.id]!;
      p.progress = Math.min(1, p.progress + 1 / def.days);
      if (p.progress >= 1) {
        this.rules.projects.splice(this.rules.projects.indexOf(p), 1);
        this.rules.built.push(p.id);
        for (const a of this.r.shuffle(s.living()).slice(0, 15)) this.emo(a, "joy", 0.5);
        this.chron("festival", `Geschafft: ${def.the} ist fertig – ${def.benefit}.`, [], true);
      } else if (this.r.chance(0.15)) {
        const w = this.r.shuffle(this.adults(16)).slice(0, 2);
        if (w.length === 2) s.story("bau", 6, "misc", `${this.name(w[0]!)} und ${this.name(w[1]!)} schuften am Bau: ${def.what.replace(/^einen |^eine |^die /, "")}.`, w.map((x) => x.info.id));
      }
    }
    // benefits
    if (this.rules.built.includes("kornspeicher") && !(s as unknown as { economy?: unknown }).economy) s.food += s.food * 0.0015; // [Wirtschaft] with the goods store the Speicher halves grain spoilage instead
    if (this.works("bruecke")) for (const m of s.living().filter((a) => a.info.job === "merchant")) m.coins += 1.5;
    if (this.works("brunnen") && s.plagueUntil > this.T()) s.plagueUntil -= MINUTES_PER_DAY * 0.4;
    if (this.millBrokenUntil > this.T()) { const m = s.living().find((a) => a.info.job === "miller"); if (m) m.coins = Math.max(0, m.coins - 1); }
  }

  private inheritance(dead: Agent) {
    const s = this.s;
    const coins = Math.floor(dead.coins);
    const spouse = this.ag(dead.spouse);
    const kids = s.living().filter((k) => k.info.parents.includes(dead.info.id) && this.s.age(k) >= 16);
    if (coins < 20) return;
    dead.coins = 0;
    const church = Math.floor(coins * 0.1);
    s.treasury += church;
    let rest = coins - church;
    if (!spouse && !kids.length) {
      s.treasury += rest;
      s.story(`erbe:${dead.info.id}`, 1, "event", `${this.name(dead)} hinterlässt keine Erben – ${coins} Taler fallen an die Gemeinschaftskasse.`, [dead.info.id], 0);
      return;
    }
    if (spouse) { const h = kids.length ? Math.floor(rest / 2) : rest; spouse.coins += h; rest -= h; }
    for (const k of kids) k.coins += rest / kids.length;
    if (kids.length >= 2 && coins >= 40) {
      const [x, y] = this.r.shuffle([...kids]).slice(0, 2) as [Agent, Agent];
      const p = 0.25 + 0.35 * (x.info.temperament.stubbornness + y.info.temperament.stubbornness) / 2 - this.s.mutual(x, y) * 0.4 + (coins > 300 ? 0.15 : 0);
      if (this.r.chance(p)) { this.erbstreit(x, y, dead, coins); return; }
    }
    if (coins >= 150) s.story(`erbe:${dead.info.id}`, 1, "misc", `Das Erbe von ${this.name(dead)} (${coins} Taler) wird unter ${[spouse, ...kids].filter(Boolean).map((x) => this.first(x!)).join(", ")} aufgeteilt.`, [dead.info.id], 0);
  }

  private erbstreit(x: Agent, y: Agent, dead: Agent | undefined, coins: number) {
    this.count("erbstreit");
    this.chron("conflict", `Erbstreit: ${this.name(x)} und ${this.name(y)} streiten ${dead ? `um das Erbe von ${this.name(dead)}${coins ? ` (${coins} Taler)` : ""}` : "um den Hof der Familie"}. Jeder fühlt sich übervorteilt.`, [x.info.id, y.info.id, ...(dead ? [dead.info.id] : [])], false, 4);
    this.onDispute(x, y, 4, " um das Erbe");
    this.emo(x, "anger", 0.7); this.emo(y, "anger", 0.7);
  }

  private godInheritance() {
    const s = this.s;
    const dead = s.chronicle.length ? [...s.agents.values()].filter((a) => !a.alive && a.deathAbs && this.T() - a.deathAbs < DAYS_PER_YEAR * MINUTES_PER_DAY).sort((a, b) => b.deathAbs! - a.deathAbs!) : [];
    for (const d of [...dead, ...this.s.living().filter((a) => this.s.age(a) > 45)]) {
      const kids = s.living().filter((k) => k.info.parents.includes(d.info.id) && this.s.age(k) >= 16);
      if (kids.length >= 2) { const [x, y] = this.r.shuffle(kids) as [Agent, Agent]; this.erbstreit(x, y, d.alive ? undefined : d, 0); return; }
    }
    // no siblings: two neighbours quarrel over a field boundary
    const ad = this.r.shuffle(this.adults(18));
    if (ad.length >= 2) {
      this.tell("grenzstreit", 20, "conflict", `Grenzstreit: ${this.name(ad[0]!)} und ${this.name(ad[1]!)} streiten, wem der Acker am Bach gehört.`, [ad[0]!.info.id, ad[1]!.info.id]);
      this.onDispute(ad[0]!, ad[1]!, 4, " um den Acker am Bach");
    }
  }

  // ================================================================== events
  fireEvent(targetHouse?: string) { // [Wesen] public + optional target house (a curse from server/wesen.ts)
    const s = this.s;
    const houses = s.buildings.filter((b) => b.kind === "house" && !this.burned[b.id] && (b.residents ?? []).some((id) => this.ag(id)) && !(b.residents ?? []).some((id) => this.fireVictims.includes(id)));
    if (!houses.length) return;
    const h = houses.find((b) => b.id === targetHouse) ?? this.r.pick(houses); // [Wesen]
    const fam = (h.residents ?? []).map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    const watch = Math.min(0.85, this.watch() + (this.s.gilden?.fireWatch() ?? 0)); // [Gilden] paid night watch
    const night = this.s.hour() >= 20 || this.s.hour() < 6;
    if (night && this.r.chance(watch * 0.5)) { // Leben: the night watch raises the alarm in time
      for (const a of fam) this.emo(a, "fear", 0.6);
      this.count("fires_prevented");
      this.tell(`brand_verhindert:${h.id}`, 30, "event", `Feuer in ${h.name}! Die Nachtwache schlägt rechtzeitig Alarm – die Flammen sind gelöscht, bevor sie das Dach erreichen.`, fam.map((a) => a.info.id), true);
      return;
    }
    this.count("fires");
    this.fireVictims = [...this.fireVictims, ...fam.map((a) => a.info.id)].slice(-20);
    this.burned[h.id] = { since: this.T(), rebuildDay: this.day() + this.r.int(25, 40), family: fam.map((a) => a.info.id) };
    let lost = 0;
    for (const a of fam) {
      const l = Math.floor(a.coins * 0.3 * (1 - (night ? watch * 0.5 : 0))); a.coins -= l; lost += l;
      this.emo(a, this.r.chance(0.5) ? "fear" : "grief", 0.9); a.mood = Math.max(-1, a.mood - 0.4);
      a.needs.faith = clamp(a.needs.faith + 0.2);
      this.s.remember(a, `Unser Haus ist abgebrannt. ${l ? `${l} Taler sind verbrannt.` : ""}`);
    }
    // neighbours rush to help
    const near = s.living().filter((a) => !fam.includes(a) && this.s.age(a) >= 14 && Math.hypot(a.x - h.door.x, a.y - h.door.y) < 25).slice(0, 12);
    this.gather(near, s.neighbourTiles(h.door, 3), "working", 70, `eilt zum brennenden ${h.name}`, "schleppt Wassereimer zum Feuer", "fire");
    this.gather(fam.filter((a) => this.s.age(a) >= 3), s.neighbourTiles(h.door, 4), "mourning", 70, "flieht aus dem Feuer", "starrt fassungslos in die Flammen", "fire");
    for (const a of near) { this.addRel(a, fam[0]!, 0.05); this.emo(a, "fear", 0.4); }
    this.chron("event", `Feuer! ${h.name} steht in Flammen. ${near.length} Nachbarn bilden eine Eimerkette, doch das Haus ist nicht zu retten.`, fam.map((a) => a.info.id), true);
    this.timer({ at: this.T() + 120, kind: "fire_out", s: h.id });
    this.hardship();
  }

  private fireOut(houseId: string) {
    const s = this.s;
    const bd = this.burned[houseId], h = s.bById.get(houseId);
    if (!bd || !h) return;
    const fam = bd.family.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    if (!fam.length) return;
    const head = fam.filter((a) => this.s.age(a) >= 16).sort((a, b) => this.s.age(b) - this.s.age(a))[0] ?? fam[0]!;
    // who takes the family in? relatives first, then friends (Jeff decides, rules fall back)
    const otherHomes = new Map<string, Agent[]>();
    for (const a of s.living()) {
      if (fam.includes(a) || this.s.age(a) < 18) continue;
      const hb = s.bById.get(a.info.homeId);
      if (!hb || hb.kind !== "house" || this.burned[hb.id]) continue;
      const link = fam.reduce((m, f) => Math.max(m, (a.rel[f.info.id] ?? 0) + (this.isFamily(a, f) ? 0.6 : 0)), -1);
      if (link > 0.15) otherHomes.set(a.info.homeId, [...(otherHomes.get(a.info.homeId) ?? []), a]);
    }
    const hosts = [...otherHomes.values()].map((l) => l.sort((x, y) => this.s.age(y) - this.s.age(x))[0]!)
      .sort((x, y) => fam.reduce((m, f) => Math.max(m, (y.rel[f.info.id] ?? 0) + (this.isFamily(y, f) ? 0.6 : 0)), -1) - fam.reduce((m, f) => Math.max(m, (x.rel[f.info.id] ?? 0) + (this.isFamily(x, f) ? 0.6 : 0)), -1))
      .slice(0, 3);
    const tryHost = (i: number) => {
      const host = hosts[i];
      if (!host) { // nobody: the tavern takes them in
        const tav = this.byKind("tavern");
        if (tav) for (const a of fam) this.moveTo(a, tav.id, h.id);
        this.tell(`aufnahme:${h.id}`, 5, "misc", `Niemand nimmt die Familie aus dem abgebrannten ${h.name} auf. Sie kommen notdürftig im Gasthaus unter.`, fam.map((a) => a.info.id));
        for (const a of fam) { this.emo(a, "sadness", 0.7); for (const hh of hosts) this.addRel(a, hh, -0.15); }
        return;
      }
      const crowd = this.household(host).length;
      const link = fam.reduce((m, f) => Math.max(m, (host.rel[f.info.id] ?? 0) + (this.isFamily(host, f) ? 0.6 : 0)), -1);
      const ruleP = sig(2.5 * (link + host.beliefs.Teilen! * 0.4 + host.info.conscience * 0.5 - 0.35 - crowd * 0.08));
      this.yesNo(host, [head], `Das Haus von ${this.name(head)} ist abgebrannt. Die Familie (${fam.length} Personen) steht ohne Dach da. Im Haus von ${this.name(host)} wohnen schon ${crowd} Leute.`,
        `Nimmt ${this.name(host)} die Familie von ${this.name(head)} bei sich auf, bis das Haus wieder steht?`, "nimmt sie auf", "lehnt ab", ruleP, (yes) => {
          if (!yes) { for (const a of fam) this.addRel(a, host, -0.1); this.s.remember(head, `${this.name(host)} wollte uns nach dem Brand nicht aufnehmen.`); tryHost(i + 1); return; }
          bd.host = host.info.id;
          for (const a of fam) { if (!a.alive) continue; this.moveTo(a, host.info.homeId, h.id); this.addRel(a, host, 0.35); this.addRel(host, a, 0.15); this.s.remember(a, `${this.name(host)} hat uns nach dem Brand aufgenommen.`); }
          this.addRep(host, 0.12);
          this.emo(host, "love", 0.5);
          this.count("fire_hosted");
          this.tell(`aufnahme:${h.id}`, 5, "misc", `${this.name(host)} nimmt die obdachlose Familie von ${this.name(head)} bei sich auf.`, [host.info.id, head.info.id]);
        });
    };
    tryHost(0);
  }
  /** move into a temporary home but stay listed as owner of the burned house (so nobody else moves in) */
  private moveTo(a: Agent, homeId: string, ownHouse: string) {
    this.s.moveHome(a, homeId);
    const own = this.s.bById.get(ownHouse);
    if (own) own.residents = [...(own.residents ?? []).filter((id) => id !== a.info.id), a.info.id];
  }

  private dailyBurned(d: number) {
    for (const [hid, bd] of Object.entries(this.burned)) {
      if (d < bd.rebuildDay) continue;
      const s = this.s, h = s.bById.get(hid);
      delete this.burned[hid];
      if (!h) continue;
      const fam = bd.family.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
      const pay = Math.min(80, Math.floor(s.treasury));
      s.treasury -= pay;
      for (const a of fam) {
        const tmp = s.bById.get(a.info.homeId);
        if (tmp && tmp.id !== hid) tmp.residents = (tmp.residents ?? []).filter((id) => id !== a.info.id);
        s.moveHome(a, hid);
        this.emo(a, "joy", 0.8);
      }
      h.residents = (h.residents ?? []).filter((id) => this.ag(id));
      if (fam.length) this.tell(`wiederaufbau:${hid}`, 5, "festival", `${h.name} ist wieder aufgebaut${pay ? ` – die Gemeinschaftskasse gab ${pay} Taler dazu` : ""}. Die Familie zieht zurück in ihr Heim.`, fam.map((a) => a.info.id), true);
    }
  }

  private wolves() {
    const s = this.s;
    this.wolvesUntil = this.T() + this.r.int(12, 22) * MINUTES_PER_DAY;
    this.count("wolves");
    for (const a of s.living()) if (a.info.temperament.anxiety > 0.5 || a.info.job === "woodcutter") this.emo(a, "fear", 0.3 + a.info.temperament.anxiety * 0.4);
    const w = s.living().find((a) => a.info.job === "woodcutter");
    this.chron("event", `Wölfe im Wald! ${w ? `${this.name(w)} hat ein Rudel am Waldrand gesehen.` : "Ein Rudel streift am Waldrand umher."} Niemand geht mehr gern allein Holz holen.`, w ? [w.info.id] : [], true);
    this.ask({ kind: "wolf_hunt", prio: 4 });
  }
  private dailyWolves() {
    if (this.wolvesUntil <= this.T()) return;
    const s = this.s;
    if (this.wolvesUntil - this.T() < MINUTES_PER_DAY) {
      this.wolvesUntil = 0;
      this.tell("woelfe_weg", 5, "event", "Die Wölfe sind weitergezogen. Im Wald ist es wieder still.", [], true);
      return;
    }
    if (!this.r.chance(0.16 * (this.rules.built.includes("palisade") ? 0.4 : 1))) return;
    const exposed = s.living().filter((a) => ["woodcutter", "scholar"].includes(a.info.job) || (a.info.temperament.curiosity > 0.7 && this.s.age(a) >= 12));
    if (exposed.length && this.r.chance(0.5)) {
      const v = this.r.pick(exposed);
      this.injured[v.info.id] = this.T() + this.r.int(4, 9) * MINUTES_PER_DAY;
      this.emo(v, "fear", 0.95); v.mood = Math.max(-1, v.mood - 0.4);
      this.s.remember(v, "Ein Wolf hat mich im Wald angefallen.");
      this.count("wolf_attacks");
      this.tell(`wolfsangriff:${v.info.id}`, 5, "event", `Ein Wolf hat ${this.name(v)} im Wald angefallen! ${this.er(v) === "sie" ? "Sie" : "Er"} konnte sich verletzt ins Dorf retten.`, [v.info.id], true);
    } else {
      const loss = Math.round(Math.min(60, s.food * 0.01));
      s.food -= loss;
      this.tell("schafe", 6, "event", "In der Nacht haben die Wölfe Schafe gerissen.", [], false, 0);
    }
    if (!this.agenda.some((q) => q.kind === "wolf_hunt") && this.r.chance(0.3)) this.ask({ kind: "wolf_hunt", prio: 4 });
  }
  private huntStart() {
    const s = this.s;
    let pros: Agent[] = [];
    try { pros = this.s.life?.hunters?.() ?? []; } catch { /* Leben missing */ }
    const skill = (a: Agent) => (pros.includes(a) ? 2 : 0) + (a.info.job === "woodcutter" ? 1 : 0);
    if (this.wolvesUntil <= this.T()) return;
    const hunters = this.adults(16).filter((a) => !this.injured[a.info.id] && a.info.job !== "priest")
      .sort((a, b) => skill(b) - skill(a) || a.info.temperament.anxiety - b.info.temperament.anxiety).slice(0, this.r.int(4, 7));
    if (!hunters.length) return;
    this.gather(hunters, s.tiles.forest, "exploring", 420, "zieht mit Spießen in den Wald", "jagt die Wölfe", "hunt");
    this.tell("wolfsjagd", 3, "event", `Wolfsjagd: ${hunters.map((a) => this.first(a)).join(", ")} ziehen mit Spießen und Fackeln in den Wald.`, hunters.map((a) => a.info.id), true);
    this.timer({ at: this.T() + 480, kind: "hunt_end", s: hunters.map((a) => a.info.id).join(",") });
  }
  private huntEnd(ids: string) {
    const hunters = ids.split(",").map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    if (!hunters.length) return;
    this.count("hunts");
    let pros = 0;
    try { pros = hunters.filter((h) => this.s.life?.hunters?.().includes(h)).length; } catch { /* Leben missing */ }
    let spears = 0; try { spears = (this.s as unknown as { smithy?: { huntBonus?: (n: number) => number } }).smithy?.huntBonus?.(hunters.length) ?? 0; } catch { /* [Schmiede] missing */ }
    if (this.r.chance(Math.min(0.95, 0.5 + 0.06 * hunters.length + 0.1 * pros + spears))) { // [Schmiede] Spieße from the village smithy
      this.wolvesUntil = 0;
      const hero = [...hunters].sort((a, b) => a.info.temperament.anxiety - b.info.temperament.anxiety)[0]!;
      this.addRep(hero, 0.2);
      for (const h of hunters) { this.emo(h, "joy", 0.8); this.addRep(h, 0.05); for (const o of hunters) if (o !== h) this.addRel(h, o, 0.1); }
      this.chron("festival", `Die Wolfsjagd war erfolgreich! ${this.name(hero)} hat den Leitwolf erlegt. Das Dorf feiert seine Jäger.`, [hero.info.id, ...hunters.map((a) => a.info.id)], true);
    } else {
      const v = this.r.pick(hunters);
      this.injured[v.info.id] = this.T() + this.r.int(5, 10) * MINUTES_PER_DAY;
      this.emo(v, "fear", 0.8);
      for (const h of hunters) this.emo(h, "sadness", 0.5);
      this.chron("event", `Die Wolfsjagd ist gescheitert. ${this.name(v)} wurde gebissen, die Wölfe sind noch da.`, hunters.map((a) => a.info.id), true);
    }
  }

  private flood() {
    const s = this.s;
    const bridge = this.rules.built.includes("bruecke") ? 0.5 : 1;
    const loss = Math.round(s.food * 0.2 * bridge);
    s.food -= loss;
    this.millBrokenUntil = this.T() + this.r.int(15, 30) * MINUTES_PER_DAY * bridge;
    this.count("floods");
    for (const a of s.living()) {
      if (a.info.job === "farmer") { a.coins = Math.max(0, a.coins - Math.floor(a.coins * 0.05)); this.emo(a, "sadness", 0.7); }
      else if (a.info.job === "miller") { this.emo(a, "grief", 0.7); this.s.remember(a, "Das Hochwasser hat das Mühlrad zerschlagen."); }
      else this.emo(a, "fear", 0.3 + a.info.temperament.anxiety * 0.4);
    }
    const helpers = this.r.shuffle(this.adults(14)).slice(0, 14);
    this.gather(helpers, s.tiles.river, "working", 180, "eilt zum Fluss", "schaufelt Schlamm und stapelt Sandsäcke", "flood");
    let repair = "";
    if (s.treasury >= 60) { s.treasury -= 60; this.millBrokenUntil = this.T() + 6 * MINUTES_PER_DAY; repair = " Die Gemeinschaftskasse zahlt 60 Taler für das neue Mühlrad."; }
    this.chron("event", `Hochwasser! Der Fluss ist über die Ufer getreten, Felder sind verschlammt, das Mühlrad ist zerschlagen. ${loss} Vorräte sind verdorben.${repair}`, [], true);
    this.hardship();
  }

  private traders() {
    const s = this.s;
    const buyers = this.adults(16).filter((a) => a.coins > 25 && this.r.chance(0.55));
    let total = 0;
    for (const a of buyers) {
      const spend = Math.min(Math.round(a.coins * 0.12), this.r.int(5, 40));
      a.coins -= spend; total += spend;
      const g = this.r.pick(GOODS);
      this.emo(a, "joy", 0.5);
      this.s.remember(a, `Habe beim Händlerzug ${g} gekauft (${spend} Taler).`);
      if (a.info.temperament.curiosity > 0.5) { a.beliefs.Neues = clamp(a.beliefs.Neues! + 0.03, -1, 1); a.beliefs.Fremde = clamp(a.beliefs.Fremde! + 0.03, -1, 1); }
    }
    for (const m of s.living().filter((a) => a.info.job === "merchant")) { m.coins += total * 0.1; this.emo(m, "joy", 0.6); }
    this.count("traders_spent", total);
    const market = this.byKind("market");
    this.gather(buyers, market ? s.neighbourTiles(market.door, 3) : s.tiles.plaza, "trading", 90, "eilt zu den Händlern", "feilscht mit den fremden Händlern", "traders");
    const news = this.r.pick(OUTSIDE_NEWS);
    this.chron("arrival", `Ein Händlerzug macht auf dem Dorfplatz Halt: Tuch, Salz, Gewürze und Werkzeug. ${buyers.length} Leute kaufen für zusammen ${total} Taler ein. Die Händler erzählen, ${news}.`, buyers.slice(0, 4).map((a) => a.info.id), false, 12);
    for (const a of buyers) this.s.learn(a, s.chronicle[s.chronicle.length - 1]!.id);
    this.timer({ at: this.atHour(10, 1), kind: "traders_day2" });
  }
  private tradersDay2() {
    const rich = this.adults(16).sort((a, b) => b.coins - a.coins)[0];
    const poor = this.adults(16).filter((a) => a.coins < 10);
    if (rich && poor.length && this.r.chance(0.6)) {
      const p = this.r.pick(poor);
      this.addRel(p, rich, -0.08);
      this.s.story(`neid:${p.info.id}`, 30, "misc", `${this.name(p)} sieht neidisch zu, wie ${this.name(rich)} den Händlern noch mehr abkauft.`, [p.info.id, rich.info.id]);
    }
    this.s.story("haendler", 1, "arrival", "Der Händlerzug zieht weiter. Im Gasthaus wird noch lange über die Neuigkeiten aus der Fremde geredet.", []);
  }

  private taxCollector() {
    const s = this.s;
    if (s.geld?.godTax()) return; // [Geld] the tax collector is the envoy of the liege lord now
    this.count("tax_collectors");
    const payers = this.adults(16).filter((a) => a.coins > 5);
    if (this.rules.refuseTax && !this.lordAngry) {
      const brave = payers.sort((a, b) => a.beliefs.Obrigkeit! - b.beliefs.Obrigkeit!)[0];
      if (this.r.chance(0.5)) {
        this.lordAngry = true;
        for (const a of payers) { this.emo(a, a.beliefs.Obrigkeit! < 0 ? "joy" : "fear", 0.6); a.beliefs.Obrigkeit = clamp(a.beliefs.Obrigkeit! - 0.04, -1, 1); }
        if (brave) this.addRep(brave, 0.15);
        this.chron("event", `Der Steuereintreiber des Grundherrn kommt – doch das Dorf verweigert, wie im Rat beschlossen, die Abgabe. ${brave ? `${this.name(brave)} weist ihn vom Dorfplatz.` : ""} Er reitet mit leeren Händen und finsterer Miene davon.`, brave ? [brave.info.id] : [], true);
        return;
      }
    }
    const rate = this.lordAngry ? 0.15 : 0.06;
    let total = 0;
    for (const a of payers) {
      const pay = Math.min(Math.round(a.coins * rate), this.lordAngry ? 120 : 60);
      a.coins -= pay; total += pay;
      a.beliefs.Obrigkeit = clamp(a.beliefs.Obrigkeit! - 0.02 - (pay > 20 ? 0.03 : 0), -1, 1);
      if (a.coins < 15) { this.emo(a, "anger", 0.6); a.needs.faith = clamp(a.needs.faith + 0.05); }
    }
    const fromKasse = Math.floor(s.treasury * (this.lordAngry ? 0.3 : 0.1));
    s.treasury -= fromKasse; total += fromKasse;
    this.count("tax_out", total);
    const angry = payers.sort((a, b) => (a.beliefs.Obrigkeit! - a.info.temperament.stubbornness) - (b.beliefs.Obrigkeit! - b.info.temperament.stubbornness))[0];
    if (angry) this.emo(angry, "anger", 0.8);
    this.chron("event", `${this.lordAngry ? "Der Grundherr schickt den Steuereintreiber mit bewaffneten Knechten – zur Strafe für die Verweigerung wird doppelt eingetrieben" : "Der Steuereintreiber des Grundherrn ist da"}: ${total} Taler verlassen das Dorf.${angry ? ` ${this.name(angry)} verflucht laut die Herren.` : ""}`, angry ? [angry.info.id] : [], true);
    this.lordAngry = false;
    if (this.r.chance(0.5)) this.ask({ kind: "refuse_tax", prio: 1 });
  }

  private preacherArrives() {
    const s = this.s;
    if (this.preacher) return;
    const tav = this.byKind("tavern");
    if (!tav) return;
    const pr = this.priest();
    const t = s.randTemperament(); t.stubbornness = clamp(t.stubbornness + 0.3, 0, 0.98); t.sociability = clamp(t.sociability + 0.3, 0, 0.98);
    const p = s.createAgent({ surname: this.r.pick(STRANGER_SURNAMES), sex: "m", age: this.r.int(28, 55), job: "scholar", homeId: tav.id, temperament: t });
    p.info.look.shirt = "#4a3b2a";
    this.uniqueName(p);
    // doctrine: against the priest on two points
    const opts: [Belief, number, string][] = [
      ["Glaube", pr && pr.beliefs.Glaube! > 0.6 ? -0.2 : 0.9, pr && pr.beliefs.Glaube! > 0.6 ? "Gott wohne nicht in Kirchen aus Stein, sondern im Herzen jedes Einzelnen" : "das Ende der Zeiten sei nah und nur strenger Glaube rette"],
      ["Teilen", 0.95, "Reichtum sei Sünde und alles Gut gehöre allen"],
      ["Obrigkeit", -0.85, "kein Herr und kein Pfarrer stehe zwischen Gott und den Menschen"],
      ["Neues", pr && pr.beliefs.Neues! > 0.2 ? -0.8 : 0.8, pr && pr.beliefs.Neues! > 0.2 ? "alles Neue sei Teufelswerk" : "die Welt sei voller Wunder, die man erforschen dürfe"],
      ["Fremde", 0.85, "alle Menschen seien Brüder und Schwestern"],
    ];
    const doct = this.r.shuffle(opts).slice(0, 2);
    for (const [b, v] of doct) p.beliefs[b] = v;
    p.core = { ...p.beliefs };
    p.inside = undefined;
    const edge = this.r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    p.x = edge.x + 0.5; p.y = edge.y + 0.5;
    s.outbox.push({ type: "agentAdded", agent: p.info });
    this.preacher = { id: p.info.id, until: this.T() + this.r.int(3, 5) * MINUTES_PER_DAY };
    this.gather([p], s.tiles.plaza, "talking", 240, "kommt als Wanderprediger die Straße herauf", "predigt auf dem Dorfplatz", "preach");
    this.count("preachers");
    this.chron("arrival", `Ein Wanderprediger ist gekommen: ${this.name(p)}. Auf dem Dorfplatz verkündet er, ${doct.map((d) => d[2]).join(", und ")}.${pr ? ` Pfarrer ${this.name(pr)} ist empört.` : ""}`, [p.info.id, ...(pr ? [pr.info.id] : [])], true);
    if (pr) { this.emo(pr, "anger", 0.7); this.onDispute(pr, p, 1.5, " über die rechte Lehre"); }
    this.timer({ at: this.atHour(11, 1), kind: "preach" });
    this.timer({ at: this.preacher.until, kind: "preacher_leave" });
  }
  private preach() {
    const s = this.s;
    const p = this.ag(this.preacher?.id);
    if (!p || !this.preacher) return;
    const listeners = this.r.shuffle(this.adults(14).filter((a) => a !== p && a.info.job !== "priest"))
      .sort((a, b) => (b.info.temperament.curiosity - b.beliefs.Glaube! * 0.3 - b.mood * 0.3) - (a.info.temperament.curiosity - a.beliefs.Glaube! * 0.3 - a.mood * 0.3)).slice(0, this.r.int(4, 8));
    this.gather([p], s.tiles.plaza, "talking", 240, "geht predigen", "predigt auf dem Dorfplatz", "preach");
    this.gather(listeners, s.tiles.plaza, "idle", 90, "will den Wanderprediger hören", "lauscht dem Wanderprediger", "preach");
    let moved: Agent | undefined, best = 0;
    for (const a of listeners) {
      const k = 0.08 * (1 - a.info.temperament.stubbornness * 0.7) * (a.beliefs.Glaube! > 0.6 ? 0.5 : 1);
      let sum = 0;
      for (const b of BELIEFS) {
        if (Math.abs(p.core[b]!) < 0.7) continue; // only the preached points (strong values)
        const d = (p.beliefs[b]! - a.beliefs[b]!) * k;
        a.beliefs[b] = clamp(a.beliefs[b]! + d, -1, 1);
        a.core[b] = clamp(a.core[b]! + d * 0.3, -1, 1);
        sum += Math.abs(d);
      }
      if (sum > best) { best = sum; moved = a; }
    }
    if (moved && best > 0.05) s.story(`prediger:${moved.info.id}`, 30, "misc", `${this.name(moved)} ist von den Reden des Wanderpredigers ${this.name(p)} tief ergriffen.`, [moved.info.id, p.info.id]);
    const faithful = listeners.filter((a) => a.beliefs.Glaube! > 0.5 && a.info.temperament.stubbornness > 0.5);
    if (faithful.length) { const f = this.r.pick(faithful); this.onDispute(f, p, 1, " über die Predigten"); s.story(`predigtstreit:${f.info.id}`, 20, "conflict", `${this.name(f)} widerspricht dem Wanderprediger lautstark.`, [f.info.id, p.info.id]); }
    if (this.preacher.until - this.T() > MINUTES_PER_DAY) this.timer({ at: this.atHour(11, 1), kind: "preach" });
  }
  private preacherLeave() {
    const p = this.ag(this.preacher?.id);
    this.preacher = undefined;
    if (p) this.depart(p, "weitergezogen", `Der Wanderprediger ${this.name(p)} zieht weiter. Seine Worte bleiben im Dorf zurück.`, "misc");
  }

  /** avoid two living people with the same full name (newcomers draw from a small surname list) */
  private uniqueName(p: Agent) {
    const taken = (n: string) => this.s.living().some((x) => x !== p && x.info.name === n);
    const sur = p.info.name.split(" ").slice(1).join(" ");
    for (let i = 0; i < 12 && taken(p.info.name); i++) p.info.name = `${this.r.pick(p.info.sex === "f" ? FEMALE : MALE)} ${i < 6 ? sur : this.r.pick(STRANGER_SURNAMES)}`;
  }

  /** an agent leaves the village for good (banished, passing through). Not a death. */
  depart(a: Agent, cause: string, text: string, kind: ChronicleEntry["kind"] = "misc") {
    const s = this.s;
    if (!a.alive) return;
    if (a.convId !== undefined) s.endConv(a.convId);
    this.chron(kind, text, [a.info.id], true);
    a.alive = false; a.deathAbs = this.T(); a.cause = cause; a.task = undefined; a.say = undefined;
    const home = s.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    for (const k of Object.keys(this.feuds)) if (k.split("+").includes(a.info.id)) delete this.feuds[k];
    if (a.spouse) { const sp = s.agents.get(a.spouse); if (sp?.alive) { this.emo(sp, "grief", 0.8); s.remember(sp, `${this.name(a)} musste das Dorf verlassen.`); } }
    s.outbox.push({ type: "agentDied", id: a.info.id, cause });
    this.count("departs");
  }

  private missingChild() {
    const s = this.s;
    const kids = s.living().filter((a) => a.info.job === "child" && this.s.age(a) >= 4 && this.s.age(a) <= 12);
    if (!kids.length || this.missing) return;
    const c = this.r.pick(kids);
    const parents = c.info.parents.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    this.missing = { child: c.info.id, since: this.T(), nights: 0 };
    this.count("missing");
    const far = s.tiles.forest.length ? s.tiles.forest : s.tiles.river;
    this.gather([c], far, "idle", 1200, "läuft einem Schmetterling hinterher", "hat sich im Wald verirrt und weint", "lost");
    for (const p of parents) { this.emo(p, "fear", 1); p.needs.faith = clamp(p.needs.faith + 0.2); }
    const volunteers = this.adults(15).filter((a) => !parents.includes(a) && !this.injured[a.info.id])
      .map((a) => ({ a, w: a.info.temperament.sociability + a.info.conscience + parents.reduce((m, p) => Math.max(m, a.rel[p.info.id] ?? 0), 0) + this.r.range(-0.3, 0.3) }))
      .sort((x, y) => y.w - x.w).slice(0, this.r.int(4, 8)).map((x) => x.a);
    const searchers = [...parents.filter((p) => this.s.age(p) >= 15), ...volunteers];
    this.gather(searchers, [...s.tiles.forest, ...s.tiles.river], "exploring", 200, `sucht nach ${this.first(c)}`, `ruft im Wald nach ${this.first(c)}`, "search");
    this.chron("event", `Aufregung im Dorf: ${this.name(c)} ist vom Spielen nicht heimgekehrt! ${searchers.length} Leute suchen Wald und Flussufer ab.`, [c.info.id, ...parents.map((p) => p.info.id)], true);
    this.timer({ at: this.T() + 220, kind: "search_end", s: searchers.map((a) => a.info.id).join(",") });
  }
  private searchEnd() {
    const s = this.s, m = this.missing;
    if (!m) return;
    const c = this.ag(m.child);
    if (!c) { this.missing = undefined; return; }
    const parents = c.info.parents.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    const searchers = this.adults(15).filter((a) => !parents.includes(a)).sort((a, b) => b.info.temperament.curiosity - a.info.temperament.curiosity);
    const wolves = this.wolvesUntil > this.T();
    const pFound = m.nights === 0 ? 0.85 : 0.8;
    if (this.r.chance(pFound)) {
      this.missing = undefined;
      const finder = this.r.chance(0.6) && searchers.length ? this.r.pick(searchers.slice(0, 6)) : parents[0] ?? searchers[0];
      const home = s.bById.get(c.info.homeId);
      if (home) { const { inside } = s.taskHelpers(c); s.assign(c, inside(home, "idle", 120, "wird nach Hause gebracht", "wird von der Familie umarmt", { kind: "home" })); }
      this.emo(c, "joy", 0.7);
      for (const p of parents) { this.emo(p, "joy", 1); p.needs.faith = clamp(p.needs.faith - 0.2); if (finder && finder !== p) { this.addRel(p, finder, 0.35); this.addRel(finder, p, 0.1); } }
      if (finder) { this.addRep(finder, 0.15); this.s.remember(finder, `Habe ${this.name(c)} im Wald gefunden.`); }
      this.count("found");
      this.chron("festival", `Erleichterung: ${finder ? `${this.name(finder)} hat` : "Man hat"} ${this.name(c)} ${m.nights ? "nach einer bangen Nacht " : ""}${this.r.pick(["frierend am Bach", "schlafend unter einer Tanne", "verängstigt in einer Erdhöhle", "zerkratzt im Brombeergestrüpp"])} gefunden. Das Kind ist wohlauf.`, [c.info.id, ...(finder ? [finder.info.id] : []), ...parents.map((p) => p.info.id)], true);
      return;
    }
    if (m.nights === 0 && (!wolves || this.r.chance(0.6))) {
      m.nights = 1;
      this.tell(`suchnacht:${c.info.id}`, 5, "event", `Die Nacht bricht herein, und ${this.name(c)} ist noch immer nicht gefunden. Im Dorf brennen die Fackeln, ${parents.length ? `${parents.map((p) => this.first(p)).join(" und ")} finden keinen Schlaf` : "niemand findet Schlaf"}.`, [c.info.id], true);
      this.timer({ at: this.atHour(10, 1), kind: "search_end" });
      for (const p of parents) this.emo(p, "fear", 1);
      return;
    }
    // the worst outcome (rare)
    this.missing = undefined;
    this.count("child_lost");
    s.die(c, wolves ? "von Wölfen gerissen" : "im Fluss ertrunken");
    this.hardship();
  }

  // ================================================================== priest
  private dailyPriest(d: number) {
    const s = this.s;
    const pr = this.priest();
    if (!pr) {
      this.noPriestDays++;
      if (!this.priestComing || this.noPriestDays > 8) { this.priestComing = false; this.priestVacancy(); }
    } else {
      this.noPriestDays = 0;
      // the old priest retires (before the general retirement at 66)
      if (s.age(pr) > 62 && !this.priestComing && this.r.chance(1 / 45)) {
        this.priestComing = true;
        this.chron("event", `Pfarrer ${this.name(pr)} ist alt geworden und bittet den Bischof um einen Nachfolger.`, [pr.info.id]);
        this.timer({ at: this.T() + this.r.range(4, 10) * MINUTES_PER_DAY, kind: "priest_arrive", s: "alter" });
      }
      // scandal → the Dorfrat may want him gone
      if (this.repOf(pr) < -0.35 && !this.agenda.some((q) => q.kind === "depose_priest") && this.r.chance(0.1)) this.ask({ kind: "depose_priest", subject: pr.info.id, prio: 4 });
    }
    // Sunday sermons (evaluated Monday night): churchgoers drift towards the priest's doctrine, old faithful resist
    if (pr && d % 7 === 0) this.sermons(pr, d);
  }

  private sermons(pr: Agent, d: number) {
    const s = this.s;
    const newish = d - this.priestSince < DAYS_PER_YEAR * 1.5;
    let grumbler: Agent | undefined, gMax = 0;
    for (const a of s.living()) {
      if (a === pr || s.age(a) < 10) continue;
      if (!this.r.chance(0.2 + 0.6 * (a.beliefs.Glaube! + 1) / 2)) continue;
      const old = s.age(a) > 45 && newish;
      let dist = 0;
      for (const b of BELIEFS) dist += Math.abs(pr.beliefs[b]! - a.core[b]!);
      const resist = old ? 0.3 : 1;
      const k = 0.025 * (1 - a.info.temperament.stubbornness * 0.6) * resist;
      for (const b of BELIEFS) {
        a.beliefs[b] = clamp(a.beliefs[b]! + (pr.beliefs[b]! - a.beliefs[b]!) * k, -1, 1);
        if (s.age(a) < 25) a.core[b] = clamp(a.core[b]! + (pr.beliefs[b]! - a.core[b]!) * k * 0.3, -1, 1);
      }
      if (old && dist > gMax && a.beliefs.Glaube! > 0.3) { gMax = dist; grumbler = a; }
    }
    if (grumbler && gMax > 2 && this.r.chance(0.5)) {
      this.emo(grumbler, "anger", 0.4);
      s.story(`murren:${grumbler.info.id}`, 30, "conflict", `${this.name(grumbler)} murrt nach der Predigt: Unter dem alten Pfarrer habe man so etwas nicht gehört.`, [grumbler.info.id, pr.info.id]);
    }
  }

  newPriest(reason: string) {
    const s = this.s;
    this.priestComing = false;
    const church = this.byKind("church");
    if (!church) return;
    const old = s.living().filter((a) => a.info.job === "priest");
    for (const o of old) {
      if (s.age(o) >= 55) s.setJob(o, "elder"); else s.setJob(o, "farmer");
      s.remember(o, "Ein neuer Pfarrer hat meine Gemeinde übernommen.");
      this.emo(o, "sadness", 0.6);
    }
    const t = s.randTemperament();
    t.stubbornness = clamp(t.stubbornness + 0.25, 0, 0.98);
    const homeId = old[0]?.info.homeId ?? s.buildings.filter((b) => b.kind === "house").sort((a, b) => Math.hypot(a.x - church.x, a.y - church.y) - Math.hypot(b.x - church.x, b.y - church.y))[0]?.id ?? church.id;
    const p = s.createAgent({ surname: this.r.pick(STRANGER_SURNAMES), sex: "m", age: this.r.int(28, 48), job: "priest", homeId, temperament: t });
    const doct = this.r.pick(DOCTRINES.filter((x) => x.id !== this.lastDoctrine));
    this.lastDoctrine = doct.id;
    for (const b of BELIEFS) p.beliefs[b] = clamp((doct.b[b] ?? p.beliefs[b]! * 0.5) + this.r.gauss() * 0.08, -1, 1);
    p.info.conscience = clamp(p.info.conscience + 0.15, 0, 0.98);
    this.uniqueName(p);
    p.core = { ...p.beliefs };
    p.inside = undefined;
    p.x = s.tiles.westEdge.x + 0.5; p.y = s.tiles.westEdge.y + 0.5;
    s.outbox.push({ type: "agentAdded", agent: p.info });
    s.assign(p, { kind: "arrive", activity: "praying", duration: 120, intentWalk: "kommt als neuer Pfarrer ins Dorf", intentDo: "nimmt die Kirche in Besitz", dest: church.door, enter: church.id });
    this.priestSince = this.day();
    this.rep[p.info.id] = 0.2;
    const why = reason === "alter" && old[0] ? ` ${this.name(old[0])} geht in den Ruhestand.` : reason === "abgesetzt" && old[0] ? ` ${this.name(old[0])} wurde vom Dorfrat abgesetzt.` : reason === "vakant" ? " Die Gemeinde war ohne Hirten." : old[0] ? ` ${this.name(old[0])} tritt ab.` : "";
    this.count("new_priests");
    this.chron("arrival", `Ein neuer Pfarrer ist da: ${this.name(p)}. Er ${doct.label}.${why}`, [p.info.id, ...old.map((o) => o.info.id)], true);
  }

  // ================================================================== Dorfrat
  private ask(q: Question) {
    if (this.agenda.some((x) => x.kind === q.kind && x.subject === q.subject && x.ext === q.ext)) return;
    this.agenda.push(q);
    this.agenda.sort((a, b) => b.prio - a.prio);
    if (this.agenda.length > 5) this.agenda.length = 5;
  }

  private seasonalQuestion(): Question | undefined {
    const s = this.s;
    const poor = this.adults(16).filter((a) => a.coins < 6).length;
    const recent = this.councils.slice(-3).map((c) => c.kind);
    const cands: [Question, number][] = [];
    const building = this.rules.projects.length > 0;
    for (const [id, p] of Object.entries(PROJECTS)) {
      if (this.rules.built.includes(id) || building) continue;
      const need = id === "palisade" ? (this.history.some((h) => h.ev === "wolves") ? 2 : 0.6) : id === "kornspeicher" ? 1.5 : id === "bruecke" ? (this.history.some((h) => h.ev === "flood") ? 2 : 1) : 1.2;
      if (s.treasury >= p.cost) cands.push([{ kind: "project", project: id, prio: 2 }, 2 * need]);
    }
    const ti = TAX_STEPS.indexOf(this.rules.tax);
    if (ti < TAX_STEPS.length - 1) cands.push([{ kind: "tax", dir: 1, prio: 1 }, s.treasury < 150 ? 1.5 : 0.4]);
    if (ti > 0) cands.push([{ kind: "tax", dir: -1, prio: 1 }, s.treasury > 1500 ? 2 : 0.4]);
    if (!this.rules.poorRelief && poor >= 2) cands.push([{ kind: "poor_relief", prio: 2 }, 1 + poor * 0.3]);
    if (this.rules.poorRelief && s.treasury < 40) cands.push([{ kind: "poor_relief", prio: 1 }, 1]);
    cands.push([{ kind: "strangers", prio: 1 }, 0.5]);
    const pool = cands.filter(([q]) => !recent.includes(q.kind));
    const list = pool.length ? pool : cands;
    return list.length ? this.r.weighted(list, (c) => c[1])[0] : undefined;
  }

  private dailyCouncil(d: number) {
    const dayInSeason = d % 90;
    if (dayInSeason === 5) { const q = this.seasonalQuestion(); if (q) this.ask(q); }
    if (dayInSeason === 50 && this.councils.filter((c) => c.day >= d - dayInSeason).length < 2) { const q = this.seasonalQuestion(); if (q) this.ask(q); }
    this.agenda = this.agenda.filter((q) => !q.subject || this.ag(q.subject));
    if (!this.agenda.length || this.councilBusy || d - this.lastCouncilDay < 6) return;
    const seasonStart = d - dayInSeason;
    const thisSeason = this.councils.filter((c) => c.day >= seasonStart).length;
    if (thisSeason >= 3 && this.agenda[0]!.prio < 4) { this.agenda = this.agenda.filter((q) => q.prio >= 4); return; }
    this.lastCouncilDay = d;
    this.timer({ at: this.atHour(18), kind: "council" });
  }

  private qText(q: Question): { title: string; yes: string; no: string; lage: string } {
    const s = this.s;
    const sub = this.ag(q.subject);
    const pct = (v: number) => `${(v * 100).toLocaleString("de-DE")} %`;
    switch (q.kind) {
      case "tax": {
        const ti = TAX_STEPS.indexOf(this.rules.tax), nv = TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, ti + (q.dir ?? 1)))]!;
        return { title: `Soll die Wochenabgabe an die Gemeinschaftskasse von ${pct(this.rules.tax)} auf ${pct(nv)} ${(q.dir ?? 1) > 0 ? "steigen" : "sinken"}?`, yes: `Die Abgabe ${(q.dir ?? 1) > 0 ? "steigt" : "sinkt"} auf ${pct(nv)} pro Woche`, no: `Die Abgabe bleibt bei ${pct(this.rules.tax)}`, lage: `In der Gemeinschaftskasse liegen ${Math.round(s.treasury)} Taler.` };
      }
      case "poor_relief": return this.rules.poorRelief
        ? { title: "Soll die wöchentliche Armenhilfe eingestellt werden?", yes: "Die Armenhilfe wird eingestellt", no: "Die Armenhilfe bleibt", lage: `Die Kasse ist fast leer (${Math.round(s.treasury)} Taler).` }
        : { title: "Soll die Gemeinschaftskasse jede Woche den Ärmsten Brot und ein paar Taler geben?", yes: "Ab jetzt gibt es Armenhilfe aus der Kasse", no: "Keine Armenhilfe – jeder sorgt für sich", lage: `Einige im Dorf haben kaum einen Taler. In der Kasse liegen ${Math.round(s.treasury)} Taler.` };
      case "strangers": return this.rules.strangers
        ? { title: "Sollen Fremde sich künftig nicht mehr im Dorf niederlassen dürfen?", yes: "Fremde werden künftig abgewiesen", no: "Fremde dürfen weiterhin bleiben", lage: "Manche fürchten die Fremden, andere brauchen Hände für die Arbeit." }
        : { title: "Sollen Fremde sich wieder im Dorf niederlassen dürfen?", yes: "Fremde dürfen wieder bleiben", no: "Fremde bleiben ausgesperrt", lage: "Das Dorf ist klein, es fehlen Hände – doch Fremde bringen fremde Sitten." };
      case "stranger_stay": return { title: `Darf ${sub ? this.name(sub) : "der Fremde"} im Dorf bleiben?`, yes: `${sub ? this.name(sub) : "Der Fremde"} darf bleiben`, no: `${sub ? this.name(sub) : "Der Fremde"} muss weiterziehen`, lage: sub ? `${this.name(sub)} (${JOB_DE[sub.info.job]}) ist neu angekommen und möchte sich niederlassen.` : "" };
      case "banish": if (q.arg === "fehde") return { title: `Soll ${sub ? this.name(sub) : "der Streithahn"} wegen ständiger Fehden aus dem Dorf verbannt werden?`, yes: `${sub ? this.name(sub) : "Der Streithahn"} muss gehen`, no: `${sub ? this.name(sub) : "Der Streithahn"} bekommt eine letzte Chance`, lage: sub ? `${this.name(sub)} stand schon ${this.conv[sub.info.id]?.n ?? 3}-mal wegen Fehden vor dem Dorfgericht.` : "" };
        return { title: `Soll ${sub ? this.name(sub) : "der Dieb"} wegen wiederholten Diebstahls verbannt werden?`, yes: `${sub ? this.name(sub) : "Der Dieb"} wird verbannt`, no: `${sub ? this.name(sub) : "Der Dieb"} bekommt noch eine Chance`, lage: sub ? `${this.name(sub)} wurde schon ${this.record[sub.info.id] ?? 2}-mal beim Stehlen erwischt.` : "" };
      case "wolf_hunt": return { title: "Sollen die Männer und Frauen des Dorfes eine Wolfsjagd wagen?", yes: "Morgen früh wird gejagt", no: "Man wartet, bis die Wölfe weiterziehen", lage: "Wölfe streifen am Waldrand umher; eine Jagd ist gefährlich." };
      case "project": {
        const p = PROJECTS[q.project ?? "brunnen"]!;
        return { title: `Soll das Dorf aus der Gemeinschaftskasse ${p.what} (${p.cost} Taler)?`, yes: `Es wird gebaut: ${p.name}`, no: `Kein Geld für ${p.name}`, lage: `In der Gemeinschaftskasse liegen ${Math.round(s.treasury)} Taler. Nutzen: ${p.benefit}.` };
      }
      case "refuse_tax": return this.rules.refuseTax
        ? { title: "Soll das Dorf dem Grundherrn wieder brav seine Abgabe zahlen?", yes: "Man zahlt wieder", no: "Man bleibt bei der Verweigerung", lage: "Der Grundherr könnte sich rächen." }
        : { title: "Soll das Dorf dem Steuereintreiber beim nächsten Mal die Abgabe verweigern?", yes: "Beim nächsten Mal wird verweigert", no: "Man zahlt, was der Herr verlangt", lage: "Der Grundherr könnte sich mit Gewalt holen, was ihm zusteht." };
      case "ext": return this.extMotions[q.ext ?? ""]?.text(q) ?? { title: "Eine Eingabe an den Dorfrat", yes: "angenommen", no: "abgelehnt", lage: "" }; // [Figuren]
      case "depose_priest": return { title: `Soll der Bischof gebeten werden, Pfarrer ${sub ? this.name(sub) : ""} abzuberufen?`, yes: "Man bittet um einen neuen Pfarrer", no: "Der Pfarrer bleibt", lage: sub ? `Pfarrer ${this.name(sub)} ist ins Gerede gekommen.` : "" };
    }
  }

  /** how strongly agent a leans towards "yes" (-1..1) */
  private lean(a: Agent, q: Question): number {
    const b = a.beliefs, t = a.info.temperament;
    const sub = this.ag(q.subject);
    const rich = a.coins > 300 ? 1 : a.coins > 60 ? 0.4 : 0, poor = a.coins < 10 ? 1 : 0;
    switch (q.kind) {
      case "tax": return (q.dir ?? 1) * (b.Teilen! * 0.6 + b.Obrigkeit! * 0.25 - rich * 0.35 + (this.s.treasury < 100 ? 0.2 : -0.2));
      case "poor_relief": return (this.rules.poorRelief ? -1 : 1) * (b.Teilen! * 0.7 + a.info.conscience * 0.3 - 0.2 + poor * 0.6 - rich * 0.2);
      case "strangers": return (this.rules.strangers ? -1 : 1) * (b.Fremde! * 0.9 + (t.anxiety - 0.5) * -0.4);
      case "stranger_stay": return b.Fremde! * 0.7 + (sub ? (a.rel[sub.info.id] ?? 0) * 0.8 : 0) + 0.15;
      case "banish": return (sub ? -(a.rel[sub.info.id] ?? 0) * 0.9 - (sub && this.isFamily(a, sub) ? 1.5 : 0) : 0) + b.Obrigkeit! * 0.3 - b.Teilen! * 0.2 + 0.25 + (q.arg === "fehde" ? (q.by === a.info.id ? 0.6 : -0.1) : 0); // [Folgen] feud: the opponent wants them gone; banishing a brawler is harder than a thief
      case "wolf_hunt": return 0.35 - t.anxiety * 0.7 + (a.info.job === "woodcutter" ? 0.5 : 0) + (this.s.living().some((k) => k.info.parents.includes(a.info.id) && this.s.age(k) < 12) ? 0.2 : 0);
      case "project": return b.Neues! * 0.4 + b.Teilen! * 0.3 + 0.15 - rich * 0.1 + (q.project === "palisade" ? t.anxiety * 0.3 : 0);
      case "refuse_tax": return (this.rules.refuseTax ? 1 : -1) * (b.Obrigkeit! * 0.8 + t.anxiety * 0.4 - 0.2);
      case "ext": return this.extMotions[q.ext ?? ""]?.lean(a, q) ?? -0.3; // [Figuren]
      case "depose_priest": return (sub ? -(a.rel[sub.info.id] ?? 0) * 0.7 : 0) + (b.Glaube! > 0.3 ? 0.1 : 0.25) - (sub ? this.repOf(sub) : 0);
    }
  }

  private councilOpen(now = false) {
    const s = this.s;
    if (this.councilBusy) return;
    const q = this.agenda.shift();
    if (!q) return;
    if (q.subject && !this.ag(q.subject)) return;
    if (q.kind === "ext" && !this.extMotions[q.ext ?? ""]) return; // [Figuren] handler missing
    if (q.kind === "tax" && TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, TAX_STEPS.indexOf(this.rules.tax) + (q.dir ?? 1)))] === this.rules.tax) return; // [Figuren] rate already changed by a motion: nothing to vote on
    this.councilBusy = true;
    const attendees = this.adults(16).filter((a) => this.awake(a) && a.info.id !== q.subject);
    this.gather(attendees, s.tiles.plaza, "talking", 70, "geht zur Ratsversammlung", "debattiert im Dorfrat", "council");
    this.pending = q;
    this.timer({ at: this.T() + (now ? 30 : 60), kind: "council_tally" });
  }
  private pending?: Question;

  private councilTally() {
    const s = this.s;
    const q = this.pending;
    this.pending = undefined;
    if (!q) { this.councilBusy = false; return; }
    const txt = this.qText(q);
    const voters = this.adults(18).filter((a) => a.info.id !== q.subject && a.info.job !== "child");
    const votes = new Map<Agent, boolean>();
    const leans = new Map<Agent, number>();
    for (const v of voters) leans.set(v, clamp(this.lean(v, q), -1.5, 1.5));
    try { s.figures?.councilSpeech(q, txt.title, leans); } catch (e) { console.error("[drama] figures speech", e); } // [Figuren] special figures speak in the council
    const finalize = () => {
      this.councilBusy = false;
      const yes = [...votes.values()].filter(Boolean).length, no = votes.size - yes;
      const pass = yes > no;
      const leader = (side: boolean) => [...votes.entries()].filter(([, v]) => v === side).map(([a]) => a)
        .sort((a, b) => Math.abs(leans.get(b)!) * (0.5 + b.info.temperament.sociability) * (1 + this.repOf(b)) - Math.abs(leans.get(a)!) * (0.5 + a.info.temperament.sociability) * (1 + this.repOf(a)))[0];
      const ly = leader(true), ln = leader(false);
      const result = this.applyVote(q, pass);
      this.councils.push({ day: this.day(), kind: q.kind });
      if (this.councils.length > 30) this.councils.shift();
      this.count("councils");
      const camps = ly && ln ? ` Dafür warb vor allem ${this.name(ly)}, dagegen ${this.name(ln)}.` : ly ? ` Angeführt von ${this.name(ly)}.` : ln ? ` Angeführt von ${this.name(ln)}.` : "";
      this.chron("event", `Dorfrat: „${txt.title}“ – ${pass ? "angenommen" : "abgelehnt"} mit ${yes}:${no}.${camps} ${pass ? txt.yes : txt.no}.${result ? " " + result : ""}`, [ly, ln].filter((x): x is Agent => !!x).map((a) => a.info.id), true);
      for (const [a, v] of votes) {
        s.remember(a, `Im Dorfrat ${v ? "dafür" : "dagegen"} gestimmt: ${txt.title}`);
        const l = leans.get(a)!;
        if (v !== pass && Math.abs(l) > 0.6) { this.emo(a, "anger", 0.35); const other = v ? ln : ly; if (other && other !== a && this.r.chance(0.3)) this.onDispute(a, other, 0.6, " wegen des Ratsbeschlusses"); }
        else if (v === pass && Math.abs(l) > 0.6) this.emo(a, "joy", 0.35);
      }
    };
    // Jeff decides for a sample of voters (persona + question), the rest by their beliefs
    const ai = s.ai;
    const asks: Promise<void>[] = [];
    const sample = new Set(this.r.shuffle([...voters]).slice(0, 8));
    for (const v of voters) {
      const ruleP = sig(2.8 * leans.get(v)!);
      const pr = ai && sample.has(v) ? ai.askNoul(persona(s, v, q.subject && this.ag(q.subject) ? [this.ag(q.subject)!] : [], true) + `\nLage: Versammlung des Dorfrats. ${txt.lage}`, `Frage an den Dorfrat: ${txt.title} Stimmt ${this.name(v)} dafür?`, `dafür: ${txt.yes}`, `dagegen: ${txt.no}`) : null;
      if (pr) asks.push(pr.then((p) => { votes.set(v, this.r.chance(p === null ? ruleP : 0.7 * p + 0.3 * ruleP)); if (p !== null) this.count("jeff_votes"); }));
      else votes.set(v, this.r.chance(ruleP));
    }
    if (asks.length) void Promise.all(asks).then(finalize, finalize);
    else finalize();
  }

  private applyVote(q: Question, pass: boolean): string {
    const s = this.s;
    const sub = this.ag(q.subject);
    switch (q.kind) {
      case "tax": if (pass) { const ti = TAX_STEPS.indexOf(this.rules.tax); this.rules.tax = TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, (ti < 0 ? 2 : ti) + (q.dir ?? 1)))]!; } return "";
      case "poor_relief": if (pass) this.rules.poorRelief = !this.rules.poorRelief; return "";
      case "strangers": if (pass) this.rules.strangers = !this.rules.strangers; return "";
      case "stranger_stay":
        if (!pass && sub) this.timer({ at: this.T() + 600, kind: "stranger_leave", a: sub.info.id });
        if (pass && sub) { this.emo(sub, "joy", 0.8); this.addRep(sub, 0.1); }
        return "";
      case "banish":
        if (pass && sub) { this.count("banished"); this.depart(sub, "verbannt", `${this.name(sub)} wird aus dem Dorf verbannt und zieht mit einem Bündel auf dem Rücken davon.`, "conflict"); }
        else if (sub && q.arg === "fehde") { const c = this.conv[sub.info.id]; if (c) c.n = 2; this.emo(sub, "joy", 0.4); this.s.remember(sub, "Der Dorfrat hat mir eine letzte Chance gegeben. Noch ein Streit vor Gericht, und ich muss gehen.", IMP.important); }
        else if (sub) { this.record[sub.info.id] = 1; this.emo(sub, "joy", 0.5); }
        return "";
      case "wolf_hunt": if (pass && this.wolvesUntil > this.T()) this.timer({ at: this.atHour(7, 1), kind: "hunt" }); return "";
      case "project": {
        const p = PROJECTS[q.project ?? ""];
        if (pass && p && s.treasury >= p.cost) { s.treasury -= p.cost; this.rules.projects.push({ id: q.project!, progress: 0 }); this.count("projects"); return `Die Arbeit beginnt; in etwa ${p.days} Tagen soll es fertig sein.`; }
        return "";
      }
      case "refuse_tax": if (pass) this.rules.refuseTax = !this.rules.refuseTax; return "";
      case "ext": { const h = this.extMotions[q.ext ?? ""]; return h ? h.apply(q, pass) : ""; } // [Figuren]
      case "depose_priest": if (pass && sub) { this.priestComing = true; this.timer({ at: this.T() + 5 * MINUTES_PER_DAY, kind: "priest_arrive", s: "abgesetzt" }); } return "";
    }
  }

  // ================================================================== client view
  view(): VillageView {
    const s = this.s;
    const T = this.T();
    if (this.viewCache && T - this.viewAt < 30) return this.viewCache;
    this.viewAt = T;
    const burning: string[] = [], charred: string[] = [];
    for (const [id, b] of Object.entries(this.burned)) (T - b.since < 150 ? burning : charred).push(id);
    let wolves: { x: number; y: number }[] | undefined;
    if (this.wolvesUntil > T && s.tiles.forest.length) {
      // a small pack at the forest edge, re-placed every day (deterministic per day)
      const f = s.tiles.forest;
      const base = f[(this.day() * 7919) % f.length]!;
      wolves = [0, 1, 2].map((i) => ({ x: base.x + 0.5 + ((i * 37) % 5 - 2) * 0.4, y: base.y + 0.5 + ((i * 53) % 5 - 2) * 0.4 }));
    }
    const pr = this.priest();
    this.viewCache = {
      treasury: Math.round(s.treasury), tax: this.rules.tax, strangers: this.rules.strangers, poorRelief: this.rules.poorRelief, refuseTax: this.rules.refuseTax,
      projects: this.rules.projects.map((p) => ({ name: PROJECTS[p.id]?.name ?? p.id, progress: r2(p.progress) })),
      built: this.rules.built.map((id) => PROJECTS[id]?.name ?? id),
      tension: r2(this.tension),
      ...(this.cometUntil > T ? { comet: true } : {}),
      feuds: Object.values(this.feuds).filter((f) => f.st >= 2).length,
      councils: this.councils.slice(-1).map((c) => c.kind)[0],
      priest: pr ? pr.info.name : undefined,
      burning: burning.length ? burning : undefined, charred: charred.length ? charred : undefined,
      wolves,
    };
    return this.viewCache;
  }
}

