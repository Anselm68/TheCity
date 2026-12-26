// TheCity — [Häuser] individuelle Häuser und Renovierungen durch die Bewohner.
//
// Every house (Building.kind === "house") carries a persistent `look` (shared/protocol.ts HouseLook) that the
// client turns into an individual model (roof shape, materials, annexes, plot, decorations, decay).
// This module keeps that state alive:
//   • init: wealth class (tier), owner family, built year for every house (old saves too)
//   • daily decay of the state of repair (faster for poor, old or depressed households, empty houses, winter)
//   • about every 9–16 days per household a decision (Jeff via AIBrain.chooseLater, rule fallback):
//     streichen, Blumenkästen, Zunftzeichen, reparieren, Garten, Anbau (Holzstoß/Schuppen/Backofen/Stall/Anbau),
//     zweites Stockwerk, neues Dach (Reet → Ziegel), nichts
//   • works take 1–5 days; an adult of the household is visibly sent home to work on it in the late afternoon
//   • temporary decorations: Trauerflor after a death, Kranz after a wedding, Taufkranz after a birth,
//     Girlanden at festivals
//   • neighbours react (admiration or envy → life.ts envy), the chronicle reports via story() (category "haus")
//   • building materials: coins (partly to woodcutters/smiths of the village), nails/iron from the smithy module
//     when present (defensive: (sim as any).smithy?.take?.("naegel", n), see docs/haeuser.md)
// Changes are sent as { type: "houseLook" } messages; the look is saved with the buildings.
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type HouseLook } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";

export interface HousesSave {
  next: Record<string, number>;
  jobs: HJob[];
  lowSeen?: Record<string, number>;
  cnt?: Record<string, number>;
}

interface HJob {
  house: string;
  kind: string;          // option key
  what?: string;         // annex / plot item / sign
  days: number;
  done: number;
  lastDay: number;       // last day someone was sent to work
  doing: string;         // German intent while working
}

interface Opt {
  key: string;
  cost: number;
  days: number;
  nails?: number;
  iron?: number;
  what?: string;
  /** criteria text for Jeff */
  de: string;
  /** rule weight */
  w: number;
  doing: string;
}

/** Zunftzeichen per job */
const SIGN: Record<string, { key: string; de: string; pl?: boolean }> = {
  smith: { key: "schmied", de: "ein Hufeisen" },
  baker: { key: "baecker", de: "eine Brezel" },
  innkeeper: { key: "wirt", de: "ein Wirtshausschild" },
  healer: { key: "heiler", de: "ein Kräuterbund" },
  weaver: { key: "weber", de: "eine Spindel" },
  hunter: { key: "jaeger", de: "ein Hirschgeweih" },
  miller: { key: "mueller", de: "ein kleines Mühlrad" },
  merchant: { key: "haendler", de: "eine Waage" },
  woodcutter: { key: "holz", de: "zwei gekreuzte Äxte", pl: true },
  scholar: { key: "gelehrt", de: "ein Buch" },
  teacher: { key: "gelehrt", de: "ein Buch" },
};
const ANNEX: Record<string, { cost: number; days: number; nails: number; de: string; done: string; doing: string; log: string }> = {
  holz: { cost: 6, days: 1, nails: 0, de: "einen Holzstoß an der Hauswand aufschichten", done: "einen Holzstoß aufgeschichtet", doing: "schichtet Holz an der Hauswand auf", log: "Holzstoß aufgeschichtet" },
  schuppen: { cost: 40, days: 2, nails: 40, de: "einen kleinen Schuppen anbauen", done: "einen Schuppen angebaut", doing: "zimmert an einem Schuppen", log: "Schuppen angebaut" },
  backofen: { cost: 35, days: 2, nails: 0, de: "einen Backofen im Hof mauern", done: "einen Backofen im Hof gemauert", doing: "mauert einen Backofen im Hof", log: "Backofen im Hof gemauert" },
  stall: { cost: 65, days: 3, nails: 60, de: "einen Stall für Ziegen und Hühner bauen", done: "einen Stall gebaut", doing: "baut am neuen Stall", log: "Stall gebaut" },
  anbau: { cost: 110, days: 4, nails: 90, de: "einen gemauerten Anbau mit eigener Stube errichten", done: "einen Anbau errichtet", doing: "mauert am Anbau", log: "Anbau mit eigener Stube errichtet" },
};
const PLOT: Record<string, { de: string; done: string; log: string }> = {
  garten: { de: "einen Gemüsegarten anlegen", done: "einen Gemüsegarten angelegt", log: "Gemüsegarten angelegt" },
  obstbaum: { de: "einen Obstbaum pflanzen", done: "einen Obstbaum gepflanzt", log: "Obstbaum gepflanzt" },
  beet: { de: "ein Blumenbeet anlegen", done: "ein Blumenbeet angelegt", log: "Blumenbeet angelegt" },
  bank: { de: "eine Bank vors Haus stellen", done: "eine Bank vors Haus gestellt", log: "Bank vors Haus gestellt" },
  brunnen: { de: "einen eigenen Brunnen graben", done: "einen eigenen Brunnen gegraben", log: "Eigenen Brunnen gegraben" },
};
const ANNEX_NAME: Record<string, string> = { holz: "Holzstoß", schuppen: "Schuppen", backofen: "Backofen", stall: "Stall", anbau: "Anbau" };
const BIG = new Set(["schuppen", "stall", "anbau"]);
const IDLE_KINDS = new Set(["home", "home_out", "plaza", "visit", "idle"]);

export class Houses {
  private next: Record<string, number> = {};
  private jobs: HJob[] = [];
  /** house id → lowest condition threshold already reported (0.5 / 0.3) */
  private lowSeen: Record<string, number> = {};
  private chronSeen = -1;
  private charredSeen = new Set<string>();
  /** neighbour pressure: house id → day until which beautifying/extending is more attractive */
  private pressure = new Map<string, number>();
  cnt: Record<string, number> = {};
  private lastStory = -99;

  constructor(private s: Sim) {}

  private day() { return this.s.dayAbs(); }
  private c(k: string, n = 1) { this.cnt[k] = (this.cnt[k] ?? 0) + n; }
  private sur(a: Agent) { return a.info.name.split(" ").slice(1).join(" "); }
  houses() { return this.s.buildings.filter((b) => b.kind === "house"); }
  household(b: Building) { return this.s.living().filter((a) => a.info.homeId === b.id); }
  private adults(b: Building) { return this.household(b).filter((a) => this.s.age(a) >= 18); }
  private wealth(b: Building) { return this.adults(b).reduce((t, a) => t + Math.max(0, a.coins), 0); }
  private famOf(b: Building, look?: HouseLook) {
    const ad = this.adults(b);
    const cnt = new Map<string, number>();
    for (const a of ad) cnt.set(this.sur(a), (cnt.get(this.sur(a)) ?? 0) + 1 + (this.s.age(a) > 40 ? 0.5 : 0));
    let best = look?.family ?? b.name.replace(/^(Neues )?Haus /, ""), bn = 0;
    for (const [k, n] of cnt) if (n > bn) { bn = n; best = k; }
    return best;
  }
  private blocked(id: string) {
    const v = this.s.drama.view();
    return !!(v.burning?.includes(id) || v.charred?.includes(id));
  }
  static tierOf(wealth: number): 0 | 1 | 2 | 3 { return wealth < 150 ? 0 : wealth < 500 ? 1 : wealth < 1200 ? 2 : 3; }

  /** make sure every house has a look (old saves, houses built by life.ts) */
  private ensure(b: Building, fresh: boolean): HouseLook {
    if (b.look) return b.look;
    const s = this.s;
    let built = 0;
    if (b.id.startsWith("bL")) {
      const e = [...s.chronicle].reverse().find((c) => c.text.includes(`${b.name} steht`));
      built = e?.year ?? s.year();
    } else if (fresh && s.T > MINUTES_PER_DAY * 2) built = s.year();
    const w = this.wealth(b);
    const cond = b.id.startsWith("bL") ? 0.95 : clamp(0.55 + Math.min(0.4, w / 2500) + ((this.hash(b.id) % 100) / 100 - 0.5) * 0.3, 0.3, 1);
    const tier = Houses.tierOf(w);
    b.look = { tier, family: this.famOf(b), built, condition: Math.round(cond * 100) / 100, log: [] };
    if ((this.hash(b.id + "fl") % 100) < 20 + tier * 15) b.look.flowers = true;
    this.next[b.id] = this.day() + 2 + (this.hash(b.id) % 14);
    return b.look;
  }
  private hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  private send(b: Building) { if (b.look) this.s.outbox.push({ type: "houseLook", id: b.id, look: b.look }); }
  private log(b: Building, t: string) {
    const L = b.look!;
    const tm = this.s.time();
    L.log = [{ y: tm.year, d: tm.day, t }, ...(L.log ?? [])].slice(0, 8);
  }

  // ------------------------------------------------------------------ hooks
  /** after load / fresh world */
  load(sv?: HousesSave) {
    this.next = sv?.next ?? {};
    this.jobs = sv?.jobs ?? [];
    this.lowSeen = sv?.lowSeen ?? {};
    this.cnt = sv?.cnt ?? {};
    this.chronSeen = this.s.nextChron;
    for (const b of this.houses()) this.ensure(b, false);
  }
  save(): HousesSave { return { next: this.next, jobs: this.jobs, lowSeen: this.lowSeen, cnt: this.cnt }; }

  onDeath(a: Agent) {
    const b = this.s.bById.get(a.info.homeId);
    if (!b || b.kind !== "house" || a.cause === "weggezogen" || a.cause === "verbannt" || a.cause === "weitergezogen") return;
    if (!this.household(b).length || this.blocked(b.id)) return;
    const L = this.ensure(b, true);
    L.deco = (L.deco ?? []).filter((d) => d.kind !== "trauer" && d.kind !== "girlande" && d.kind !== "kranz");
    L.deco.push({ kind: "trauer", until: this.day() + this.s.rng.int(21, 35) });
    this.log(b, `Trauerflor für ${a.info.name}`);
    this.c("trauer");
    this.s.story(`trauerflor:${b.id}`, 20, "misc", this.s.rng.pick([
      `Am Haus der Familie ${L.family} hängt ein schwarzer Flor. Man trauert um ${a.info.name}.`,
      `Schwarzer Flor an der Tür von ${b.name}: Die Familie trauert um ${a.info.name}.`,
    ]), [a.info.id], 0);
    this.send(b);
  }

  onMarry(m: Agent, f: Agent) {
    const ids = new Set([m.info.homeId, f.info.homeId]);
    let told = false;
    for (const id of ids) {
      const b = this.s.bById.get(id);
      if (!b || b.kind !== "house" || this.blocked(id)) continue;
      const L = this.ensure(b, true);
      if (L.deco?.some((d) => d.kind === "trauer")) continue;
      L.deco = [...(L.deco ?? []).filter((d) => d.kind !== "kranz"), { kind: "kranz", until: this.day() + 10 }];
      this.log(b, `Hochzeitskranz für ${this.s.first(m)} und ${this.s.first(f)}`);
      if (!told) told = this.s.story(`hauskranz:${b.id}`, 15, "festival", `Über der Tür von ${b.name} hängt ein Hochzeitskranz aus Tannengrün und Bändern.`, [m.info.id, f.info.id], 0);
      this.send(b);
    }
    this.c("kranz");
  }

  onBirth(baby: Agent) {
    const b = this.s.bById.get(baby.info.homeId);
    if (!b || b.kind !== "house" || this.blocked(b.id)) return;
    const L = this.ensure(b, true);
    if (L.deco?.some((d) => d.kind === "trauer")) return;
    L.deco = [...(L.deco ?? []).filter((d) => d.kind !== "taufe"), { kind: "taufe", until: this.day() + 12 }];
    this.log(b, `Taufkranz für ${this.s.first(baby)}`);
    this.c("taufe");
    this.send(b);
  }

  // ------------------------------------------------------------------ step: visible work, festival garlands
  step() {
    const s = this.s;
    // festival in the chronicle → garlands
    if (s.nextChron !== this.chronSeen) {
      const from = this.chronSeen;
      this.chronSeen = s.nextChron;
      for (let i = s.chronicle.length - 1; i >= 0; i--) {
        const e = s.chronicle[i]!;
        if (e.id < from) break;
        if (e.kind === "festival" && /fest|Erntedank|Kirchweih/i.test(e.text) && !/Hochzeit|Richtfest|Tauf/i.test(e.text)) { this.garlands(); break; }
      }
    }
    if (!this.jobs.length) return;
    const h = s.hour();
    if (h < 15 || h > 18.5) return;
    const today = this.day();
    for (const j of this.jobs) {
      if (j.lastDay >= today) continue;
      const b = s.bById.get(j.house);
      if (!b) continue;
      const w = this.adults(b).find((a) => a.convId === undefined && a.phase === "do" && (!a.task || IDLE_KINDS.has(a.task.kind)) && a.needs.energy > 0.25);
      if (!w) continue;
      j.lastDay = today;
      const { outside } = s.taskHelpers(w);
      s.assign(w, outside(s.neighbourTiles(b.door, 1), "working", s.rng.range(60, 120), "geht nach Hause, um am Haus zu arbeiten", j.doing, { kind: "haus_arbeit" }));
      this.c("worktasks");
    }
  }

  private garlands() {
    const s = this.s;
    let n = 0;
    for (const b of this.houses()) {
      if (this.blocked(b.id)) continue;
      const hh = this.household(b);
      if (!hh.length) continue;
      const L = this.ensure(b, true);
      if (L.deco?.some((d) => d.kind === "trauer" || d.kind === "girlande")) continue;
      const mood = hh.reduce((t, a) => t + a.mood, 0) / hh.length;
      if (!s.rng.chance(clamp(0.35 + mood * 0.5 + L.tier * 0.08, 0.1, 0.9))) continue;
      L.deco = [...(L.deco ?? []), { kind: "girlande", until: this.day() + 3 }];
      this.send(b);
      n++;
    }
    if (n >= 3) s.story("girlanden", 60, "festival", s.rng.pick([
      `Zum Fest hängen an ${n} Häusern bunte Girlanden.`,
      `Das Dorf schmückt sich: Girlanden und Bänder an vielen Häusern.`,
    ]), [], 0);
    this.c("girlanden", n);
  }

  // ------------------------------------------------------------------ daily
  daily() {
    const s = this.s, r = s.rng, day = this.day();
    const v = s.drama.view();
    const charred = new Set(v.charred ?? []);
    for (const b of this.houses()) {
      const fresh = !b.look;
      const L = this.ensure(b, true);
      if (fresh) this.send(b);
      let dirty = false;
      // rebuilt after a fire
      if (this.charredSeen.has(b.id) && !charred.has(b.id) && !v.burning?.includes(b.id)) {
        L.condition = 1; L.deco = []; L.flowers = false; L.sign = undefined; L.annex = (L.annex ?? []).filter((x) => x === "backofen");
        this.log(b, "Nach dem Brand neu aufgebaut");
        this.jobs = this.jobs.filter((j) => j.house !== b.id);
        dirty = true;
      }
      if (charred.has(b.id) || v.burning?.includes(b.id)) { this.charredSeen.add(b.id); continue; }
      this.charredSeen.delete(b.id);
      // expired decorations
      if (L.deco?.length) {
        const keep = L.deco.filter((d) => d.until > day);
        if (keep.length !== L.deco.length) { L.deco = keep.length ? keep : undefined; dirty = true; }
      }
      // family change (new owners)
      const hh = this.household(b);
      const fam = hh.length ? this.famOf(b, L) : L.family;
      if (fam && fam !== L.family && this.adults(b).length) { L.family = fam; this.log(b, `Familie ${fam} wohnt nun hier`); dirty = true; }
      // decay
      const old = L.condition;
      L.condition = Math.round(clamp(L.condition - this.decayRate(b, hh), 0.05, 1) * 10000) / 10000;
      const q = (x: number) => Math.floor(x * 20);
      if (q(L.condition) !== q(old)) dirty = true; // client re-renders in 5 % steps
      this.reportDecay(b, L);
      if (dirty) this.send(b);
    }
    // works in progress
    for (const j of [...this.jobs]) {
      j.done++;
      if (j.done >= j.days) { this.jobs.splice(this.jobs.indexOf(j), 1); this.finish(j); }
    }
    // decisions
    for (const b of this.houses()) {
      if ((this.next[b.id] ?? 0) > day) continue;
      this.next[b.id] = day + r.int(20, 34);
      if (this.blocked(b.id) || this.jobs.some((j) => j.house === b.id)) continue;
      this.decide(b);
    }
  }

  private decayRate(b: Building, hh: Agent[]) {
    const s = this.s, L = b.look!;
    let k = 0.0011;
    if (!hh.length) k *= 2.2;
    else {
      const ad = hh.filter((a) => s.age(a) >= 18);
      const w = ad.reduce((t, a) => t + Math.max(0, a.coins), 0);
      if (w < 60) k *= 1.5;
      if (ad.length && ad.every((a) => s.age(a) > 62)) k *= 1.4;
      const mood = hh.reduce((t, a) => t + a.mood, 0) / hh.length;
      if (mood < -0.2) k *= 1.3;
    }
    if (L.tier >= 3) k *= 0.8;            // stone lasts
    if (!L.roof && L.tier === 0) k *= 1.15; // thatch
    const season = s.season();
    if (season === "winter") k *= 1.4; else if (season === "autumn") k *= 1.15;
    if (s.stormUntil > s.T) k *= 2;
    return k;
  }

  private reportDecay(b: Building, L: HouseLook) {
    const s = this.s, seen = this.lowSeen[b.id] ?? 1;
    if (L.condition > 0.6 && seen < 1) { delete this.lowSeen[b.id]; return; }
    const ids = this.household(b).map((a) => a.info.id).slice(0, 2);
    if (L.condition < 0.5 && seen > 0.5) {
      this.lowSeen[b.id] = 0.5;
      this.log(b, "Moos auf dem Dach, die Farbe blättert");
      this.c("verfall");
      s.story(`verfall:${b.id}`, 40, "misc", s.rng.pick([
        `Auf dem Dach von ${b.name} wächst Moos, die Farbe an den Läden blättert ab.`,
        `${b.name} wirkt vernachlässigt: Moos auf den Ziegeln, ein Fensterladen hängt schief.`,
      ]), ids, 0);
    } else if (L.condition < 0.3 && seen > 0.3) {
      this.lowSeen[b.id] = 0.3;
      this.log(b, "Das Haus verfällt zusehends");
      this.c("verfall");
      s.story(`verfall:${b.id}`, 40, "misc", `${b.name} verfällt zusehends. ${this.household(b).length ? `Der Familie ${L.family} fehlt das Geld für eine Ausbesserung.` : "Niemand wohnt mehr darin."}`, ids, 0);
    }
  }

  // ------------------------------------------------------------------ decisions
  private options(b: Building, hh: Agent[]): Opt[] {
    const s = this.s, L = b.look!;
    const money = this.wealth(b);
    const budget = money - 25;
    const o: Opt[] = [];
    const press = (this.pressure.get(b.id) ?? -1) >= this.day() ? 1.7 : 1;
    const paintAge = this.daysSince(L, /gestrichen/);
    if (L.condition < 0.75) {
      const cost = Math.round(6 + 30 * (1 - L.condition));
      if (cost <= budget) o.push({ key: "reparieren", cost, days: L.condition < 0.4 ? 3 : 2, nails: 30, de: `Das Haus ausbessern (Dach flicken, Läden richten), kostet ${cost} Taler`, w: (1 - L.condition) * 3.5, doing: "bessert das Dach aus" });
    }
    if (12 <= budget && paintAge > 90) o.push({ key: "streichen", cost: 12, days: 1, de: "Fensterläden und Tür frisch streichen (12 Taler)", w: 0.5 * press + (L.condition < 0.85 ? 0.3 : 0), doing: "streicht die Fensterläden" });
    if (!L.flowers && 5 <= budget && s.season() !== "winter") o.push({ key: "blumen", cost: 5, days: 1, de: "Blumenkästen vor die Fenster hängen (5 Taler)", w: 0.55 * press, doing: "hängt Blumenkästen vor die Fenster" });
    // Zunftzeichen
    for (const a of hh) {
      const sg = SIGN[a.info.job];
      if (!sg || L.sign === sg.key || s.age(a) < 18) continue;
      if (15 <= budget) o.push({ key: "zeichen", what: sg.key, cost: 15, days: 1, iron: 1, de: `Ein Zunftzeichen über die Tür hängen: ${sg.de} (15 Taler)`, w: L.sign ? 0.3 : 1.1, doing: "hängt ein Zunftzeichen auf" });
      break;
    }
    // annexes
    const ann = L.annex ?? [];
    const bigN = ann.filter((x) => BIG.has(x)).length;
    for (const k of ["holz", "schuppen", "backofen", "stall", "anbau"]) {
      if (ann.includes(k) || (BIG.has(k) && bigN >= 2)) continue;
      const A = ANNEX[k]!;
      if (A.cost > budget * (k === "holz" ? 1 : 0.6)) continue;
      const w = k === "holz" ? 0.45 : (0.25 + Math.min(1, money / 600) * 0.6) * press;
      o.push({ key: "anbau", what: k, cost: A.cost, days: A.days, nails: A.nails, de: `${A.de[0]!.toUpperCase()}${A.de.slice(1)} (${A.cost} Taler)`, w, doing: A.doing });
      break; // one annex at a time, in this order of ambition
    }
    // second storey
    const floors = L.floors ?? defaultFloors(b, L);
    if (floors === 1 && L.tier >= 1 && 170 <= budget * 0.6) o.push({ key: "stockwerk", cost: 170, days: 5, nails: 120, de: "Ein zweites Stockwerk aufsetzen (170 Taler)", w: 0.35 + Math.min(0.8, money / 1500) * press, doing: "zimmert am neuen Stockwerk" });
    // new roof
    if (L.tier === 0 && !L.roof && 80 <= budget * 0.7) o.push({ key: "dach", cost: 80, days: 3, nails: 60, de: "Das Strohdach durch ein Ziegeldach ersetzen (80 Taler)", w: 0.6 + (L.condition < 0.6 ? 0.4 : 0), doing: "deckt das Dach mit Ziegeln" });
    // plot
    const plot = L.plot ?? [];
    const cand = ["garten", "obstbaum", "beet", "bank", ...(L.tier >= 2 ? ["brunnen"] : [])].filter((k) => !plot.includes(k));
    if (cand.length && plot.length < 3 && 4 <= budget) {
      const k = cand[this.hash(b.id + plot.length) % cand.length]!;
      const cost = k === "brunnen" ? 45 : 4;
      if (cost <= budget * 0.6) o.push({ key: "hof", what: k, cost, days: k === "brunnen" ? 3 : 1, de: `${PLOT[k]!.de[0]!.toUpperCase()}${PLOT[k]!.de.slice(1)} (${cost} Taler)`, w: 0.4, doing: k === "garten" ? "gräbt einen Gemüsegarten um" : k === "brunnen" ? "gräbt einen Brunnen" : "werkelt im Hof" });
    }
    return o;
  }

  private daysSince(L: HouseLook, re: RegExp) {
    const e = L.log?.find((x) => re.test(x.t));
    if (!e) return 999;
    return (this.s.year() - e.y) * DAYS_PER_YEAR + (this.s.time().day - e.d);
  }

  private decide(b: Building) {
    const s = this.s, r = s.rng;
    const hh = this.household(b);
    const ad = hh.filter((a) => s.age(a) >= 18);
    if (!ad.length) return;
    const opts = this.options(b, hh);
    if (!opts.length) return;
    const head = [...ad].sort((p, q) => q.coins - p.coins)[0]!;
    const mood = hh.reduce((t, a) => t + a.mood, 0) / hh.length;
    const allOld = ad.every((a) => s.age(a) > 62);
    const L = b.look!;
    this.c("decisions");
    const rule = (): Opt | null => {
      let wn = 3;
      if (mood < -0.15) wn *= 2;
      if (allOld) wn *= 1.6;
      if (head.info.temperament.anxiety > 0.7) wn *= 1.3;
      const items: (Opt | null)[] = [null, ...opts];
      const fix = L.condition < 0.5; // first repair, then the rest
      return r.weighted(items, (x) => (x ? x.w * (fix && x.key !== "reparieren" ? 0.3 : 1) : wn));
    };
    const apply = (o: Opt | null, ai: boolean) => {
      if (!o) { this.c("nichts"); return; }
      // still valid? (async answer)
      if (!b.look || this.blocked(b.id) || this.jobs.some((j) => j.house === b.id)) return;
      if (this.wealth(b) - 25 < o.cost) return;
      this.start(b, o, head, ai);
    };
    const ai = s.ai;
    if (ai && s.speed <= 60) {
      const crit: Record<string, string> = { nichts: "Nichts am Haus machen und das Geld sparen" };
      for (const o of opts) crit[o.key + (o.what ? "_" + o.what : "")] = o.de;
      const lage = `Familie ${L.family}: ${ad.length} Erwachsene, ${hh.length - ad.length} Kinder, zusammen ${Math.round(this.wealth(b))} Taler. ` +
        `Zustand des Hauses: ${condDe(L.condition)}. ${L.annex?.length ? `Schon vorhanden: ${L.annex.map((x) => ANNEX_NAME[x] ?? x).join(", ")}. ` : ""}` +
        `${(this.pressure.get(b.id) ?? -1) >= this.day() ? "Die Nachbarn haben gerade ihr Haus verschönert. " : ""}`;
      ai.chooseLater(head, `${lage}${head.info.name} überlegt, ob die Familie in diesen Tagen etwas am Haus tut. Was ist vernünftig und passt zu ${head.info.sex === "f" ? "ihr" : "ihm"}?`, crit, (k) => {
        if (k === undefined) { apply(rule(), false); return; }
        if (k === "nichts") { apply(null, true); return; }
        apply(opts.find((o) => o.key + (o.what ? "_" + o.what : "") === k) ?? rule(), true);
      });
    } else apply(rule(), false);
  }

  private start(b: Building, o: Opt, head: Agent, ai: boolean) {
    const s = this.s, L = b.look!;
    // materials: nails / iron from the smithy module if present (see docs/haeuser.md), else bought for coins
    let extra = 0;
    const sm = (s as any).smithy, goods = (s as any).goods;
    const take = (k: string, alt: string, n: number) => {
      try {
        if (typeof sm?.take === "function" && sm.take(k, n)) return true;
        if (typeof goods?.take === "function" && (goods.take(k, n) || goods.take(alt, n))) return true;
      } catch { /* other module's business */ }
      return false;
    };
    let fromSmithy = false;
    if (o.nails) { if (take("naegel", "nails", o.nails)) fromSmithy = true; else extra += Math.ceil(o.nails * 0.1); }
    if (o.iron) { if ((typeof sm?.have !== "function" || sm.have("eisen") >= 4) && take("eisen", "iron", o.iron)) fromSmithy = true; else extra += 3; }
    const cost = o.cost + extra;
    this.pay(b, cost, fromSmithy ? (o.nails ?? 0) * 0.15 + (o.iron ?? 0) * 3 : 0);
    this.jobs.push({ house: b.id, kind: o.key, what: o.what, days: o.days, done: 0, lastDay: -1, doing: o.doing });
    L.work = workDe(o);
    this.c("start:" + o.key + (o.what ? ":" + o.what : ""));
    this.c(ai ? "ai" : "rule");
    this.c("spent", cost);
    if (o.days >= 3) s.remember(head, `Wir haben ${o.de.replace(/ \(.*\)$/, "").replace(/^\w/, (c) => c.toLowerCase())} begonnen. Das kostet, aber es lohnt sich.`);
    this.send(b);
  }

  /** household pays; part of the money stays in the village (woodcutters, smiths, stone) */
  private pay(b: Building, cost: number, smithShare: number) {
    const s = this.s;
    const ad = this.adults(b).filter((a) => a.coins > 0);
    const tot = ad.reduce((t, a) => t + a.coins, 0);
    if (tot <= 0) return;
    for (const a of ad) a.coins = Math.max(0, a.coins - cost * (a.coins / tot));
    const liv = s.living();
    const wc = liv.filter((a) => a.info.job === "woodcutter");
    const sm = liv.filter((a) => a.info.job === "smith");
    if (wc.length) s.rng.pick(wc).coins += cost * 0.35;
    const smithPay = smithShare > 0 ? smithShare : cost * 0.1;
    if (sm.length) s.rng.pick(sm).coins += Math.min(cost * 0.5, smithPay);
  }

  private finish(j: HJob) {
    const s = this.s, r = s.rng;
    const b = s.bById.get(j.house);
    if (!b?.look) return;
    const L = b.look;
    L.work = undefined;
    const fam = L.family ?? b.name;
    const ids = this.household(b).map((a) => a.info.id).slice(0, 3);
    let text = "", notable = 0;
    switch (j.kind) {
      case "reparieren":
        L.condition = clamp(Math.max(L.condition, 0.55) + 0.4, 0, 1);
        delete this.lowSeen[b.id];
        this.log(b, "Ausgebessert: Dach geflickt, Läden gerichtet");
        text = r.pick([`Familie ${fam} hat ihr Haus ausgebessert: Das Dach ist geflickt, die Läden hängen wieder gerade.`, `An ${b.name} wurde gehämmert: Das Haus ist wieder in Schuss.`]);
        notable = 0.5;
        break;
      case "streichen":
        L.paint = (L.paint ?? 0) + 1;
        L.condition = clamp(L.condition + 0.12);
        this.log(b, "Fensterläden und Tür frisch gestrichen");
        text = r.pick([`Familie ${fam} hat ihr Haus frisch gestrichen.`, `Neue Farbe an ${b.name}: Läden und Tür leuchten frisch gestrichen.`]);
        notable = 0.6;
        break;
      case "blumen":
        L.flowers = true;
        this.log(b, "Blumenkästen vor die Fenster gehängt");
        text = `Vor den Fenstern von ${b.name} blühen jetzt Blumenkästen.`;
        notable = 0.4;
        break;
      case "zeichen": {
        L.sign = j.what;
        const sg = Object.values(SIGN).find((x) => x.key === j.what);
        this.log(b, `Zunftzeichen aufgehängt: ${sg?.de.replace(/^(ein|eine|zwei) /, "") ?? "Schild"}`);
        const who = this.household(b).find((a) => SIGN[a.info.job]?.key === j.what);
        text = `Am Haus ${who ? `von ${who.info.name}` : `der Familie ${fam}`} ${sg?.pl ? "hängen" : "hängt"} nun ${sg?.de ?? "ein Zunftzeichen"} über der Tür.`;
        notable = 0.5;
        break;
      }
      case "anbau": {
        const A = ANNEX[j.what!]!;
        L.annex = [...(L.annex ?? []), j.what!];
        this.log(b, A.log);
        text = j.what === "holz" ? "" : r.pick([`Familie ${fam} hat ${A.done}.`, `${b.name} wächst: Die Familie hat ${A.done}.`]);
        notable = j.what === "holz" ? 0 : 1;
        break;
      }
      case "stockwerk":
        L.floors = 2;
        L.condition = clamp(L.condition + 0.2);
        this.log(b, "Ein zweites Stockwerk aufgesetzt");
        text = `${b.name} hat ein zweites Stockwerk bekommen. Familie ${fam} hat nun mehr Platz.`;
        notable = 1.5;
        break;
      case "dach":
        L.roof = "ziegel";
        L.condition = clamp(L.condition + 0.25);
        this.log(b, "Neues Ziegeldach statt Stroh");
        text = `Familie ${fam} hat das alte Strohdach durch ein Ziegeldach ersetzt.`;
        notable = 1.2;
        break;
      case "hof": {
        const P = PLOT[j.what!]!;
        L.plot = [...(L.plot ?? []), j.what!];
        this.log(b, P.log);
        text = j.what === "brunnen" ? `Familie ${fam} hat ${P.done}.` : "";
        notable = j.what === "brunnen" ? 1 : 0.2;
        break;
      }
    }
    this.c("done:" + j.kind);
    // chronicle: notable works only, and at most one house story every 4 days
    if (text && notable >= 0.5 && this.lastStory + 4 <= this.day() && s.story(`haus:${b.id}:${j.kind}`, 25, "misc", text, ids, 0)) this.lastStory = this.day();
    // the household is proud
    for (const a of this.household(b)) if (s.age(a) >= 12) { a.mood = clamp(a.mood + 0.05 * (1 + notable), -1, 1); }
    if (notable >= 0.5) this.neighbours(b, notable);
    this.send(b);
  }

  /** neighbours notice: admiration or envy (life.ts envy), and some want to keep up */
  private neighbours(b: Building, notable: number) {
    const s = this.s, r = s.rng, L = b.look!;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const myW = this.wealth(b);
    const near = this.houses().filter((o) => o !== b && Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) < 8);
    const owner = [...this.adults(b)].sort((p, q) => q.coins - p.coins)[0];
    let n = 0;
    for (const o of r.shuffle(near)) {
      if (n >= 3) break;
      const ad = this.adults(o);
      if (!ad.length) continue;
      const a = r.pick(ad);
      n++;
      const theirW = this.wealth(o);
      const t = a.info.temperament;
      const envyP = clamp((theirW < myW * 0.6 ? 0.25 : 0.05) + t.stubbornness * 0.15 - a.info.conscience * 0.15 + ((a.life?.envy ?? 0) * 0.3));
      if (r.chance(envyP) && s.figures.kindOf(a) !== "engel" /* [Engel/Dämon] the pilgrim envies no one */) {
        this.c("neid");
        s.setEmotion(a, "anger", 0.25 + 0.1 * notable);
        if (owner) s.setRel(a, owner, (a.rel[owner.info.id] ?? 0) - 0.03 * notable);
        if (a.life) { a.life.envy = clamp(a.life.envy + 0.04 * notable); if (owner && a.life.envy > 0.15) a.life.envyOf = owner.info.id; }
        s.remember(a, `Die ${L.family} protzen mit ihrem Haus. Woher haben die das Geld?`);
        if (notable >= 1 && owner) s.story(`hausneid:${a.info.id}`, 40, "conflict", `${a.info.name} tuschelt über das herausgeputzte Haus der Familie ${L.family}.`, [a.info.id, owner.info.id], 0);
      } else {
        this.c("bewunderung");
        s.setEmotion(a, r.chance(0.5) ? "joy" : "curious", 0.2 + 0.1 * notable);
        if (owner) s.setRel(a, owner, (a.rel[owner.info.id] ?? 0) + 0.02 * notable);
        s.remember(a, `Das Haus der ${L.family} ist schön geworden.`);
        // keeping up with the neighbours
        if (theirW > 60 && r.chance(0.5)) { this.pressure.set(o.id, this.day() + 20); this.next[o.id] = Math.min(this.next[o.id] ?? 0, this.day() + r.int(2, 6)); }
      }
    }
  }

  // ------------------------------------------------------------------ test/debug
  summary() {
    const hs = this.houses().filter((b) => b.look);
    const avg = hs.reduce((t, b) => t + b.look!.condition, 0) / Math.max(1, hs.length);
    const f = (k: string) => Math.round(this.cnt[k] ?? 0);
    const starts = Object.entries(this.cnt).filter(([k]) => k.startsWith("done:")).map(([k, v]) => `${k.slice(5)} ${v}`).join(", ");
    return `houses ${hs.length} cond avg ${avg.toFixed(2)} min ${Math.min(...hs.map((b) => b.look!.condition)).toFixed(2)} | decisions ${f("decisions")} nichts ${f("nichts")} ai ${f("ai")} rule ${f("rule")} | done: ${starts} | spent ${f("spent")} | trauer ${f("trauer")} kranz ${f("kranz")} taufe ${f("taufe")} girl ${f("girlanden")} verfall ${f("verfall")} | neid ${f("neid")} bew ${f("bewunderung")} worktasks ${f("worktasks")}`;
  }
}

/** default storeys when look.floors is unset — MUST match client/three/models/house.ts */
export function defaultFloors(b: Building, L: HouseLook): 1 | 2 {
  if (L.tier === 0) return 1;
  let h = 2166136261;
  const str = b.id + b.name;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100) < (L.tier >= 2 ? 80 : 55) ? 2 : 1;
}

function condDe(c: number) { return c > 0.85 ? "sehr gut" : c > 0.65 ? "ordentlich" : c > 0.45 ? "etwas heruntergekommen" : c > 0.25 ? "schlecht, Moos und schiefe Läden" : "baufällig"; }
function workDe(o: Opt) {
  switch (o.key) {
    case "reparieren": return "Ausbesserung";
    case "streichen": return "Anstrich";
    case "blumen": return "Blumenkästen";
    case "zeichen": return "Zunftzeichen";
    case "anbau": return ANNEX_NAME[o.what!] ?? "Anbau";
    case "stockwerk": return "zweites Stockwerk";
    case "dach": return "neues Ziegeldach";
    case "hof": return PLOT[o.what!]?.done.replace(/^einen? /, "").replace(/ \w+$/, "") ?? "Hof";
  }
  return o.key;
}
