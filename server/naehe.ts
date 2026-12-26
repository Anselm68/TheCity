// TheCity — "Nähe": quiet moments of tenderness between married couples (abstract, PG).
//
// Married adult couples who are both at home in the evening/night, get on well and are in a decent mood
// now and then share an intimate moment. Nothing is written anywhere (no chronicle, no memories, no speech):
// the only traces are a slightly better mood and bond, a soft "love" glow on both, a heart above the house
// on the client (`{ type: "heart" }`) and a slightly higher chance of a child in the birth roll (birthMult).
// Never children/minors: both partners must be adults (18+), married to each other and alive.
//
// sim.ts calls `naehe.step()` and uses `naehe.birthMult(f)` in the daily birth roll (both marked [Transport]).
import { MINUTES_PER_DAY, DAYS_PER_YEAR } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";

const CHECKS_PER_NIGHT = 8;        // 21:00 … 01:00 every 30 minutes
const BASE_NIGHT = 0.16;           // chance per night for a young, happy, loving couple
const MIN_GAP_DAYS = 2;

function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Naehe {
  private rnd: () => number;
  private lastSlot = -1;
  /** wife id → absolute day of the last moment (not persisted; only used for the birth roll and spacing) */
  private last = new Map<string, number>();
  stats = { moments: 0, nights: 0, couplesChecked: 0 };
  private nightSeen = -1;

  constructor(private s: Sim) { this.rnd = mulberry((s.seed ?? 1) * 31 + 7); }

  private age(a: Agent) { return ((a.deathAbs ?? this.s.T) - a.birthAbs) / (MINUTES_PER_DAY * DAYS_PER_YEAR); }

  /** couple-specific chance for tonight (0 if they are not both at home / not in the mood) */
  chanceTonight(f: Agent, m: Agent): number {
    const s = this.s;
    if (!f.alive || !m.alive || f.spouse !== m.info.id || m.spouse !== f.info.id) return 0;
    const af = this.age(f), am = this.age(m);
    if (af < 18 || am < 18) return 0;
    const home = f.info.homeId;
    if (m.info.homeId !== home || f.inside !== home || m.inside !== home) return 0;
    if (f.mournUntil > s.T || m.mournUntil > s.T || s.plagueUntil > s.T) return 0;
    const inj = (s.drama as unknown as { injured?: Record<string, number> }).injured ?? {};
    if ((inj[f.info.id] ?? 0) > s.T || (inj[m.info.id] ?? 0) > s.T) return 0;
    if (f.needs.hunger > 0.75 || m.needs.hunger > 0.75) return 0;
    const rel = ((f.rel[m.info.id] ?? 0) + (m.rel[f.info.id] ?? 0)) / 2;
    if (rel < 0.15) return 0;
    const mood = (f.mood + m.mood) / 2;
    if (mood < -0.25) return 0;
    const relF = clamp((rel - 0.15) / 0.6, 0, 1) ** 1.3;
    const ageAvg = (af + am) / 2;
    const ageF = ageAvg < 35 ? 1 : ageAvg < 50 ? 1 - (ageAvg - 35) * 0.035 : Math.max(0.12, 0.475 - (ageAvg - 50) * 0.02);
    const moodF = clamp(0.55 + mood * 0.7, 0.3, 1.2);
    const tired = (f.needs.energy + m.needs.energy) / 2 < 0.15 ? 0.5 : 1;
    return BASE_NIGHT * relF * ageF * moodF * tired;
  }

  step() {
    const s = this.s;
    const slot = Math.floor(s.T / 30);
    if (slot === this.lastSlot) return;
    this.lastSlot = slot;
    const h = s.hour();
    if (!(h >= 21 || h < 1)) return;
    const night = h < 12 ? s.dayAbs() - 1 : s.dayAbs();
    if (night !== this.nightSeen) { this.nightSeen = night; this.stats.nights++; }
    for (const f of s.living()) {
      if (f.info.sex !== "f" || !f.spouse) continue;
      const m = s.agents.get(f.spouse);
      if (!m) continue;
      const lastDay = this.last.get(f.info.id);
      if (lastDay !== undefined && night - lastDay < MIN_GAP_DAYS) continue;
      const pNight = this.chanceTonight(f, m);
      if (pNight <= 0) continue;
      this.stats.couplesChecked++;
      const p = 1 - Math.pow(1 - pNight, 1 / CHECKS_PER_NIGHT);
      if (this.rnd() >= p) continue;
      this.moment(f, m, night);
    }
  }

  private moment(f: Agent, m: Agent, night: number) {
    const s = this.s;
    this.last.set(f.info.id, night);
    this.stats.moments++;
    for (const [a, b] of [[f, m], [m, f]] as const) {
      a.mood = clamp(a.mood + 0.06, -1, 1);
      s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.012);
      a.needs.social = clamp(a.needs.social - 0.15);
      if (a.emotion === "calm" || a.intensity < 0.35) { a.emotion = "love"; a.shown = "love"; a.intensity = 0.3; }
    }
    s.outbox.push({ type: "heart", building: f.info.homeId });
  }

  /** multiplier for the daily birth roll of a married woman: a little higher after a recent moment */
  birthMult(f: Agent): number {
    const d = this.last.get(f.info.id);
    return d !== undefined && this.s.dayAbs() - d <= 4 ? 1.35 : 0.85;
  }
}
