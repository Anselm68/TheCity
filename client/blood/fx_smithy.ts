// [Blood] [Schmiede] data packing for render/fx_smithy.blood (fx section k = 1): Kohlenmeiler state,
// Erzgrube position, forging / mining flags. Geometry, smoke and sparks are all in Blood.
import { S } from "../state.ts";

const K = 1, SECTION = 16;
const PHASE: Record<string, number> = { schichten: 0, brennt: 1, kuehlt: 2 };
// screenshot / debug overrides: ?fxdemo=forging,mining,schichten,brennt,kuehlt,fire
const DEMO = new Set((new URLSearchParams(location.search).get("fxdemo") ?? "").split(","));

/** Pack the section at fx[at..]; writes fx[2k], fx[2k+1]; returns floats used. */
export function packSmithy(fx: Float32Array, at: number): number {
  if (at + SECTION > fx.length) { fx[2 * K] = 0; fx[2 * K + 1] = 0; return 0; }
  const v = S.stats?.smithy;
  fx.fill(0, at, at + SECTION);
  const m = v?.meiler;
  if (m) {
    const ph = DEMO.has("brennt") ? 1 : DEMO.has("kuehlt") ? 2 : DEMO.has("schichten") ? 0 : PHASE[m.phase] ?? 0;
    fx[at] = 1; fx[at + 1] = m.x; fx[at + 2] = m.y; fx[at + 3] = ph; fx[at + 4] = DEMO.has("schichten") ? 35 : m.wood; fx[at + 5] = m.fire || DEMO.has("fire") ? 1 : 0;
  }
  const p = v?.pit;
  if (p) { fx[at + 6] = 1; fx[at + 7] = p.x; fx[at + 8] = p.y; fx[at + 9] = p.mx; fx[at + 10] = p.my; }
  fx[at + 11] = v?.forging || DEMO.has("forging") ? 1 : 0;
  fx[at + 12] = miningNow() || DEMO.has("mining") ? 1 : 0;
  fx[2 * K] = at; fx[2 * K + 1] = SECTION;
  return SECTION;
}

/** a miner is working near the mine (the Haspel turns) */
function miningNow(): boolean {
  const m = S.buildings.find((b) => b.kind === "mine");
  if (!m) return false;
  for (const v of S.agents.values()) {
    if (v.info.job !== "miner" || !v.st || v.st.inside || v.st.activity !== "working") continue;
    if (Math.abs(v.x - m.x - m.w / 2) < 5 && Math.abs(v.y - m.y - m.h / 2) < 5) return true;
  }
  return false;
}
