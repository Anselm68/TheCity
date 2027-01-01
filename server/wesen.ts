// TheCity — [Wesen] "Das Wesen": a higher being without body or figure, visible only through its effects.
//   • It has no morality of its own: it mirrors and amplifies what the village wishes for.
//   • Emergence: a curious, pious or grieving villager "senses something" at the forest edge; the belief
//     (`glaube` 0..1 per villager) spreads by gossip (sim.hear). When enough believe, the Dorfrat votes
//     (Jeff votes via drama.ts ext motions) to build an altar at a hill / forest edge outside the centre.
//   • The altar is a real building (kind "altar") built from real goods (stone, wood, boards) and the work
//     of believers; tiers Steinhaufen → Schrein → Altar → Tempel as worship grows (the Tempel needs a vote).
//   • Worship: believers visit the altar, pray, light candles and bring offerings (real goods or coins).
//     Jeff decides per visit WHAT they wish for (personality, needs, feuds, grief, envy; rules as fallback).
//     Bartimäus may whisper dark wishes, Raffael warns. The priest calls it idolatry (sermons, quarrels).
//   • Wishes go into the Wunschtopf; from time to time the strongest one is granted – small or great,
//     good or bad, always double-edged (rain → flood, wealth → envy, curse → backfires …), hooked into the
//     existing systems (fields/goods, injuries/plague, deaths via sim.die, births via sim.birth, money,
//     emotions, relations, fires via drama.ts). Safety brake: one great miracle per ≥ 30 days, ≤ 1 death
//     per miracle, no deadly miracles below 40 villagers.
//   • It speaks rarely: at midnight of the first day of each season, to 1–2 of those keeping vigil at the
//     altar (Nemotron, fallback: hand-written cryptic sayings). Words go into the chronicle (kind "wesen").
//   • Without worship its power fades; after a year without any visiting believer it may vanish and the
//     altar becomes a ruin. Prayers at the ruin may – rarely – bring it back.
// Hooks (all marked "[Wesen]"): sim.ts (import, field, save/load, decide/freeTime, hear, step, daily,
// hazard, god, stats), drama.ts (fireEvent target), ai/persona.ts, monatsbericht.ts, main.ts (GODS),
// shared/protocol.ts (BuildingKind "altar", Building.altar, ChronicleEntry "wesen", Stats.wesen, GodEvents).
import { MINUTES_PER_DAY, DAYS_PER_YEAR, type Bericht, type BerichtItem, type Building, type GodEvent, type WesenView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { persona } from "./ai/persona.ts";

export const WESEN_GODS: GodEvent[] = ["wesen_staerken", "wesen_schwaechen", "wesen_erwecken"];
const DAY = MINUTES_PER_DAY;
const ALTAR_ID = "bAltar";
const STUFE_NAME = ["", "Steinhaufen", "Schrein", "Altar", "Tempel"] as const;
/** goods + work (village minutes) per tier */
const TIER: Record<number, { mat: Record<string, number>; work: number }> = {
  1: { mat: { stein: 25 }, work: 420 },
  2: { mat: { holz: 25, bretter: 10, stein: 20 }, work: 900 },
  3: { mat: { stein: 70, bretter: 15, holz: 10 }, work: 1700 },
  4: { mat: { stein: 160, holz: 50, bretter: 30 }, work: 3600 },
};
const GOOD_DE: Record<string, string> = { stein: "Stein", holz: "Holz", bretter: "Bretter", brot: "Brot", kaese: "Käse", fleisch: "Fleisch", fisch: "Fisch", korn: "Korn", gemuese: "Gemüse", wolle: "Wolle", tuch: "Tuch" };
const BELIEVER = 0.4;
/** at most this share of the villagers (12+) believe (conversions slow down towards it) */
const CEILING = 0.2; // main agent: lowered from 0.3 so the church keeps its flock

type WishKind = "regen" | "ernte" | "heilung" | "gesund" | "seuche" | "kind" | "reichtum" | "liebe" | "frieden" | "rache" | "unglueck" | "strafe" | "schutz" | "segen";
const DARK: WishKind[] = ["rache", "unglueck", "strafe"];
const GLOBAL: WishKind[] = ["regen", "ernte", "seuche", "schutz"];

interface Wish { key: string; kind: WishKind; target?: string; text: string; dark: boolean; w: number; by: Record<string, number>; day: number }
interface Miracle { day: number; text: string; great: boolean; good: boolean; kind: string }
interface Oracle { day: number; who: string; wish: string; words: string; ai?: boolean }
interface Bau { ziel: 1 | 2 | 3 | 4; progress: number; mat: Record<string, number>; got: Record<string, number>; work: number; started: number; wait?: string }
interface Timer { at: number; kind: "birth" | "fire" | "prophet"; a?: string; b?: string; n?: number; s?: string }

export interface WesenSave {
  phase: WesenView["phase"];
  macht: number;
  glaube: Record<string, number>;
  visits: Record<string, number>;
  offered: Record<string, number>;
  nextVisit: Record<string, number>;
  lastWish: Record<string, { kind: string; text: string; day: number }>;
  heard: Record<string, number>;
  pot: Wish[];
  miracles: Miracle[];
  oracles: Oracle[];
  altar?: { stufe: 0 | 1 | 2 | 3 | 4; ruine?: boolean; since: number; tierDay: number };
  bau?: Bau;
  startDay: number; firstSense: number; lastSense: number;
  lastVisit: number; lastSmall: number; lastGreat: number; lastOracleDay: number; lastVigilDay: number;
  motionDay: number; rejects: number; motionPending?: boolean;
  bless: Record<string, number>; curse: Record<string, number>;
  timers: Timer[];
  fx: { kind: "saeule" | "segen" | "fluch" | "orakel"; until: number }[];
  vanishedDay: number;
  cnt: Record<string, number>;
}

const SAYINGS: Record<"hell" | "dunkel" | "allg", string[]> = {
  hell: [
    "Was du säst, wird dich finden. Nicht heute.",
    "Das Wasser kennt den Weg zum Acker. Frag nicht, wann.",
    "Ein Licht brennt in einem Haus, das du nicht kennst.",
    "Halte die Hände offen. Was fällt, fällt nicht ohne Grund.",
    "Zwei Wege führen heim. Nur einer ist kürzer.",
    "Der Winter weiß von deinem Wunsch. Der Frühling wird antworten.",
    "Was du suchst, sitzt schon an deinem Tisch.",
  ],
  dunkel: [
    "Der Stein, den du wirfst, hat zwei Seiten.",
    "Ich gebe, was du verlangst. Du wirst es tragen.",
    "Der Schatten deines Nachbarn fällt auch auf dein Dach.",
    "Wünsche sind Hunde. Sie kehren zu dem zurück, der sie füttert.",
    "Es wird geschehen. Frag nicht, wem.",
    "Rauch steigt, wo du Feuer gelegt hast – in dir.",
  ],
  allg: [
    "Ich höre. Ich höre alle.",
    "Nicht jetzt. Nicht so.",
    "Ein Wort ist ein Same. Warte.",
    "Drei Monde, ein Atemzug. Für mich ist das dasselbe.",
    "Ihr seid viele, und ihr wollt Verschiedenes. Ich nehme das Lauteste.",
    "Frag den Fluss. Er war vor mir da.",
    "Du bist gekommen. Das genügt für heute.",
  ],
};

export class Wesen {
  phase: WesenView["phase"] = "unbekannt";
  macht = 0;
  glaube: Record<string, number> = {};
  visits: Record<string, number> = {};
  offered: Record<string, number> = {};
  nextVisit: Record<string, number> = {};
  lastWish: Record<string, { kind: string; text: string; day: number }> = {};
  heard: Record<string, number> = {};
  pot: Wish[] = [];
  miracles: Miracle[] = [];
  oracles: Oracle[] = [];
  altar?: WesenSave["altar"];
  bau?: Bau;
  startDay = -1; firstSense = -1; lastSense = -99;
  lastVisit = -1; lastSmall = -99; lastGreat = -99; lastOracleDay = -1; lastVigilDay = -1;
  motionDay = -99; rejects = 0; motionPending = false;
  bless: Record<string, number> = {};
  curse: Record<string, number> = {};
  timers: Timer[] = [];
  fx: WesenSave["fx"] = [];
  vanishedDay = -1;
  cnt: Record<string, number> = {};
  private registered = false;
  /** last visit day per villager (not persisted: belief decays a little faster for a few days after a reload) */
  private lastVisitOf: Record<string, number> = {};
  /** share of believers among villagers 12+ (updated daily) */
  private share = 0;
  /** conversions run faster until this day (after a miracle / oracle words) */
  private boostUntil = -1;
  private viewCache?: WesenView; private viewAt = -1;

  constructor(private s: Sim) {}

  // ------------------------------------------------------------ persistence
  save(): WesenSave {
    return {
      phase: this.phase, macht: this.macht, glaube: this.glaube, visits: this.visits, offered: this.offered, nextVisit: this.nextVisit,
      lastWish: this.lastWish, heard: this.heard, pot: this.pot, miracles: this.miracles, oracles: this.oracles,
      ...(this.altar ? { altar: this.altar } : {}), ...(this.bau ? { bau: this.bau } : {}),
      startDay: this.startDay, firstSense: this.firstSense, lastSense: this.lastSense, lastVisit: this.lastVisit, lastSmall: this.lastSmall, lastGreat: this.lastGreat,
      lastOracleDay: this.lastOracleDay, lastVigilDay: this.lastVigilDay, motionDay: this.motionDay, rejects: this.rejects, motionPending: this.motionPending,
      bless: this.bless, curse: this.curse, timers: this.timers, fx: this.fx, vanishedDay: this.vanishedDay, cnt: this.cnt,
    };
  }
  load(d?: Partial<WesenSave>) {
    this.phase = d?.phase ?? "unbekannt"; this.macht = d?.macht ?? 0;
    this.glaube = d?.glaube ?? {}; this.visits = d?.visits ?? {}; this.offered = d?.offered ?? {}; this.nextVisit = d?.nextVisit ?? {};
    this.lastWish = d?.lastWish ?? {}; this.heard = d?.heard ?? {}; this.pot = d?.pot ?? []; this.miracles = d?.miracles ?? []; this.oracles = d?.oracles ?? [];
    this.altar = d?.altar; this.bau = d?.bau;
    this.startDay = d?.startDay ?? this.s.dayAbs(); this.firstSense = d?.firstSense ?? -1; this.lastSense = d?.lastSense ?? -99;
    this.lastVisit = d?.lastVisit ?? -1; this.lastSmall = d?.lastSmall ?? -99; this.lastGreat = d?.lastGreat ?? -99;
    this.lastOracleDay = d?.lastOracleDay ?? -1; this.lastVigilDay = d?.lastVigilDay ?? -1; this.motionDay = d?.motionDay ?? -99; this.rejects = d?.rejects ?? 0; this.motionPending = d?.motionPending ?? false;
    this.bless = d?.bless ?? {}; this.curse = d?.curse ?? {}; this.timers = d?.timers ?? []; this.fx = d?.fx ?? []; this.vanishedDay = d?.vanishedDay ?? -1; this.cnt = d?.cnt ?? {};
    this.register();
  }

  // ------------------------------------------------------------ helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private c(k: string, n = 1) { this.cnt[k] = (this.cnt[k] ?? 0) + n; }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private isFig(a: Agent) { try { return !!this.s.figures.kindOf(a); } catch { return false; } }
  private fig(kind: string) { return this.s.living().find((a) => { try { return this.s.figures.kindOf(a) === kind; } catch { return false; } }); }
  private adults(min = 16) { return this.s.living().filter((a) => this.s.age(a) >= min && !this.isFig(a)); }
  private g(a: Agent) { return this.glaube[a.info.id] ?? 0; }
  private addG(a: Agent, d: number) { if (this.isFig(a) || a.info.job === "priest") return; this.glaube[a.info.id] = clamp(this.g(a) + d); }
  /** rumours make people aware, but do not make believers on their own (cap below the believer line) */
  private nudge(a: Agent, d: number, cap = 0.35) { const g = this.g(a); if (g < cap) this.addG(a, Math.min(d, cap - g)); }
  private er(a: Agent) { return a.info.sex === "f" ? "sie" : "er"; }
  private sein(a: Agent) { return a.info.sex === "f" ? "ihr" : "sein"; }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return a.info.name.split(" ")[0]!; }
  private when(day: number) { return `J${Math.floor(day / DAYS_PER_YEAR) + 1} T${(day % DAYS_PER_YEAR) + 1}`; }
  private building(): Building | undefined { return this.s.bById.get(ALTAR_ID); }
  private altarName() { const b = this.building(); return b ? b.name : "Waldrand"; }
  private believers() { return this.adults(12).filter((a) => this.g(a) >= BELIEVER); }
  private churchgoers() { return this.adults(12).filter((a) => this.g(a) < BELIEVER && (a.beliefs.Glaube ?? 0) > 0.4); }
  private pious(a: Agent) { return a.info.job === "priest" || ((a.beliefs.Glaube ?? 0) > 0.55 && this.g(a) < 0.25); }
  private skeptic(a: Agent) { try { return this.s.know.haltung(a) === "skeptiker"; } catch { return false; } }
  private eco() { return this.s.economy as unknown as { take(g: string, n: number): boolean; add(g: string, n: number, src?: string): void; need(g: string, n: number): void; has(g: string, n?: number): boolean; plots?: { st: number; q: number }[] }; }
  /** everyday entries share one budget: at most one every ~8 days (miracles: 4), so the chronicle is not flooded */
  private lastStory = -99;
  private story(key: string, cool: number, kind: "event" | "conflict" | "misc" | "wesen", text: string, ids: string[], witness = 4, prio = 1) {
    const d = this.day();
    if (d - this.lastStory < (prio >= 2 ? 6 : 10)) { this.c("story_gespart"); return false; }
    const ok = this.s.story(key, cool, kind, text, ids, witness);
    if (ok) { this.lastStory = d; this.c("story"); }
    return ok;
  }
  private chron(text: string, ids: string[], all = false) {
    const e = this.s.addChron("wesen", text, ids, 4);
    if (all) for (const a of this.s.living()) this.s.learn(a, e.id);
    this.c("chron");
    return e;
  }
  private sendBuilding() {
    const b = this.building();
    if (!b) return;
    if (this.altar) b.altar = { stufe: (Math.max(1, this.altar.stufe) as 1 | 2 | 3 | 4), ...(this.altar.ruine ? { ruine: true } : {}) };
    b.construction = this.bau ? Math.round(this.bau.progress * 100) / 100 : undefined;
    b.stufe = this.altar && this.altar.stufe > 0 ? (this.altar.stufe as 1 | 2 | 3 | 4) : undefined;
    this.s.outbox.push({ type: "building", building: b });
  }
  private addFx(kind: WesenSave["fx"][number]["kind"], minutes: number) { this.fx.push({ kind, until: this.s.T + minutes }); if (this.fx.length > 8) this.fx.shift(); }
  private deadlyOk() { return this.s.living().length >= 40; }

  // ------------------------------------------------------------ Dorfrat motions (drama.ts ext)
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string, k?: string) => boolean; addRep?: (a: Agent, d: number) => void; onDispute?: (a: Agent, b: Agent, w: number, why?: string) => void }; }
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const w = this;
    const lean = (a: Agent, tempel: boolean) => {
      if (a.info.job === "priest") return -1.4;
      const g = w.g(a);
      return -0.08 + g * 1.2 + (a.beliefs.Neues ?? 0) * 0.15 - (w.pious(a) ? 0.5 : 0) - (w.skeptic(a) ? 0.35 : 0) + a.info.temperament.curiosity * 0.15 - (tempel ? 0.15 : 0) + (a.needs.faith > 0.6 ? 0.1 : 0);
    };
    dr.extMotions["wesen_altar"] = {
      text: () => ({
        title: "Soll das Dorf am Waldrand einen Altar für das Wesen errichten, das dort wohnen soll?",
        yes: "Am Waldrand wird ein Altar aufgeschichtet", no: "Kein Altar – der Pfarrer hat recht",
        lage: `${w.believers().length} Leute im Dorf glauben, dass draußen ein höheres Wesen wohnt, das Wünsche erhört. Der Pfarrer nennt es Götzendienst. Ein Altar braucht Stein und viele Hände.`,
      }),
      lean: (a: Agent) => lean(a, false),
      apply: (_q: unknown, pass: boolean) => w.motionResult(pass, false),
    };
    dr.extMotions["wesen_tempel"] = {
      text: () => ({
        title: `Soll der ${w.altarName()} zu einem Tempel mit Säulen ausgebaut werden?`,
        yes: "Ein Tempel wird gebaut – mit Stein, Holz und Brettern aus dem Lager", no: "Der Altar bleibt, wie er ist",
        lage: `${w.believers().length} Gläubige beten regelmäßig dort. Ein Tempel kostet ${Object.entries(TIER[4]!.mat).map(([g, n]) => `${n} ${GOOD_DE[g] ?? g}`).join(", ")}. Der Pfarrer ist strikt dagegen.`,
      }),
      lean: (a: Agent) => lean(a, true),
      apply: (_q: unknown, pass: boolean) => w.motionResult(pass, true),
    };
  }
  private motionResult(pass: boolean, tempel: boolean): string {
    const s = this.s;
    this.motionPending = false;
    this.c(tempel ? (pass ? "tempel_ja" : "tempel_nein") : (pass ? "altar_ja" : "altar_nein"));
    const pr = this.s.drama.priest();
    if (!pass) {
      this.rejects++;
      for (const b of this.believers()) { s.setEmotion(b, "anger", 0.3); if (pr && this.r.chance(0.15)) this.dr().onDispute?.(b, pr, 0.5, " wegen des Altars"); }
      if (pr) s.setEmotion(pr, "joy", 0.4);
      return tempel ? "" : "Die Gläubigen murren.";
    }
    if (pr) { s.setEmotion(pr, "anger", 0.5); s.remember(pr, "Der Dorfrat hat dem Götzendienst am Waldrand zugestimmt. Herr, vergib ihnen."); }
    for (const b of this.believers()) s.setEmotion(b, "joy", 0.5);
    if (tempel) { this.startBau(4); return "Der Tempel soll aus Stein und Holz aus dem Lager entstehen."; }
    return this.placeAltar() ? "Die Gläubigen sammeln Steine." : "";
  }

  // ------------------------------------------------------------ placement + construction
  private placeAltar(): boolean {
    const s = this.s;
    if (this.building()) { if (!this.altar) this.altar = { stufe: 0, since: this.day(), tierDay: this.day() }; if (!this.bau && this.altar.stufe < 1) this.startBau(1); return true; }
    const tr = s.transport as unknown as { groundOk(x: number, y: number, f?: boolean): boolean; nearBuilding(x: number, y: number, w: number, h: number, m: number): boolean; sideDoor(x: number, y: number, w: number, h: number, t: { x: number; y: number }): { x: number; y: number } | undefined; nearestRoad(c: { x: number; y: number }): { x: number; y: number } | undefined; addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void };
    if (!tr?.addBuilding) return false;
    const W = s.map.width, H = s.map.height, T = s.map.terrain, E = s.map.elevation;
    const pl = s.tiles.plaza.length ? s.tiles.plaza : [{ x: 26, y: 22 }];
    const cx = pl.reduce((n, p) => n + p.x, 0) / pl.length, cy = pl.reduce((n, p) => n + p.y, 0) / pl.length;
    const ter = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? "water" : T[y * W + x]);
    let best: { x: number; y: number; v: number } | undefined;
    for (let y = 2; y < H - 3; y++) for (let x = 2; x < W - 3; x++) {
      const dc = Math.hypot(x + 1 - cx, y + 1 - cy);
      if (dc < 11 || dc > 26) continue;
      let ok = true, forest = 0;
      for (let yy = y; yy < y + 2 && ok; yy++) for (let xx = x; xx < x + 2; xx++) { if (!tr.groundOk(xx, yy, true) || ter(xx, yy) === "field") { ok = false; break; } if (ter(xx, yy) === "forest") forest++; }
      if (!ok || tr.nearBuilding(x, y, 2, 2, 2)) continue;
      try { if (!s.land.inHome(x, y)) continue; } catch { /* optional */ }
      // forest edge nearby, high ground, not too far
      let edge = 0;
      for (let yy = y - 3; yy <= y + 4; yy++) for (let xx = x - 3; xx <= x + 4; xx++) if (ter(xx, yy) === "forest") edge++;
      const elev = E[y * W + x] ?? 0.5;
      const v = Math.abs(dc - 16) * 0.5 - Math.min(edge, 18) * 0.25 - elev * 6 + forest * 0.8;
      if (!best || v < best.v) best = { x, y, v };
    }
    if (!best) { this.c("placeFail"); return false; }
    const road = tr.nearestRoad({ x: best.x, y: best.y }) ?? { x: Math.round(cx), y: Math.round(cy) };
    const door = tr.sideDoor(best.x, best.y, 2, 2, road);
    if (!door) { this.c("placeFail"); return false; }
    const hill = (E[best.y * W + best.x] ?? 0) > 0.6;
    const b: Building = { id: ALTAR_ID, kind: "altar", name: hill ? "Altar auf dem Hügel" : "Altar am Waldrand", x: best.x, y: best.y, w: 2, h: 2, door, altar: { stufe: 1 }, construction: 0 };
    tr.addBuilding(b);
    tr.carveTrack(b);
    s.indexWorld();
    tr.revealSites([b]);
    this.altar = { stufe: 0, since: this.day(), tierDay: this.day() };
    this.startBau(1);
    s.outbox.push(s.initMsg());
    this.c("placed");
    return true;
  }
  private startBau(ziel: 1 | 2 | 3 | 4) {
    const t = TIER[ziel]!;
    this.bau = { ziel, progress: 0, mat: { ...t.mat }, got: {}, work: t.work, started: this.day() };
    this.supply();
    this.sendBuilding();
    if (ziel > 1) this.story(`wesen_bau:${ziel}`, 60, "wesen", `Am ${this.altarName()} wird gebaut: Aus dem ${STUFE_NAME[ziel - 1]} soll ein ${STUFE_NAME[ziel]} werden. Die Gläubigen schleppen ${Object.keys(t.mat).map((g) => GOOD_DE[g] ?? g).join(", ")} herbei.`, [], 0);
  }
  /** take goods for the next part of the work; false = waiting for material */
  private supply(): boolean {
    const bau = this.bau;
    if (!bau) return false;
    const eco = this.eco();
    const ahead = Math.min(1, bau.progress + 0.25);
    const missing: string[] = [];
    let ok = true;
    for (const [g, total] of Object.entries(bau.mat)) {
      const want = Math.ceil(total * ahead) - (bau.got[g] ?? 0);
      if (want <= 0) continue;
      let took = false;
      try { took = eco.take(g, want); } catch { took = false; }
      if (took) bau.got[g] = (bau.got[g] ?? 0) + want;
      else if ((bau.got[g] ?? 0) < total * bau.progress + 0.01) { ok = false; missing.push(GOOD_DE[g] ?? g); try { eco.need(g, want); } catch { /* optional */ } }
    }
    bau.wait = missing.length ? `wartet auf ${missing.join(", ")}` : undefined;
    return ok;
  }
  private work(a: Agent, minutes: number) {
    const bau = this.bau;
    if (!bau || !a.alive) return;
    if (!this.supply()) { this.c("bau_wartet"); return; }
    const before = bau.progress;
    bau.progress = Math.min(1, bau.progress + minutes * (0.8 + a.info.temperament.curiosity * 0.1 + (a.info.job === "carpenter" || a.info.job === "woodcutter" ? 0.4 : 0)) / bau.work);
    this.addG(a, 0.01);
    this.c("bau_min", minutes);
    if (bau.progress >= 1) return this.finishBau();
    if (Math.floor(bau.progress * 5) !== Math.floor(before * 5)) this.sendBuilding();
  }
  private finishBau() {
    const bau = this.bau!;
    this.bau = undefined;
    const ziel = bau.ziel;
    if (!this.altar) this.altar = { stufe: 0, since: this.day(), tierDay: this.day() };
    this.altar.stufe = ziel; this.altar.tierDay = this.day(); this.altar.ruine = false;
    const b = this.building();
    if (b) b.name = ziel === 4 ? "Tempel am Waldrand" : ziel === 2 ? b.name.replace(/^Altar|^Schrein/, "Schrein") : b.name.replace(/^Schrein|^Tempel/, "Altar");
    if (ziel >= 1 && this.phase !== "verschwunden") this.phase = "verehrt";
    this.macht = Math.max(this.macht, 0.15);
    this.lastVisit = this.day();
    this.sendBuilding();
    this.addFx("saeule", 120);
    this.c("tier" + ziel);
    const builders = this.believers().filter((a) => (this.visits[a.info.id] ?? 0) >= 0).slice(0, 3);
    const txt = ziel === 1
      ? `Am Waldrand ist ein Steinhaufen aufgeschichtet: der erste Altar für das Wesen. ${builders.length ? builders.map((a) => this.first(a)).join(", ") + " legten die letzten Steine." : ""} Der Pfarrer hält sich fern.`
      : ziel === 2 ? `Aus dem Steinhaufen ist ein kleiner hölzerner Schrein geworden. Kerzen brennen darin, und Opfergaben liegen davor.`
      : ziel === 3 ? `Der Schrein ist einem steinernen Altar gewichen. Wer dort betet, sagt, die Luft sei anders.`
      : `Am Waldrand steht nun ein kleiner Tempel mit Säulen. Manche im Dorf fürchten ihn, andere pilgern jeden Tag hin.`;
    this.chron(txt, builders.map((a) => a.info.id), true);
  }

  // ------------------------------------------------------------ free time: worship, building, ruin prayers
  freeTime(a: Agent): boolean {
    if (this.phase === "unbekannt" || !this.building() || this.isFig(a) || this.s.age(a) < 12) return false;
    const g = this.g(a);
    if (g < 0.2) return false;
    const r = this.r, s = this.s, d = this.day();
    const b = this.building()!;
    const tiles = s.neighbourTiles(b.door, 2);
    const { outside } = s.taskHelpers(a);
    if (this.altar?.ruine) {
      if (g < 0.3 || !r.chance(0.004 + g * 0.006) || (this.nextVisit[a.info.id] ?? 0) > d) return false;
      this.nextVisit[a.info.id] = d + r.int(20, 40);
      s.assign(a, outside(tiles, "praying", r.range(25, 45), "geht hinaus zur Ruine am Waldrand", "betet zwischen den eingestürzten Steinen", { kind: "wesen_ruine", onDone: (x) => this.ruinPrayer(x) }));
      return true;
    }
    if (this.phase === "verschwunden") return false;
    // help build
    if (this.bau && g >= 0.35 && this.s.age(a) >= 15 && r.chance(0.16 + g * 0.2)) {
      const dur = r.range(60, 120);
      const what = this.bau.ziel === 1 ? "schichtet Steine zu einem Altar auf" : this.bau.ziel === 2 ? "zimmert am Schrein" : this.bau.ziel === 3 ? "setzt Steinquader für den Altar" : "baut am Tempel";
      s.assign(a, outside(tiles, "working", dur, "geht zum Altar, um mitzubauen", what, { kind: "wesen_bau", onDone: (x) => this.work(x, dur) }));
      return true;
    }
    if (!this.altar || this.altar.stufe < 1) return false;
    if ((this.nextVisit[a.info.id] ?? 0) > d) return false;
    const need = a.needs.faith * 0.3 + (a.mournUntil > s.T ? 0.3 : 0) + (a.mood < -0.2 ? 0.2 : 0);
    if (!r.chance(0.12 + g * 0.25 + need)) return false;
    this.nextVisit[a.info.id] = d + Math.max(2, Math.round(r.range(3, 9) * (1.4 - g)));
    const candle = r.chance(0.5);
    s.assign(a, outside(tiles, "praying", r.range(30, 60), `geht hinaus zum ${b.name}`, candle ? "zündet am Altar eine Kerze an und betet" : "kniet am Altar und flüstert einen Wunsch", { kind: "wesen_gebet", onDone: (x) => this.visit(x) }));
    return true;
  }

  /** a believer prays at the altar: offering, macht, and a wish (Jeff decides what) */
  private visit(a: Agent) {
    if (!a.alive || this.phase === "verschwunden") return;
    const s = this.s, r = this.r, d = this.day();
    this.c("visits");
    this.visits[a.info.id] = (this.visits[a.info.id] ?? 0) + 1;
    this.lastVisitOf[a.info.id] = d;
    if (this.g(a) >= BELIEVER) this.lastVisit = d;
    // offering: real goods from the store, coins, or just a candle
    let offer = 0, what = "eine Kerze";
    const eco = this.eco();
    if (a.coins > 25 && r.chance(0.2)) { const n = r.int(1, Math.min(5, Math.floor(a.coins / 10))); a.coins -= n; offer = n / 5; what = `${n} Taler`; this.c("opfer_taler", n); }
    else if (r.chance(0.45)) {
      const g = r.pick(["brot", "kaese", "fleisch", "fisch", "gemuese", "korn"]);
      const n = g === "korn" ? 3 : 1;
      let ok = false; try { ok = eco.has(g, n + 5) && eco.take(g, n); } catch { ok = false; }
      if (ok) { offer = 0.5; what = `${n === 1 ? "ein" : n} ${GOOD_DE[g] ?? g}`; this.c("opfer_ware"); }
    }
    this.offered[a.info.id] = (this.offered[a.info.id] ?? 0) + offer;
    const gain = 0.0014 * (1 + offer) * (1 + 0.5 * this.g(a)) * (1 + 0.12 * ((this.altar?.stufe ?? 1) - 1)) / (1 + this.macht);
    this.macht = Math.min(2, this.macht + gain);
    this.addG(a, 0.03);
    a.needs.faith = clamp(a.needs.faith - 0.25);
    a.mood = Math.min(1, a.mood + 0.05);
    this.chooseWish(a, (w) => {
      if (!w || !a.alive) return;
      const desperate = (a.mood < -0.2 ? 0.3 : 0) + (a.mournUntil > s.T ? 0.3 : 0) + (w.kind === "heilung" || w.kind === "seuche" ? 0.3 : 0);
      const weight = (0.4 + this.g(a) * 0.6 + desperate) * (1 + offer) * (GLOBAL.includes(w.kind) ? 0.5 : 1); // shared wishes add up anyway
      this.addWish(a, w, weight);
      s.remember(a, `Am ${this.altarName()} ${what} geopfert und mir ${w.text} gewünscht.`);
      if (w.dark) this.c("wunsch_dunkel"); else this.c("wunsch_hell");
      this.c("wunsch:" + w.kind);
      if (w.dark && r.chance(0.2)) this.story(`wesen_fluch:${a.info.id}`, 40, "wesen", `${this.name(a)} wurde am ${this.altarName()} gesehen, wie ${this.er(a)} leise einen bösen Wunsch gegen ${this.ag(w.target)?.info.name ?? "jemanden"} murmelte.`, [a.info.id], 3);
    });
  }

  // ------------------------------------------------------------ wishes
  private options(a: Agent): { kind: WishKind; target?: string; text: string; w: number }[] {
    const s = this.s, t = a.info.temperament, con = a.info.conscience, age = s.age(a);
    const o: { kind: WishKind; target?: string; text: string; w: number }[] = [];
    const season = s.season();
    const foodLow = s.food < s.living().length * 25;
    const farmer = a.info.job === "farmer";
    if (season === "spring" || season === "summer") o.push({ kind: "regen", text: "Regen für die Felder", w: 0.25 + (farmer ? 0.6 : 0) + (foodLow ? 0.3 : 0) });
    o.push({ kind: "ernte", text: "eine reiche Ernte", w: 0.2 + (farmer ? 0.4 : 0) + (foodLow ? 0.9 : 0) });
    // the sick: relatives and friends
    const sick = s.living().filter((x) => x !== a && (s.drama.injured[x.info.id] || (s.plagueUntil > s.T && (s.age(x) > 60 || s.age(x) < 6))) && ((a.rel[x.info.id] ?? 0) > 0.3 || s.related(a, x)));
    for (const x of sick.slice(0, 2)) o.push({ kind: "heilung", target: x.info.id, text: `Heilung für ${this.name(x)}`, w: 1.4 + (a.rel[x.info.id] ?? 0) });
    if (s.drama.injured[a.info.id]) o.push({ kind: "heilung", target: a.info.id, text: "Heilung für sich selbst", w: 1.2 });
    if (age > 55) o.push({ kind: "gesund", text: "ein langes Leben", w: 0.3 + (age - 55) / 25 });
    if (s.plagueUntil > s.T) o.push({ kind: "seuche", text: "das Ende der Seuche", w: 2 });
    const spouse = this.ag(a.spouse);
    const kids = s.living().filter((k) => k.info.parents.includes(a.info.id) && s.age(k) < 6).length;
    const fem = a.info.sex === "f" ? a : spouse;
    if (spouse && fem && s.age(fem) >= 18 && s.age(fem) <= 40 && kids < 2) o.push({ kind: "kind", text: "ein Kind", w: 0.7 + (kids === 0 ? 0.5 : 0) });
    if (a.coins < 15) o.push({ kind: "reichtum", text: "Reichtum", w: 0.7 + (a.coins < 5 ? 0.4 : 0) });
    else o.push({ kind: "reichtum", text: "Reichtum", w: 0.2 + (1 - con) * 0.3 });
    if (!spouse && age >= 17 && age <= 38) o.push({ kind: "liebe", text: "Liebe", w: 0.7 });
    // feuds and grudges
    let feuds: { id: string; name: string; stage: string }[] = [];
    try { feuds = s.drama.detail(a).feuds; } catch { feuds = []; }
    for (const f of feuds.slice(0, 2)) {
      const x = this.ag(f.id); if (!x) continue;
      o.push({ kind: "frieden", target: x.info.id, text: `Frieden mit ${this.name(x)}`, w: 0.2 + con * 0.5 });
      o.push({ kind: "rache", target: x.info.id, text: `Rache an ${this.name(x)}`, w: (0.3 + (1 - con) * 1.0) * (0.6 + t.stubbornness) });
    }
    // envy of the rich they dislike
    const rich = s.living().filter((x) => x !== a && !this.isFig(x) && s.age(x) >= 18 && x.coins > a.coins * 3 + 40 && (a.rel[x.info.id] ?? 0) < 0.05 && x.info.homeId !== a.info.homeId);
    if (rich.length) { const x = this.r.pick(rich); o.push({ kind: "unglueck", target: x.info.id, text: `Unglück für ${this.name(x)}`, w: (1 - con) * 0.7 }); }
    // punishment for the disreputable (thieves)
    const bad = s.living().filter((x) => x !== a && (s.drama.repOf(x) < -0.35 || (s.drama.record[x.info.id] ?? 0) > 0) && (a.rel[x.info.id] ?? 0) < -0.05);
    if (bad.length) { const x = this.r.pick(bad); o.push({ kind: "strafe", target: x.info.id, text: `Strafe für ${this.name(x)}`, w: 0.15 + Math.max(0, a.beliefs.Obrigkeit ?? 0) * 0.15 + (1 - con) * 0.25 }); }
    if (s.drama.wolvesUntil > s.T) o.push({ kind: "schutz", text: "Schutz vor den Wölfen", w: 1.1 });
    o.push({ kind: "segen", text: "Segen für die Familie", w: 0.25 });
    return o;
  }

  /** what does a wish for? Jeff (chooseLater) or rules; Bartimäus whispers dark wishes, Raffael warns */
  private chooseWish(a: Agent, cb: (w?: { kind: WishKind; target?: string; text: string; dark: boolean }) => void) {
    const s = this.s, r = this.r;
    const opts = this.options(a);
    if (!opts.length) return cb(undefined);
    // Bartimäus: a whisper makes dark wishes more attractive
    const bart = this.fig("daemon");
    let whisper = false;
    if (bart && opts.some((o) => DARK.includes(o.kind)) && !this.pious(a) && r.chance(0.25)) {
      whisper = true;
      for (const o of opts) if (DARK.includes(o.kind)) o.w *= 2.5;
      this.c("bartimaeus_fluestert");
      const tgt = opts.find((o) => DARK.includes(o.kind));
      if (this.r.chance(0.3)) this.story(`wesen_bart:${a.info.id}`, 30, "wesen", `Der Wanderhändler ${this.first(bart)} raunt ${this.name(a)} auf dem Weg zum Altar zu: „Wünsch dir doch, was ${tgt?.target ? this.ag(tgt.target)?.info.name.split(" ")[0] ?? "dein Feind" : "dein Feind"} verdient hat.“`, [a.info.id, bart.info.id], 2);
    }
    const ruled = () => r.weighted(opts, (o) => o.w);
    const done = (o?: { kind: WishKind; target?: string; text: string; w: number }) => {
      const pick = o ?? ruled();
      const w = { kind: pick.kind, target: pick.target, text: pick.text, dark: DARK.includes(pick.kind) };
      // Raffael warns against dark wishes (and against the being)
      const raf = this.fig("engel");
      if (w.dark && raf && r.chance(0.35)) {
        this.c("raffael_warnt");
        const ruleP = clamp(0.2 + a.info.conscience * 0.6 - a.info.temperament.stubbornness * 0.3);
        const apply = (yes: boolean) => {
          if (yes) {
            this.c("raffael_umgestimmt");
            const light = opts.filter((x) => !DARK.includes(x.kind));
            const alt = light.find((x) => x.kind === "frieden" && x.target === w.target) ?? r.weighted(light, (x) => x.w);
            this.story(`wesen_raf:${a.info.id}`, 40, "wesen", `Der stille Pilger hält ${this.name(a)} am Altar zurück: „Was du gegen einen anderen erbittest, fällt auf dich.“ ${this.first(a)} wünscht sich stattdessen ${alt.text}.`, [a.info.id, raf.info.id], 2);
            cb({ kind: alt.kind, target: alt.target, text: alt.text, dark: false });
          } else {
            if (this.r.chance(0.3)) this.story(`wesen_raf:${a.info.id}`, 40, "wesen", `Der stille Pilger warnt ${this.name(a)} vor dem Wesen am Waldrand. ${this.first(a)} hört nicht auf ihn.`, [a.info.id, raf.info.id], 2);
            cb(w);
          }
        };
        const p = s.ai?.askNoul(persona(s, a, [raf], true) + `\nLage: ${this.name(a)} will sich am Altar des Wesens ${w.text} wünschen. Der stille Pilger ${raf.info.name} bittet: „Wünsch niemandem Böses – es kehrt zu dir zurück.“`,
          `Hört ${this.name(a)} auf den Pilger und lässt vom bösen Wunsch ab?`, "lässt ab und wünscht sich etwas Gutes", "bleibt beim bösen Wunsch");
        if (p) void p.then((v) => apply(r.chance(v === null ? ruleP : 0.7 * v + 0.3 * ruleP)));
        else apply(r.chance(ruleP));
        return;
      }
      cb(w);
    };
    const ai = s.ai;
    if (!ai) return done();
    const crit: Record<string, string> = {};
    const byKey = new Map<string, (typeof opts)[number]>();
    opts.slice(0, 9).forEach((o, i) => { const k = `w${i}`; crit[k] = o.text + (DARK.includes(o.kind) ? " (ein böser Wunsch)" : ""); byKey.set(k, o); });
    const present = opts.map((o) => this.ag(o.target)).filter((x): x is Agent => !!x && x !== a).slice(0, 2);
    ai.chooseLater(a, `${this.name(a)} kniet am Altar des Wesens am Waldrand, das Wünsche erhören soll${whisper ? " (der Wanderhändler hat ihm eben Böses eingeflüstert)" : ""}. Was wünscht sich ${this.er(a)} am meisten – passend zu Gewissen, Sorgen, Fehden, Trauer und Neid?`, crit,
      (k) => { this.c(k ? "wunsch_jeff" : "wunsch_regel"); done(k ? byKey.get(k) : undefined); }, present);
  }

  private addWish(a: Agent, w: { kind: WishKind; target?: string; text: string; dark: boolean }, weight: number) {
    const key = GLOBAL.includes(w.kind) ? w.kind : `${w.kind}:${w.target ?? a.info.id}`;
    let e = this.pot.find((x) => x.key === key);
    if (!e) {
      const text = GLOBAL.includes(w.kind) || w.target ? w.text : `${w.text} für ${this.name(a)}`;
      e = { key, kind: w.kind, target: w.target ?? (GLOBAL.includes(w.kind) ? undefined : a.info.id), text, dark: w.dark, w: 0, by: {}, day: this.day() };
      this.pot.push(e);
    }
    e.w += weight; e.by[a.info.id] = (e.by[a.info.id] ?? 0) + weight; e.day = this.day();
    this.lastWish[a.info.id] = { kind: w.kind, text: w.text, day: this.day() };
    if (this.pot.length > 30) { this.pot.sort((x, y) => y.w - x.w); this.pot.length = 30; }
  }

  // ------------------------------------------------------------ gossip
  onHear(li: Agent, sp: Agent) {
    if (this.phase === "unbekannt" || this.isFig(li) || li.info.job === "priest" || this.s.age(li) < 10) return;
    const gs = this.g(sp);
    if (gs < 0.3) {
      // the pious and sceptics talk others out of it
      if ((this.pious(sp) || this.skeptic(sp)) && this.g(li) > 0.05 && this.g(li) < 0.5 && this.r.chance(0.03)) { this.addG(li, -0.01); this.c("ausgeredet"); }
      return;
    }
    this.c("gehoert");
    if (!this.r.chance(0.16 + (this.heard[sp.info.id] && this.day() - this.heard[sp.info.id]! < 30 ? 0.1 : 0))) return;
    const t = li.info.temperament;
    let rec = 0.35 + t.curiosity * 0.4 + t.anxiety * 0.2 + (li.mournUntil > this.s.T ? 0.3 : 0) + (li.mood < -0.2 ? 0.15 : 0) + Math.max(0, li.rel[sp.info.id] ?? 0) * 0.4;
    if (this.pious(li)) rec *= 0.25;
    if (this.skeptic(li)) rec *= 0.3;
    const cap = 0.3; // gossip makes people aware; who really believes is decided in convert()
    const d = 0.03 * gs * rec * (this.phase === "verschwunden" ? 0.3 : 1);
    if (this.g(li) < cap) this.addG(li, Math.min(d, cap - this.g(li)));
    this.c("gerede");
  }

  // ------------------------------------------------------------ hazard (sim.daily)
  hazardMult(a: Agent): number {
    const id = a.info.id, T = this.s.T;
    let m = 1;
    if ((this.bless[id] ?? 0) > T) m *= 0.4;
    if ((this.curse[id] ?? 0) > T) m *= 3;
    return m;
  }

  // ------------------------------------------------------------ step: timers, vigil + oracle hour
  step() {
    const s = this.s;
    if (this.timers.length) for (const t of [...this.timers]) if (s.T >= t.at) { this.timers.splice(this.timers.indexOf(t), 1); this.timer(t); }
    if (this.phase !== "verehrt" || !this.altar || this.altar.stufe < 1 || this.altar.ruine) return;
    const d = this.day(), m = s.T % DAY;
    // the night before the first day of a season: vigil from 22:00
    if ((d + 1) % 90 === 0 && m >= 22 * 60 && this.lastVigilDay !== d) { this.lastVigilDay = d; this.vigil(); }
    // midnight of the first day of a season: the being may speak
    if (d % 90 === 0 && m < 120 && this.lastOracleDay !== d) { this.lastOracleDay = d; this.oracleHour(); }
  }
  private timer(t: Timer) {
    const s = this.s;
    switch (t.kind) {
      case "birth": {
        const m = this.ag(t.a), f = this.ag(t.b);
        if (!m || !f) return;
        for (let i = 0; i < (t.n ?? 1); i++) s.birth(m, f);
        this.c("geburten", t.n ?? 1);
        if ((t.n ?? 1) > 1) this.story("wesen_zwillinge", 60, "wesen", `Zwillinge im Haus von ${this.name(f)}! Die Gläubigen flüstern, das Wesen habe doppelt gegeben.`, [f.info.id, m.info.id], 0);
        return;
      }
      case "fire": {
        const fire = (s.drama as unknown as { fireEvent?: (h?: string) => void }).fireEvent;
        if (fire && t.s) { fire.call(s.drama, t.s); this.c("feuer"); }
        return;
      }
      case "prophet": {
        const p = this.ag(t.a);
        if (!p || !t.s) return;
        this.story(`wesen_prophet:${p.info.id}`, 60, "wesen", `${this.name(p)} verkündet auf dem Dorfplatz, was die Worte des Wesens bedeuten: ${t.s}`, [p.info.id], 8);
        for (const x of s.living()) if (Math.hypot(x.x - p.x, x.y - p.y) < 10 && x !== p) { this.nudge(x, 0.03 * (0.5 + x.info.temperament.anxiety)); this.heard[x.info.id] = this.day(); }
        this.c("prophezeiung");
        return;
      }
    }
  }
  private vigil() {
    const s = this.s, r = this.r, b = this.building();
    if (!b) return;
    const cands = this.adults(14).filter((a) => this.g(a) >= 0.45 && !["funeral", "council", "court", "fire", "lost"].includes(a.task?.kind ?? ""));
    const go = cands.filter((a) => r.chance(0.2 + this.g(a) * 0.4 + (a.mournUntil > s.T ? 0.2 : 0) + (a.mood < -0.2 ? 0.15 : 0) + Math.min(0.2, (this.visits[a.info.id] ?? 0) * 0.02))).slice(0, 12);
    const tiles = s.neighbourTiles(b.door, 2);
    const until = (Math.floor(s.T / DAY) + 1) * DAY + 50; // 00:50
    for (const a of go) {
      const { outside } = s.taskHelpers(a);
      s.assign(a, outside(tiles, "praying", Math.max(20, until - s.T), "geht in der Nacht hinaus zur Mitternachtswache am Altar", "wacht am Altar und wartet auf ein Zeichen", { kind: "wesen_wache", noTalk: true }));
    }
    this.c("wachen"); this.c("wache_leute", go.length);
    if (go.length) this.addFx("orakel", Math.max(60, until - s.T + 30));
  }
  private oracleHour() {
    const s = this.s, r = this.r, b = this.building();
    if (!b) return;
    const present = s.living().filter((a) => a.task?.kind === "wesen_wache" && Math.hypot(a.x - b.door.x, a.y - b.door.y) < 6);
    if (!present.length) { this.c("orakel_leer"); return; }
    this.c("orakel_stunde");
    if (this.macht < 0.12 || !r.chance(Math.min(0.95, 0.35 + this.macht * 0.5))) {
      this.c("orakel_schweigt");
      for (const a of present) { s.remember(a, "Um Mitternacht am Altar gewacht. Das Wesen schwieg."); s.setEmotion(a, "sadness", 0.3); }
      this.story("wesen_schweigt", 80, "wesen", `${present.length} Gläubige wachen um Mitternacht am ${b.name}. Kein Zeichen, kein Wort – nur der Wind im Wald.`, present.slice(0, 3).map((a) => a.info.id), 0);
      return;
    }
    const n = present.length >= 3 && this.macht > 0.8 && r.chance(0.45) ? 2 : 1;
    const chosen: Agent[] = [];
    const pool = [...present];
    for (let i = 0; i < n && pool.length; i++) {
      const p = r.weighted(pool, (a) => 0.2 + (this.visits[a.info.id] ?? 0) * 0.15 + (this.offered[a.info.id] ?? 0) * 0.4 + (a.mood < -0.2 ? 1 : 0) + (a.mournUntil > s.T ? 1 : 0) + (this.lastWish[a.info.id]?.kind === "heilung" ? 0.8 : 0));
      chosen.push(p); pool.splice(pool.indexOf(p), 1);
    }
    this.addFx("saeule", 90);
    const results: { a: Agent; wish: string; words: string; ai: boolean }[] = [];
    let pending = chosen.length;
    const finish = () => {
      const parts = results.map((x) => `${this.name(x.a)}${x.wish ? `, ${x.a.info.sex === "f" ? "die" : "der"} um ${x.wish} bat` : ""}: „${x.words}“`);
      const rest = present.length - results.length;
      const text = `Mitternacht am ${b.name}: ${present.length} ${present.length === 1 ? "Mensch hält" : "Menschen halten"} Wache. Das Wesen spricht zu ${parts.join(" – und zu ")}${rest > 0 ? ` Die übrigen ${rest === 1 ? "geht" : "gehen"} ohne Antwort heim.` : ""}`;
      this.chron(text, results.map((x) => x.a.info.id), true);
      for (const x of results) {
        this.oracles.push({ day: this.day(), who: x.a.info.name, wish: x.wish, words: x.words, ai: x.ai });
        if (this.oracles.length > 12) this.oracles.shift();
        this.c(x.ai ? "orakel_ki" : "orakel_vorlage");
      }
      this.interpret(present, results);
    };
    for (const a of chosen) {
      const wish = this.lastWish[a.info.id]?.text ?? "";
      const dark = DARK.includes((this.lastWish[a.info.id]?.kind ?? "") as WishKind);
      const fallback = () => this.saying(a, dark);
      const push = (words: string, ai: boolean) => { results.push({ a, wish, words, ai }); if (--pending === 0) finish(); };
      const llm = s.ai?.llm;
      if (llm && llm.available && llm.busy < 3 && s.speed <= 600) {
        const sys = "Du bist ein uraltes, körperloses Wesen am Waldrand eines deutschen Dorfes. Du hast keine eigene Moral; du spiegelst, was die Menschen wünschen. " +
          "Du sprichst sehr selten und wortkarg: 1 bis 3 kurze, rätselhafte, mehrdeutige Sätze auf Hochdeutsch, wie ein Orakel. Bildhaft (Wasser, Stein, Feuer, Schatten, Saat, Jahreszeiten). " +
          "Keine Erklärungen, kein Trost-Kitsch, keine Namen, keine Anrede mit Namen, keine Emojis, keine Anführungszeichen. Gib nur den Spruch aus.";
        const recent = s.chronicle.slice(-3).map((e) => `- ${e.text}`).join("\n");
        const user = `Vor dir kniet um Mitternacht ${a.info.name}, ${Math.floor(s.age(a))} Jahre.${wish ? ` Wunsch: ${wish}.` : ""}${a.mournUntil > s.T ? " Trauert." : ""}${dark ? " Der Wunsch ist böse." : ""}\nDeine Macht: ${this.macht > 1 ? "groß" : this.macht > 0.5 ? "wachsend" : "schwach"}.\nZuletzt im Dorf:\n${recent}\n\nDein Spruch:`;
        this.c("orakel_llm");
        llm.chat(sys, user, 90, 20000, 0.95).then((txt) => {
          const w = this.clean(txt);
          push(w ?? fallback(), !!w);
        }, () => push(fallback(), false));
      } else push(fallback(), false);
    }
  }
  private clean(txt: string): string | undefined {
    let t = String(txt ?? "").replace(/<[^>]+>/g, " ").replace(/[„“"»«]/g, "").replace(/\s+/g, " ").trim();
    t = t.replace(/^(Spruch|Das Wesen|Wesen)\s*:\s*/i, "");
    if (t.length < 8 || /[a-z]{3,}ing\b|the |you /i.test(t)) return undefined;
    const sents = t.match(/[^.!?…]+[.!?…]+/g) ?? [t];
    t = sents.slice(0, 3).map((x) => x.trim()).join(" ").replace(/\s+/g, " ").trim();
    if (t.length > 240) t = t.slice(0, 237).replace(/\s\S*$/, "") + " …";
    return t;
  }
  private saying(a: Agent, dark: boolean): string {
    const r = this.r;
    const list = dark ? SAYINGS.dunkel : r.chance(0.6) ? SAYINGS.hell : SAYINGS.allg;
    return r.pick(list).replace(/\bdu\b/, a.mournUntil > this.s.T && r.chance(0.3) ? "du, der du trauerst," : "du");
  }
  /** villagers interpret the words differently: hopeful or ominous, belief nudges, sometimes a (false) prophecy */
  private interpret(present: Agent[], results: { a: Agent; wish: string; words: string }[]) {
    const s = this.s, r = this.r;
    this.boostUntil = this.day() + 12;
    const main = results[0];
    if (!main) return;
    for (const a of present) {
      const addressed = results.find((x) => x.a === a);
      const hope = r.chance(clamp(0.6 - a.info.temperament.anxiety * 0.4 + (a.mood > 0 ? 0.15 : -0.1)));
      const x = addressed ?? main;
      s.remember(a, `Um Mitternacht sprach das Wesen${addressed ? " zu mir" : ` zu ${x.a.info.name}`}: „${x.words}“ – ich deute es als ${hope ? "gutes" : "böses"} Zeichen.`);
      this.addG(a, addressed ? 0.2 : 0.08);
      this.heard[a.info.id] = this.day();
      s.setEmotion(a, hope ? "joy" : "fear", addressed ? 0.7 : 0.4);
      if (addressed && hope) { const k = this.lastWish[a.info.id]; const e = k ? this.pot.find((p) => p.by[a.info.id] && p.kind === k.kind) : undefined; if (e) e.w *= 1.4; }
    }
    // a talkative listener turns it into a prophecy (sometimes false)
    const prophet = present.filter((a) => a.info.temperament.sociability > 0.55).sort((p, q) => q.info.temperament.sociability - p.info.temperament.sociability)[0];
    if (prophet && r.chance(0.6)) {
      const rival = s.living().filter((y) => (prophet.rel[y.info.id] ?? 0) < -0.2 && !this.isFig(y))[0];
      const meaning = r.pick([
        "Ein hartes Jahr steht bevor, wer nicht betet, wird es spüren.",
        "Bald wird im Dorf ein Kind geboren, das Glück bringt.",
        "Der Regen kommt, sobald die Kirche leer bleibt.",
        rival ? `Über ${rival.info.name} wird ein Unglück kommen.` : "Über einen Hochmütigen wird ein Unglück kommen.",
        "Wer am Altar opfert, dem wird es vergolten.",
        "Das Wesen ist zornig, weil der Pfarrer gegen es predigt.",
      ]);
      this.timers.push({ at: s.T + r.int(1, 3) * DAY + 600, kind: "prophet", a: prophet.info.id, s: meaning });
    }
  }

  // ------------------------------------------------------------ ruin
  private ruinPrayer(a: Agent) {
    this.c("ruine_gebete");
    this.s.remember(a, "Zwischen den Steinen der Ruine gebetet. Ist es noch da?");
    if (this.r.chance(0.03 + this.g(a) * 0.02)) this.returnFromRuin(a);
  }
  private returnFromRuin(a?: Agent) {
    const s = this.s;
    if (!this.altar) return;
    this.phase = "verehrt"; this.altar.ruine = false; this.macht = Math.max(this.macht, 0.25); this.lastVisit = this.day(); this.vanishedDay = -1;
    const b = this.building();
    if (b) b.name = b.name.replace(/^Ruine (des|der|am) /, "").replace(/^Ruine$/, "Altar am Waldrand");
    if (b && !/^(Steinhaufen|Schrein|Altar|Tempel)/.test(b.name)) b.name = this.altar.stufe === 4 ? "Tempel am Waldrand" : "Altar am Waldrand";
    if (a) this.addG(a, 0.4);
    this.sendBuilding();
    this.addFx("saeule", 180);
    this.c("rueckkehr");
    this.chron(a ? `${this.name(a)} betet zwischen den Steinen der Ruine – und plötzlich brennt die längst erloschene Kerze wieder. Das Wesen ist zurückgekehrt.` : "In der Ruine am Waldrand brennt plötzlich wieder ein Licht. Das Wesen ist zurückgekehrt.", a ? [a.info.id] : [], true);
    for (const x of s.living()) if (this.g(x) > 0.1) this.nudge(x, 0.15, 0.38);
  }
  private vanish() {
    const s = this.s;
    this.phase = "verschwunden"; this.vanishedDay = this.day(); this.macht = 0; this.pot = []; this.bau = undefined;
    this.c("verschwunden");
    const b = this.building();
    if (b && this.altar) {
      this.altar.ruine = true;
      b.name = `Ruine am Waldrand`;
      this.sendBuilding();
      this.chron(`Am Waldrand ist es still geworden. Niemand hat das Wesen mehr besucht, und nun ist es fort: Der ${STUFE_NAME[Math.max(1, this.altar.stufe)]} verfällt zur Ruine.`, [], true);
    } else this.story("wesen_fort", 200, "wesen", "Von dem Wesen am Waldrand spricht kaum noch jemand. Was immer dort war, ist fort.", [], 0);
    for (const a of s.living()) if (this.g(a) > 0) this.glaube[a.info.id] = this.g(a) * 0.5;
  }

  // ------------------------------------------------------------ daily
  daily() {
    const s = this.s, r = this.r, d = this.day();
    this.register();
    if (this.startDay < 0) this.startDay = d;
    // cleanup
    for (const [id, v] of Object.entries(this.glaube)) { const a = this.s.agents.get(id); if (!a?.alive) { delete this.glaube[id]; delete this.visits[id]; delete this.offered[id]; delete this.nextVisit[id]; delete this.lastWish[id]; delete this.heard[id]; } else { const fresh = !this.altar || this.altar.stufe < 1 || d - (this.lastVisitOf[id] ?? -99) < 12; /* before there is an altar nobody can visit */ this.glaube[id] = Math.max(0, v * (this.phase === "verschwunden" ? 0.99 : fresh ? 0.999 : 0.997) - 0.0003); } }
    this.share = this.believers().length / Math.max(1, this.adults(12).length);
    for (const m of [this.bless, this.curse]) for (const [id, t] of Object.entries(m)) if (t < s.T) delete m[id];
    this.fx = this.fx.filter((f) => f.until > s.T);
    for (const e of this.pot) { e.w *= 0.965; for (const k of Object.keys(e.by)) { e.by[k]! *= 0.965; if (!this.ag(k)) delete e.by[k]; } }
    this.pot = this.pot.filter((e) => e.w > 0.08 && d - e.day < 90 && Object.keys(e.by).length && (!e.target || this.ag(e.target)));
    for (const k of Object.keys(this.visits)) this.visits[k] = this.visits[k]! * 0.99;

    if (this.phase === "unbekannt") { this.maybeSense(true); return; }
    if (this.phase === "verschwunden") return;
    // power fades without worship
    this.macht = Math.max(0, this.macht * 0.988 - 0.001);
    if (this.phase === "geahnt" || !this.altar) this.maybeSense(false);
    this.convert();
    // altar motion
    this.maybeMotion();
    if (this.bau) { this.supply(); if (this.bau.wait && d - this.bau.started > 15) this.story(`wesen_wartet:${this.bau.ziel}`, 30, "misc", `Am ${this.altarName()} ruht die Arbeit: Es fehlt an ${this.bau.wait.replace("wartet auf ", "")}.`, [], 0); if (d % 5 === 0) this.sendBuilding(); }
    else this.maybeUpgrade();
    this.church();
    this.maybeMiracle();
    // fading: a year without any believer visiting → it may vanish
    const since = d - Math.max(this.lastVisit, this.altar?.since ?? this.firstSense);
    if (since > DAYS_PER_YEAR && r.chance(Math.min(0.06, 0.002 + (since - DAYS_PER_YEAR) * 0.0004))) this.vanish();
  }

  private maybeSense(first: boolean) {
    const s = this.s, r = this.r, d = this.day();
    if (first) { if (d - this.startDay < 8 || !r.chance(0.04)) return; }
    else { if (this.believers().length >= 8 || d - this.lastSense < 8 || !r.chance(0.06)) return; }
    const cands = this.adults(16).filter((a) => a.info.job !== "priest" && this.g(a) < 0.4 && !this.skeptic(a));
    if (!cands.length) return;
    const a = r.weighted(cands, (x) => 0.2 + x.info.temperament.curiosity + Math.max(0, x.beliefs.Glaube ?? 0) * 0.4 + (x.mournUntil > s.T ? 1.5 : 0) + x.info.temperament.anxiety * 0.3 + (x.info.job === "woodcutter" || x.info.job === "hunter" ? 0.6 : 0));
    this.glaube[a.info.id] = Math.max(this.g(a), 0.55);
    this.lastSense = d;
    this.c("ahnungen");
    const place = r.pick(["am Waldrand", "oben auf dem Hügel", "nachts am Fluss", "zwischen den alten Eichen"]);
    const how = a.mournUntil > s.T
      ? `Als ${this.name(a)} ${place} um ${this.s.firstById(a.mournFor)} weinte, wurde es plötzlich ganz still – und ${this.er(a)} spürte, dass jemand zuhörte.`
      : r.pick([
        `${this.name(a)} kommt verstört ${place.startsWith("nachts") ? "vom Fluss" : "aus dem Wald"} zurück: ${place} habe ${this.er(a)} etwas gespürt, das älter sei als das Dorf.`,
        `${this.name(a)} erzählt, ${place} hätten die Vögel verstummt, und eine Wärme sei durch ${this.sein(a)}e Brust gegangen. „Da draußen wohnt etwas.“`,
        `${this.name(a)} schwört, ${place} habe ein Licht zwischen den Bäumen gestanden, das keinen Schatten warf.`,
      ]);
    if (first) {
      this.phase = "geahnt"; this.firstSense = d; this.macht = Math.max(this.macht, 0.05);
      this.chron(how, [a.info.id]);
    } else this.story(`wesen_ahnung:${a.info.id}`, 30, "wesen", how, [a.info.id], 4);
    s.remember(a, `${place.replace(/^nachts /, "In der Nacht ")} etwas gespürt – ein Wesen, das zuhört.`);
    s.setEmotion(a, "curious", 0.8);
    // the household hears it first
    for (const x of s.living()) if (x !== a && x.info.homeId === a.info.homeId && !this.pious(x)) this.nudge(x, 0.12 + x.info.temperament.curiosity * 0.1);
  }

  /**
   * conversions and doubts (daily): gossip only makes people *aware* (glaube ≤ 0.3); who becomes a believer
   * is decided here with explicit rates – growth with the number of believers, a ceiling (~35 % of the
   * villagers), boosts after miracles / oracle words, and losses (doubt, the church, not visiting the altar).
   */
  private convert() {
    const s = this.s, r = this.r, d = this.day();
    const bel = this.believers(), all = this.adults(12);
    const altar = !!this.altar && this.altar.stufe >= 1 && !this.altar.ruine;
    const sat = clamp(1 - this.share / CEILING);
    const boost = d < this.boostUntil ? 2 : 1;
    const lambda = (bel.length * (altar ? 0.03 : 0.035) + (altar ? 0.05 : 0)) * sat * boost;
    let n = Math.floor(lambda) + (r.chance(lambda % 1) ? 1 : 0);
    let told = 0;
    const cands = all.filter((a) => this.g(a) < BELIEVER && a.info.job !== "priest");
    while (n-- > 0 && cands.length) {
      const a = r.weighted(cands, (x) => (0.15 + this.g(x) * 3 + x.info.temperament.curiosity * 0.6 + x.info.temperament.anxiety * 0.3 + (x.mournUntil > s.T ? 0.8 : 0) + (x.mood < -0.2 ? 0.3 : 0)
        + (bel.some((b) => (x.rel[b.info.id] ?? 0) > 0.3 || b.info.homeId === x.info.homeId) ? 0.8 : 0)) * (this.pious(x) ? 0.15 : 1) * (this.skeptic(x) ? 0.15 : 1));
      cands.splice(cands.indexOf(a), 1);
      this.glaube[a.info.id] = Math.max(this.g(a), 0.45 + r.next() * 0.2);
      this.c("bekehrt");
      s.remember(a, altar ? `Am ${this.altarName()} gewesen. Da ist etwas – ich habe es gespürt.` : "Selbst hinaus an den Waldrand gegangen. Da ist etwas – ich habe es gespürt.");
      if (told++ === 0 && r.chance(0.25)) this.story(`wesen_selbst:${a.info.id}`, 30, "wesen", altar ? `${this.name(a)} war zum ersten Mal am ${this.altarName()} und kommt still zurück. „Es hört zu. Wirklich.“` : `${this.name(a)} ist selbst zum Waldrand gegangen, um nachzusehen, und kommt still und nachdenklich zurück. „Sie haben recht. Da draußen ist etwas.“`, [a.info.id], 3);
    }
    // doubt
    for (const a of bel) {
      const away = altar && d - (this.lastVisitOf[a.info.id] ?? this.altar!.tierDay) > 25;
      const p = 0.004 + (away ? 0.02 : 0) + ((a.beliefs.Glaube ?? 0) > 0.6 ? 0.004 : 0) + (this.skeptic(a) ? 0.01 : 0);
      if (!r.chance(p)) continue;
      this.glaube[a.info.id] = 0.25;
      this.c("zweifel");
      s.remember(a, "Ich weiß nicht mehr, ob da draußen am Waldrand wirklich etwas ist.");
    }
  }

  private maybeMotion() {
    const d = this.day(), dr = this.dr();
    if (this.building() || !dr?.motion) return;
    const bel = this.believers().length, adults = this.adults(18).length;
    if (bel < Math.max(5, Math.round(adults * 0.07))) return;
    // a motion the council dropped (too many sessions this season) is filed again soon, as urgent
    const dropped = this.motionPending && !dr.hasMotion?.("wesen_altar");
    if (dropped) { this.motionPending = false; this.c("antrag_verfallen"); this.motionDay = Math.min(this.motionDay, d - 20); }
    if (d - this.motionDay < (this.rejects ? 30 : 25)) return;
    if (this.rejects >= 2) {
      // the believers build their stone heap without the council's blessing
      this.motionDay = d;
      if (this.placeAltar()) this.story("wesen_heimlich", 200, "wesen", `Auch ohne Segen des Dorfrats: ${bel} Gläubige tragen am Waldrand Steine zusammen. Der Pfarrer ist empört.`, this.believers().slice(0, 3).map((a) => a.info.id), 0);
      return;
    }
    if (dr.hasMotion?.("wesen_altar")) return;
    this.motionDay = d;
    dr.motion({ kind: "ext", ext: "wesen_altar", prio: this.cnt.antrag_verfallen ? 4 : 3 });
    this.motionPending = true;
    this.c("antrag_altar");
  }
  private maybeUpgrade() {
    if (!this.altar || this.altar.ruine || this.altar.stufe < 1 || this.altar.stufe >= 4 || this.phase !== "verehrt") return;
    const d = this.day(), bel = this.believers().length, st = this.altar.stufe;
    const since = d - this.altar.tierDay;
    if (st === 1 && this.macht >= 0.35 && bel >= 7 && since >= 25) return this.startBau(2);
    if (st === 2 && this.macht >= 0.6 && bel >= 12 && since >= 50) return this.startBau(3);
    if (st === 3 && this.macht >= 1.2 && bel >= 25 && since >= 120) {
      const dr = this.dr();
      if (!dr?.motion || dr.hasMotion?.("wesen_tempel") || d - this.motionDay < 60) return;
      this.motionDay = d;
      dr.motion({ kind: "ext", ext: "wesen_tempel", prio: 2 });
      this.c("antrag_tempel");
    }
  }

  /** church vs. altar: sermons against idolatry, quarrels between believers and churchgoers */
  private church() {
    const s = this.s, r = this.r, d = this.day();
    if (!this.altar || this.altar.ruine || this.altar.stufe < 1) return;
    const bel = this.believers();
    if (bel.length < 3) return;
    const pr = s.drama.priest();
    if (pr && s.isSunday() && r.chance(0.5)) {
      const ok = this.story("wesen_predigt", 28, "conflict", `Pfarrer ${this.name(pr)} predigt gegen den Götzendienst am ${this.altarName()}: „Wer am Stein betet, betet ins Leere – oder zu etwas Schlimmerem.“`, [pr.info.id], 0);
      if (ok) {
        this.c("predigten");
        for (const a of bel) {
          if ((a.beliefs.Glaube ?? 0) > 0.3) { a.needs.faith = clamp(a.needs.faith + 0.1); this.addG(a, -0.03); }
          s.setRel(a, pr, (a.rel[pr.info.id] ?? 0) - 0.04);
          if ((this.visits[a.info.id] ?? 0) > 3) this.dr().addRep?.(a, -0.02);
        }
      }
    }
    if (r.chance(0.06)) {
      const goers = this.churchgoers();
      const b = r.pick(bel), c = goers.length ? r.pick(goers) : undefined;
      if (c && b !== c && Math.hypot(b.x - c.x, b.y - c.y) < 30) {
        this.dr().onDispute?.(b, c, 1, " über das Wesen am Waldrand");
        this.story(`wesen_streit:${s.pair(b, c)}`, 40, "conflict", `${this.name(c)} wirft ${this.name(b)} Götzendienst vor. ${this.first(b)} erwidert, das Wesen habe mehr erhört als die Kirche in zehn Jahren.`, [b.info.id, c.info.id]);
        this.c("streit");
      }
    }
  }

  // ------------------------------------------------------------ miracles
  private maybeMiracle(force?: "klein" | "gross") {
    const r = this.r, d = this.day();
    if (this.phase !== "verehrt" || !this.altar || this.altar.stufe < 1 || this.altar.ruine || !this.pot.length) return false;
    const total = this.pot.reduce((n, e) => n + e.w, 0);
    const top = [...this.pot].sort((a, b) => b.w - a.w)[0]!;
    const unanim = top.w / Math.max(0.01, total);
    let great = false;
    if (force === "gross" || (this.macht >= 0.7 && d - this.lastGreat >= 30 && d - this.lastSmall >= 5 && top.w >= 2.5 && r.chance(0.006 * this.macht * Math.sqrt(unanim)))) great = true;
    else if (force === "klein" || (d - this.lastSmall >= 8 && r.chance(0.035 * this.macht * (0.6 + unanim)))) great = false;
    else return false;
    if (great && (d - this.lastGreat < 30) && force !== "gross") return false;
    const strength = this.macht * (0.5 + unanim);
    // the strongest wish that can come true now (a wish for an end of the plague needs a plague …)
    const recent = (k: string) => this.miracles.some((m) => m.kind === k && d - m.day < 60) ? 0.4 : 1; // the same kind again soon is less likely
    const order = [...this.pot].sort((a, b) => b.w * recent(b.kind) - a.w * recent(a.kind)).slice(0, 4);
    if (!order.some((e) => this.grant(e, great, strength * e.w / top.w))) { this.c("wunder_unmoeglich"); return false; }
    if (great) this.lastGreat = d;
    this.lastSmall = d;
    this.macht = Math.max(0, this.macht - (great ? 0.25 : 0.06));
    return true;
  }

  private grant(e: Wish, great: boolean, strength: number): boolean {
    const s = this.s, r = this.r;
    const wisherId = Object.entries(e.by).sort((a, b) => b[1] - a[1])[0]?.[0];
    const wisher = this.ag(wisherId);
    const wishers = Object.keys(e.by).map((id) => this.ag(id)).filter((x): x is Agent => !!x);
    const target = this.ag(e.target);
    const alt = this.altarName();
    let text = "", good = !e.dark, deaths = 0;
    const ids: string[] = [];
    const eco = this.eco();
    const plotsMul = (k: number) => { try { for (const p of eco.plots ?? []) if (p.st >= 1 && p.st <= 3) p.q = Math.min(1.6, p.q * k); } catch { /* optional */ } };
    switch (e.kind) {
      case "regen":
        if (!great) { plotsMul(1.08 + 0.05 * strength); text = `Nach den Gebeten am ${alt} zieht über Nacht ein warmer Platzregen über die Felder. Die Bauern sprechen von einem Zeichen.`; }
        else if (r.chance(0.4)) {
          plotsMul(1.1);
          text = `Das Wesen schickt Regen – und hört nicht mehr auf. Drei Tage Platzregen, dann tritt der Fluss über die Ufer.`;
          good = false;
          try { s.drama.god("flood"); } catch { /* optional */ }
        } else { plotsMul(1.25 + 0.1 * strength); text = `Wochenlang fällt zur rechten Zeit Regen, als hätte jemand die Wolken gerufen. Das Korn steht so hoch wie seit Jahren nicht.`; }
        break;
      case "ernte": {
        const n = Math.round((great ? 140 : 30) * (0.7 + strength * 0.6));
        try { eco.add("korn", n, "wesen"); } catch { s.food += n; }
        if (great) plotsMul(1.2);
        text = great ? `Im Speicher liegt plötzlich mehr Korn, als je gedroschen wurde – ${n} Scheffel zu viel, sagt man. Manche Bauern beäugen einander misstrauisch.` : `Die Ähren auf den Feldern hängen schwerer als sonst. Wer am ${alt} gebetet hat, nickt wissend.`;
        if (great) { const farmers = s.living().filter((a) => a.info.job === "farmer"); if (farmers.length >= 2) { const [a, b] = r.shuffle([...farmers]); this.dr().onDispute?.(a!, b!, 1, " um das Wunderkorn"); } }
        break;
      }
      case "heilung": case "gesund": {
        const x = target ?? wisher;
        if (!x) return false;
        delete s.drama.injured[x.info.id];
        this.bless[x.info.id] = s.T + (great ? 90 : 30) * DAY;
        x.mood = Math.min(1, x.mood + 0.3); s.setEmotion(x, "joy", 0.8);
        ids.push(x.info.id);
        text = e.kind === "gesund" ? `${this.name(x)} wirkt wie verjüngt, seit ${this.er(x)} am ${alt} um ein langes Leben bat.` : `${this.name(x)} ist über Nacht genesen. ${wisher && wisher !== x ? `${this.name(wisher)} hatte am ${alt} darum gebeten.` : "Das Wesen hat erhört."}`;
        if (great) for (const id of Object.keys(s.drama.injured)) { delete s.drama.injured[id]; this.bless[id] = s.T + 30 * DAY; }
        // double-edged: someone else falls ill
        if (r.chance(great ? 0.45 : 0.3)) {
          const others = s.living().filter((y) => y !== x && !this.isFig(y) && s.age(y) >= 5 && (y.info.homeId === x.info.homeId || (wisher && y.info.homeId === wisher.info.homeId) || r.chance(0.02)));
          const y = others.length ? r.pick(others) : undefined;
          if (y) { s.drama.injured[y.info.id] = s.T + r.int(4, 9) * DAY; this.curse[y.info.id] = s.T + 10 * DAY; s.setEmotion(y, "fear", 0.6); text += ` Doch am selben Morgen legt sich ${this.name(y)} mit hohem Fieber nieder.`; ids.push(y.info.id); good = false; }
        }
        break;
      }
      case "seuche":
        if (s.plagueUntil > s.T) { s.plagueUntil = great ? s.T : s.T + (s.plagueUntil - s.T) / 2; text = great ? `Am Morgen nach den Gebeten am ${alt} ist das Fieber aus den Häusern gewichen. Die Kirche feiert den Dankgottesdienst – die Gläubigen am Waldrand feiern ihren eigenen.` : `Die Seuche verliert ihre Kraft schneller als befürchtet. Am ${alt} brennen Dutzende Kerzen.`; }
        else return false;
        break;
      case "kind": {
        const a = wisher;
        if (!a) return false;
        const sp = this.ag(a.spouse);
        const f = a.info.sex === "f" ? a : sp, m = a.info.sex === "f" ? sp : a;
        if (!f || !m || s.age(f) > 44 || this.timers.some((t) => t.kind === "birth" && t.b === f.info.id)) return false;
        const twins = great && r.chance(0.6);
        this.timers.push({ at: s.T + r.int(20, 45) * DAY, kind: "birth", a: m.info.id, b: f.info.id, n: twins ? 2 : 1 });
        ids.push(f.info.id, m.info.id);
        text = `${this.name(f)} ist guter Hoffnung – kurz nachdem ${this.name(a)} am ${alt} um ein Kind gebeten hat.`;
        if (great && r.chance(0.5)) { s.drama.injured[f.info.id] = s.T + 12 * DAY; text += ` Doch die Schwangerschaft zehrt ${f.info.sex === "f" ? "sie" : "ihn"} schwer aus.`; good = false; }
        break;
      }
      case "reichtum": {
        const a = target ?? wisher;
        if (!a) return false;
        const n = great ? r.int(120, 260) : r.int(15, 45);
        a.coins += n; s.setEmotion(a, "joy", 0.8); ids.push(a.info.id);
        text = great ? `${this.name(a)} stößt beim Graben auf einen Topf voller alter Münzen – ${n} Taler! Die Nachbarn reden von nichts anderem.` : `${this.name(a)} findet am Wegrand ${n} Taler, genau dort, wo ${this.er(a)} nach dem Gebet am ${alt} entlangging.`;
        // double-edged: envy
        const neigh = s.living().filter((y) => y !== a && !this.isFig(y) && s.age(y) >= 16 && y.info.homeId !== a.info.homeId && y.coins < a.coins).slice(0, great ? 4 : 1);
        for (const y of neigh) { s.setRel(y, a, (y.rel[a.info.id] ?? 0) - (great ? 0.15 : 0.05)); if (great && r.chance(0.4)) { s.setEmotion(y, "anger", 0.4); this.dr().onDispute?.(y, a, 0.8, " aus Neid auf den Münzfund"); } }
        if (great) { text += " Der Neid wächst."; good = false; }
        break;
      }
      case "liebe": {
        const a = target ?? wisher;
        if (!a) return false;
        const cands = s.living().filter((y) => y !== a && y.info.sex !== a.info.sex && !this.ag(y.spouse) && s.age(y) >= 17 && Math.abs(s.age(y) - s.age(a)) < 12 && !s.related(a, y) && !this.isFig(y) && y.info.job !== "priest");
        const y = cands.sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0];
        if (!y) return false;
        s.setRel(a, y, (a.rel[y.info.id] ?? 0) + 0.3); s.setRel(y, a, (y.rel[a.info.id] ?? 0) + 0.3);
        s.setEmotion(a, "love", 0.8); s.setEmotion(y, "love", 0.7);
        ids.push(a.info.id, y.info.id);
        text = `${this.name(y)} sieht ${this.name(a)} plötzlich mit anderen Augen. Wer weiß, was am ${alt} gewünscht wurde.`;
        if (great && s.age(a) >= 18 && s.age(y) >= 18) {
          const m = a.info.sex === "m" ? a : y, f = a.info.sex === "m" ? y : a;
          s.marry(m, f);
          const empty = s.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive));
          for (const p of [m, f]) s.moveHome(p, empty ? empty.id : m.info.homeId);
          text = `Binnen weniger Wochen sind ${this.name(a)} und ${this.name(y)} verheiratet. Die Leute am Waldrand lächeln.`;
        }
        // jealousy of a third
        const third = s.living().find((z) => z !== a && z !== y && (z.rel[y.info.id] ?? 0) > 0.45 && !this.ag(z.spouse) && z.info.sex === a.info.sex);
        if (third) { s.setEmotion(third, "anger", 0.5); this.dr().onDispute?.(third, a, 1, " aus Eifersucht"); text += ` ${this.first(third)} kocht vor Eifersucht.`; good = false; ids.push(third.info.id); }
        break;
      }
      case "frieden": {
        const a = wisher, b = target;
        if (!a || !b) return false;
        for (let i = 0; i < (great ? 8 : 4); i++) s.drama.onAmity(a, b);
        s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.2); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.2);
        ids.push(a.info.id, b.info.id);
        text = `${this.name(a)} und ${this.name(b)} begegnen sich am Brunnen – und reichen sich nach langer Feindschaft die Hand.`;
        break;
      }
      case "schutz":
        if (s.drama.wolvesUntil > s.T) { s.drama.wolvesUntil = s.T; text = `Die Wölfe sind über Nacht verschwunden. Am ${alt} liegt am Morgen ein Büschel grauer Haare.`; }
        else return false;
        break;
      case "segen": {
        const a = wisher;
        if (!a) return false;
        for (const x of s.living()) if (x.info.homeId === a.info.homeId) { x.mood = Math.min(1, x.mood + 0.2); s.setEmotion(x, "joy", 0.5); }
        ids.push(a.info.id);
        text = `Im Haus von ${this.name(a)} ist seit Tagen alles leicht: kein Streit, volle Schüsseln, Lachen bis spät.`;
        break;
      }
      case "rache": case "unglueck": case "strafe": {
        if (!target) return false;
        // [Engel/Dämon] Raffael and Bartimäus are not mortal: a curse against them always falls back on its caster (or fizzles)
        const holyTarget = (() => { try { const k = s.figures.kindOf(target); return k === "engel" || k === "daemon"; } catch { return false; } })();
        if (holyTarget && (!wisher || wisher === target || this.isFig(wisher))) return false;
        // the curse may backfire on the one who cast it
        const backfire = holyTarget || !!wisher && wisher !== target && r.chance(0.25 + (this.fig("engel") ? 0.1 : 0) + (wisher.info.conscience > 0.6 ? 0.1 : 0));
        const v = backfire ? wisher! : target;
        good = false;
        ids.push(v.info.id); if (wisher) ids.push(wisher.info.id);
        this.c(backfire ? "fluch_zurueck" : "fluch");
        const casters = wishers.filter((x) => x !== v).map((x) => this.name(x));
        if (great) {
          const deadly = this.deadlyOk() && r.chance(0.4);
          const home = s.bById.get(v.info.homeId);
          if (deadly) {
            text = backfire ? `Der Fluch kehrt zurück: ${this.name(v)}, ${v.info.sex === "f" ? "die" : "der"} am ${alt} Unheil für ${this.name(target)} erbeten hatte, wird auf dem Heimweg vom Blitz erschlagen.`
              : `${this.name(v)} wird draußen vom Blitz erschlagen. ${casters.length ? `Man weiß, dass ${casters.slice(0, 2).join(" und ")} am ${alt} Unheil über ${v.info.sex === "f" ? "sie" : "ihn"} herabgewünscht ${casters.length > 1 ? "haben" : "hat"}.` : ""}`;
            this.chron(text, ids, true);
            s.die(v, "vom Blitz erschlagen");
            deaths++;
            this.c("tote");
            text = "";
          } else if (home && home.kind === "house" && !s.drama.burned[home.id]) {
            const at = (s.dayAbs() + (s.hour() >= 20 ? 1 : 0)) * DAY + 21 * 60;
            this.timers.push({ at, kind: "fire", s: home.id });
            text = backfire ? `Ein Fluch kehrt heim: Über dem Haus von ${this.name(v)}, ${v.info.sex === "f" ? "die" : "der"} am ${alt} Unheil für ${this.name(target)} erbat, ballen sich rote Wolken. In der Nacht wird es brennen.`
              : `Rote Wolken stehen über dem Haus von ${this.name(v)}. Die Alten bekreuzigen sich – ${casters.length ? `${casters[0]} hatte am ${alt} Unheil erbeten` : "jemand hat am Altar Unheil erbeten"}.`;
          } else {
            s.drama.injured[v.info.id] = s.T + r.int(10, 20) * DAY; this.curse[v.info.id] = s.T + 30 * DAY;
            text = `${this.name(v)} stürzt schwer und liegt seither mit gebrochenen Gliedern. ${backfire ? "Der Fluch, den " + this.er(v) + " selbst gesprochen hatte, ist zurückgekehrt." : "Man flüstert vom Altar am Waldrand."}`;
          }
        } else {
          const roll = r.next();
          if (roll < 0.4) { s.drama.injured[v.info.id] = s.T + r.int(3, 7) * DAY; text = `${this.name(v)} stürzt vom Heuboden und verletzt sich.`; }
          else if (roll < 0.7) { const l = Math.floor(v.coins * 0.3); v.coins -= l; text = `${this.name(v)} verliert ${l} Taler – der Beutel ist einfach fort.`; }
          else {
            const h = s.bById.get(v.info.homeId);
            if (h?.look) { h.look.condition = Math.max(0.05, h.look.condition - 0.25); s.outbox.push({ type: "houseLook", id: h.id, look: h.look }); text = `In der Nacht reißt ein Sturm das halbe Dach vom Haus von ${this.name(v)}.`; }
            else { s.drama.injured[v.info.id] = s.T + 4 * DAY; text = `${this.name(v)} wird von einem Hund gebissen.`; }
          }
          v.mood = Math.max(-1, v.mood - 0.3); s.setEmotion(v, "fear", 0.6);
          text += backfire ? ` Ausgerechnet ${this.er(v)} hatte am ${alt} Unheil für ${this.name(target)} erbeten.` : ` Manche erinnern sich, wer am ${alt} gegen ${v.info.sex === "f" ? "sie" : "ihn"} gebetet hat.`;
        }
        // the village reacts: fear, some believe more, the priest condemns
        for (const x of s.living()) if (Math.hypot(x.x - v.x, x.y - v.y) < 15 && x !== v) s.setEmotion(x, "fear", 0.35);
        if (!backfire && wisher) { s.setRel(v, wisher, (v.rel[wisher.info.id] ?? 0) - 0.2); this.dr().addRep?.(wisher, -0.05); }
        break;
      }
    }
    if (great) this.c("grosse_wunder"); else this.c("kleine_wunder");
    this.c("wunder:" + e.kind);
    this.c("tote_wunder", deaths);
    // the wish is (mostly) used up
    e.w *= 0.25;
    for (const k of Object.keys(e.by)) e.by[k]! *= 0.25;
    for (const x of wishers) { this.addG(x, 0.15); if (!e.dark || x !== this.ag(e.target)) s.setEmotion(x, good ? "joy" : "fear", 0.6); s.remember(x, `Mein Wunsch am Altar (${e.text}) ist ${good ? "erhört worden" : "erhört worden – aber anders, als ich dachte"}.`); }
    const mtext = text || `${e.text} – erfüllt.`;
    this.miracles.push({ day: this.day(), text: mtext, great, good, kind: e.kind });
    if (this.miracles.length > 12) this.miracles.shift();
    this.boostUntil = this.day() + (great ? 25 : 10);
    this.addFx("saeule", great ? 240 : 120);
    this.addFx(good ? "segen" : "fluch", great ? 720 : 360);
    if (text) {
      if (great) this.chron(`Ein Wunder am Waldrand? ${text}`, ids.length ? ids : wishers.map((x) => x.info.id).slice(0, 3), true);
      else this.story(`wesen_wunder:${e.kind}`, 20, "wesen", text, ids.length ? ids : wishers.map((x) => x.info.id).slice(0, 3), 6, 2);
    }
    // rumours: those who learn of it believe a little more (or fear it)
    for (const x of s.living()) if (!this.pious(x) && (x.info.homeId === wisher?.info.homeId || this.r.chance(great ? 0.3 : 0.08))) this.nudge(x, great ? 0.06 : 0.03);
    return true;
  }

  // ------------------------------------------------------------ god mode
  god(ev: GodEvent): boolean {
    if (!WESEN_GODS.includes(ev)) return false;
    const s = this.s;
    if (ev === "wesen_erwecken") {
      if (this.phase === "unbekannt") { this.startDay = this.day() - 100; this.maybeSenseForced(); }
      else if (this.phase === "verschwunden") this.returnFromRuin();
      else {
        for (const a of this.adults(16)) if (!this.pious(a) && this.r.chance(0.25)) this.addG(a, 0.3);
        this.macht = Math.max(this.macht, 0.3);
        if (!this.building()) { this.motionDay = -99; this.maybeMotion(); }
      }
    } else if (ev === "wesen_staerken") {
      if (this.phase === "unbekannt") this.maybeSenseForced();
      if (this.phase === "verschwunden") this.returnFromRuin();
      this.macht = Math.min(2, this.macht + 0.4);
      if (this.building()) this.addFx("saeule", 120);
      this.story("wesen_gott_stark", 3, "wesen", "Am Waldrand liegt ein Summen in der Luft. Wer vorbeigeht, bleibt unwillkürlich stehen.", [], 0);
    } else {
      this.macht *= 0.4;
      this.story("wesen_gott_schwach", 3, "wesen", "Am Altar wollen die Kerzen heute nicht brennen. Die Gläubigen sind beunruhigt.", [], 0);
    }
    this.viewCache = undefined;
    void s;
    return true;
  }
  private maybeSenseForced() { const r0 = this.r.chance; this.r.chance = () => true; try { this.maybeSense(true); } finally { this.r.chance = r0; } }

  // ------------------------------------------------------------ persona, report, view
  personaLine(a: Agent): string | undefined {
    if (this.phase === "unbekannt") return undefined;
    const g = this.g(a), alt = this.altarName();
    const lw = this.lastWish[a.info.id];
    const parts: string[] = [];
    if (this.phase === "verschwunden") { if (g > 0.3) parts.push(`Trauert dem Wesen nach, das einst am Waldrand wohnte`); }
    else if (a.info.job === "priest" && this.building()) parts.push(`Hält den ${alt} für Götzendienst und predigt dagegen`);
    else if (g >= 0.7) parts.push(`Glaubt fest an das höhere Wesen am ${this.building() ? alt : "Waldrand"}, das Wünsche erhört${(this.visits[a.info.id] ?? 0) > 2 ? ", betet oft dort" : ""}`);
    else if (g >= BELIEVER) parts.push(`Glaubt an das Wesen am ${this.building() ? alt : "Waldrand"}`);
    else if (g >= 0.15) parts.push(`Hat vom Wesen am Waldrand gehört und ist unsicher`);
    else if (this.pious(a) && this.building()) parts.push(`Hält den Altar am Waldrand für Aberglauben`);
    if (lw && g >= BELIEVER && this.day() - lw.day < 40) parts.push(`wünschte sich dort zuletzt ${lw.text}`);
    if (this.heard[a.info.id] && this.day() - this.heard[a.info.id]! < 30) { const o = this.oracles[this.oracles.length - 1]; if (o) parts.push(`hörte das Wesen sprechen: „${o.words}“`); }
    return parts.length ? parts.join("; ") + "." : undefined;
  }

  /** items for the yearly report (Seelen & Stimmung) */
  berichtItems(fromDay: number, toDay: number): { text: string; tag: "neu" | "weg" | "plus" | "minus" | "info"; prio?: number; short?: string }[] {
    if (this.phase === "unbekannt" && this.firstSense < 0) return [];
    const out: { text: string; tag: "neu" | "weg" | "plus" | "minus" | "info"; prio?: number; short?: string }[] = [];
    const mir = this.miracles.filter((m) => m.day >= fromDay && m.day <= toDay);
    const great = mir.filter((m) => m.great).length;
    const st = this.altar && this.altar.stufe > 0 ? (this.altar.ruine ? "eine Ruine" : `ein ${STUFE_NAME[this.altar.stufe]}`) : "noch kein Altar";
    out.push({ text: `Das Wesen: ${this.phase === "verschwunden" ? "verschwunden" : `Macht ${r2(this.macht)}`}; ${this.believers().length} Gläubige gegen ${this.churchgoers().length} treue Kirchgänger; am Waldrand steht ${st}`, tag: "info" });
    if (this.firstSense >= fromDay && this.firstSense <= toDay) out.push({ text: "Zum ersten Mal hat jemand das **Wesen am Waldrand** gespürt", tag: "neu", prio: 3, short: "zum ersten Mal wurde das Wesen am Waldrand gespürt" });
    if (this.altar && this.altar.since >= fromDay && this.altar.since <= toDay) out.push({ text: "Am Waldrand wurde ein **Altar für das Wesen** errichtet", tag: "neu", prio: 4, short: "am Waldrand entstand ein Altar für das Wesen" });
    if (mir.length) out.push({ text: `${mir.length} ${mir.length === 1 ? "Wunder" : "Wunder"} am Altar${great ? `, davon ${great} große` : ""}: ${mir.slice(-3).map((m) => m.text.split(/[.!]/)[0]).join("; ")}`, tag: mir.some((m) => !m.good) ? "minus" : "plus", prio: great ? 3 : 2, short: great ? `${great} großes Wunder am Altar` : `${mir.length} kleine Wunder am Altar` });
    for (const o of this.oracles.filter((o) => o.day >= fromDay && o.day <= toDay)) out.push({ text: `Das Wesen sprach zu ${o.who}${o.wish ? ` (Wunsch: ${o.wish})` : ""}: „${o.words}“`, tag: "info" });
    if (this.vanishedDay >= fromDay && this.vanishedDay <= toDay) out.push({ text: "Das Wesen ist **verschwunden**, der Altar verfällt zur Ruine", tag: "weg", prio: 3, short: "das Wesen ist verschwunden" });
    return out;
  }

  view(): WesenView | undefined {
    if (this.phase === "unbekannt") return undefined;
    const s = this.s, T = s.T;
    if (this.viewCache && T - this.viewAt < 20) return this.viewCache;
    this.viewAt = T;
    const nm = (id: string) => this.ag(id)?.info.name.split(" ")[0] ?? "?";
    const b = this.building();
    const v: WesenView = {
      phase: this.phase, macht: r2(this.macht), believers: this.believers().length, churchgoers: this.churchgoers().length,
      ...(b ? { altarId: b.id } : {}),
      ...(this.altar && this.altar.stufe > 0 ? { stufe: this.altar.stufe, stufeName: STUFE_NAME[this.altar.stufe] } : {}),
      ...(this.altar?.ruine ? { ruine: true } : {}),
      ...(this.bau ? { bau: { ziel: STUFE_NAME[this.bau.ziel], progress: r2(this.bau.progress), mat: Object.entries(this.bau.mat).map(([g, n]) => ({ good: GOOD_DE[g] ?? g, need: n, got: Math.min(n, Math.round(this.bau!.got[g] ?? 0)) })), ...(this.bau.wait ? { wait: this.bau.wait } : {}) } } : {}),
      wishes: [...this.pot].sort((a, b2) => b2.w - a.w).slice(0, 5).map((e) => ({ text: e.text, weight: r2(e.w), by: Object.entries(e.by).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([id]) => nm(id)), ...(e.dark ? { dark: true } : {}) })),
      miracles: this.miracles.slice(-5).reverse().map((m) => ({ when: this.when(m.day), text: m.text, great: m.great, good: m.good })),
      ...(this.oracles.length ? { oracle: (() => { const o = this.oracles[this.oracles.length - 1]!; return { when: this.when(o.day), who: o.who, wish: o.wish, words: o.words }; })() } : {}),
      fx: this.fx.filter((f) => f.until > T).map((f) => ({ kind: f.kind, left: Math.round(f.until - T) })),
      wonders: (this.cnt.kleine_wunder ?? 0) + (this.cnt.grosse_wunder ?? 0), greatWonders: this.cnt.grosse_wunder ?? 0,
    };
    this.viewCache = v;
    return v;
  }

  /** [Wesenbericht] a separate, always current report about the being (Berichte → "Das Wesen"), built on request */
  bericht(): Bericht {
    const s = this.s, d = this.day(), T = s.time();
    const nm = (id: string) => this.ag(id)?.info.name ?? "?";
    const bel = this.believers(), ch = this.churchgoers();
    const st = this.altar && this.altar.stufe > 0 ? (this.altar.ruine ? "Ruine" : STUFE_NAME[this.altar.stufe]) : "–";
    const PH: Record<string, string> = { unbekannt: "noch unbekannt", gespuert: "gespürt", verehrt: "verehrt", verschwunden: "verschwunden" };
    const ph = PH[this.phase] ?? this.phase;
    const I = (text: string, tag?: BerichtItem["tag"]): BerichtItem => (tag ? { text, tag } : { text });
    const verlauf: BerichtItem[] = [];
    if (this.firstSense >= 0) verlauf.push(I(`${this.when(this.firstSense)}: Zum ersten Mal spürt jemand **etwas am Waldrand**`, "neu"));
    if (this.altar && this.altar.since >= 0 && this.altar.stufe > 0) verlauf.push(I(`${this.when(this.altar.since)}: Der erste **Altar** entsteht`, "neu"));
    if (this.altar && this.altar.stufe > 1) verlauf.push(I(`${this.when(this.altar.tierDay)}: Ausbau zum **${STUFE_NAME[this.altar.stufe]}**`, "plus"));
    if (this.rejects) verlauf.push(I(`Der Dorfrat hat den Altar ${this.rejects}× abgelehnt`, "minus"));
    if (this.vanishedDay >= 0) verlauf.push(I(`${this.when(this.vanishedDay)}: Das Wesen ist **verschwunden**, der Altar verfällt`, "weg"));
    if (this.bau) verlauf.push(I(`Im Bau: ${STUFE_NAME[this.bau.ziel]} (${Math.round(this.bau.progress * 100)} %)${this.bau.wait ? ` – wartet auf ${this.bau.wait}` : ""}`, "info"));
    const wunder = this.miracles.slice(-15).reverse().map((m) => I(`${this.when(m.day)}${m.great ? " · **großes Wunder**" : ""}: ${m.text}`, m.good ? "plus" : "minus"));
    const orakel = this.oracles.slice(-10).reverse().map((o) => I(`${this.when(o.day)} · zu ${o.who}${o.wish ? ` (Wunsch: ${o.wish})` : ""}: „${o.words}“`));
    const wuensche = [...this.pot].sort((a, b) => b.w - a.w).slice(0, 8).map((e) => I(`${e.text} – gewünscht von ${Object.entries(e.by).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([id]) => nm(id).split(" ")[0]).join(", ")} (Gewicht ${r2(e.w)})`, e.dark ? "minus" : undefined));
    const top = Object.keys(this.visits).filter((id) => this.ag(id)?.alive).sort((a, b) => (this.visits[b] ?? 0) - (this.visits[a] ?? 0)).slice(0, 8)
      .map((id) => I(`${nm(id)} – ${this.visits[id]} Besuche${this.offered[id] ? `, Opfer ${Math.round(this.offered[id]!)}` : ""}${this.heard[id] ? ", hat das Wesen sprechen hören" : ""}`));
    const lage: BerichtItem[] = [
      I(`Gläubige: **${bel.length}** · treue Kirchgänger: **${ch.length}** · Erwachsene gesamt: ${this.adults(12).length}`, "info"),
      I(`Macht des Wesens: **${r2(this.macht)}**${this.macht >= 0.7 ? " – stark genug für große Wunder" : this.macht < 0.2 ? " – schwach" : ""}`, "info"),
      I(`Letzter Besuch am Altar: ${this.lastVisit >= 0 ? `vor ${d - this.lastVisit} Tagen` : "noch nie"}`, "info"),
    ];
    const sections = [
      { key: "lage", title: "Lage", items: lage },
      { key: "verlauf", title: "Verlauf", items: verlauf },
      { key: "wunder", title: "Wunder (zuletzt)", items: wunder },
      { key: "orakel", title: "Worte des Wesens", items: orakel },
      { key: "wuensche", title: "Wunschtopf", items: wuensche },
      { key: "anhaenger", title: "Treueste Besucher", items: top },
    ];
    const intro = this.phase === "unbekannt"
      ? "Noch hat niemand im Dorf etwas gespürt. Falls dort draußen ein Wesen wohnt, weiß es noch keiner."
      : `Das Wesen ist ${ph}. ${bel.length === 1 ? "Ein Mensch glaubt" : `${bel.length} Menschen glauben`} an es, ${ch.length} halten treu zur Kirche. ` +
        `Am Waldrand steht ${st === "–" ? "noch kein Altar" : st === "Ruine" ? "nur noch eine Ruine" : `ein ${st}`}. ` +
        (this.miracles.length ? `Bisher geschahen ${this.miracles.length} Wunder (davon ${this.miracles.filter((m) => m.great).length} große), ` : "Noch geschah kein Wunder, ") +
        (this.oracles.length ? `und es sprach ${this.oracles.length}-mal.` : "gesprochen hat es noch nie.");
    return {
      id: "wesen", kind: "wesen", title: "Das Wesen", year: T.year, month: 0, monthName: "",
      fromDay: this.firstSense >= 0 ? this.firstSense : d, toDay: d, dateLabel: `laufend · Stand Jahr ${T.year}, Tag ${T.day}`,
      intro, introAi: false, sections,
      facts: [{ label: "Zustand", value: ph }, { label: "Macht", value: String(r2(this.macht)) }, { label: "Stufe", value: st },
        { label: "Gläubige", value: String(bel.length) }, { label: "Wunder", value: String(this.miracles.length) }, { label: "Orakel", value: String(this.oracles.length) }],
      gerede: { status: "keine", items: [], counts: [], dialogues: 0 },
      created: Date.now(),
    };
  }

  /** test helpers (offline scripts) */
  debug() { return { phase: this.phase, macht: r2(this.macht), believers: this.believers().length, church: this.churchgoers().length, stufe: this.altar?.stufe, ruine: this.altar?.ruine, bau: this.bau ? `${this.bau.ziel}:${r2(this.bau.progress)}${this.bau.wait ? " " + this.bau.wait : ""}` : "", pot: this.pot.length, cnt: this.cnt }; }
  forceMiracle(great: boolean) { return this.maybeMiracle(great ? "gross" : "klein"); }
}
