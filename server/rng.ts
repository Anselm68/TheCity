// Deterministic, serialisable PRNG (mulberry32) plus small helpers.

export class Rng {
  constructor(public state: number) {}
  /** float in [0,1) */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)); } // inclusive
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]!; }
  /** approx. normal distribution (mean 0, sd 1) */
  gauss(): number { let s = 0; for (let i = 0; i < 6; i++) s += this.next(); return (s - 3) / 0.7071; }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [arr[i], arr[j]] = [arr[j]!, arr[i]!]; }
    return arr;
  }
  weighted<T>(items: readonly T[], weight: (t: T) => number): T {
    let sum = 0; for (const it of items) sum += Math.max(0, weight(it));
    let r = this.next() * sum;
    for (const it of items) { r -= Math.max(0, weight(it)); if (r <= 0) return it; }
    return items[items.length - 1]!;
  }
}

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** [Reaktion] how strongly agents react to each other (beliefs, relations, anger, feuds). 1 = original; THECITY_REAKTION overrides */
export const REAKTION = Number(process.env.THECITY_REAKTION ?? 1.5) || 1.5;
