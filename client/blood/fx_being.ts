// [Blood] Higher being → fx section k = 4 for render/fx_being.blood: altar position and smoothed effect
// levels [x, groundY, z, aura, saeule, orakel, segen, fluch] (same rules as client/three/wesen3d.ts).
import type { Building, WesenView } from "../../shared/protocol.ts";
import { FXK, writeSection } from "./fxbuf.ts";

type Kind = "saeule" | "orakel" | "segen" | "fluch";
const level: Record<Kind, number> = { saeule: 0, orakel: 0, segen: 0, fluch: 0 };
let aura = 0;
let hold = false; // debug: keep forced levels

export function packBeing(fx: Float32Array, at: number, v: WesenView | undefined, byId: Map<string, Building>, dt: number, height: (x: number, z: number) => number): number {
  const b = v?.altarId ? byId.get(v.altarId) : undefined;
  let wantAura = 0;
  const want: Record<Kind, number> = { saeule: 0, orakel: 0, segen: 0, fluch: 0 };
  if (b && v && !v.ruine && v.phase !== "verschwunden") {
    wantAura = 0.2 + 0.55 * Math.min(1, v.believers / 25) + 0.25 * Math.min(1, v.macht / 2); // a lonely altar still glows a little
    for (const f of v.fx ?? []) want[f.kind] = Math.max(want[f.kind], Math.min(1, f.left / 40)); // fade over the last ~40 village minutes
  }
  if (!hold) aura += (wantAura - aura) * Math.min(1, dt * 0.8);
  if (!hold) for (const k of Object.keys(want) as Kind[]) level[k] += (want[k] - level[k]) * Math.min(1, dt * 1.5);
  if (!b) return writeSection(fx, FXK.being, at, []);
  const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
  return writeSection(fx, FXK.being, at, [cx, height(cx, cz), cz, aura, level.saeule, level.orakel, level.segen, level.fluch]);
}

/** debug hook for screenshots: force levels (e.g. all effects at once) */
export function forceBeing(l: Partial<Record<Kind | "aura", number>>) {
  hold = true;
  for (const k of Object.keys(l) as (Kind | "aura")[]) { if (k === "aura") aura = l.aura!; else level[k] = l[k]!; }
}
if (typeof window !== "undefined") (window as unknown as { __fxBeing: unknown }).__fxBeing = { forceBeing, level };
