// [Blood] [Geld] data packing for render/fx_money.blood (fx section k = 8): decay levels, foundations
// (Stiftungen), festival bunting and the tents of quartered soldiers (Stats.geld.fx + Stats.entw.fx).
import { S } from "../state.ts";

const K = 8, HEADER = 16;
const STIFT: Record<string, number> = { denkmal: 1, brunnenfigur: 2, kirchenfenster: 4, glocke: 8, ratsuhr: 16 };
// screenshot / debug overrides: ?fxdemo=wear,fest,tents,stift
const DEMO = new Set((new URLSearchParams(location.search).get("fxdemo") ?? "").split(","));
const level = (c: number) => (c < 0.3 ? 2 : c < 0.6 ? 1 : 0);

/** Pack the section at fx[at..]; writes fx[2k], fx[2k+1]; returns floats used. */
export function packMoney(fx: Float32Array, at: number): number {
  const g = S.stats?.geld?.fx, e = S.stats?.entw?.fx;
  if ((!g && !DEMO.size) || at + HEADER > fx.length || !S.map) { fx[2 * K] = 0; fx[2 * K + 1] = 0; return 0; }
  fx.fill(0, at, at + HEADER);
  fx[at] = e?.cx ?? S.map.width / 2;
  fx[at + 1] = e?.cy ?? S.map.height / 2;
  fx[at + 2] = e?.R ?? 14;
  fx[at + 3] = g?.fest || DEMO.has("fest") ? 1 : 0;
  fx[at + 4] = DEMO.has("tents") ? 4 : g?.soldiers ? Math.min(4, Math.ceil(g.soldiers / 2)) : 0;
  let bits = 0;
  for (const s of g?.stift ?? []) bits |= STIFT[s] ?? 0;
  if (DEMO.has("stift")) bits = 31;
  fx[at + 5] = bits;
  const wear = g?.wear ?? {};
  const forced = DEMO.has("wear");
  fx[at + 6] = forced ? 2 : level(wear.stadtmauer ?? 1);
  fx[at + 7] = forced ? 2 : level(wear.steinwege ?? 1);
  let o = at + HEADER, n = 0;
  S.buildings.forEach((b, i) => {
    if (!b.id.startsWith("bEntw_") || o + 2 > fx.length) return;
    const l = forced ? 2 : level(wear[b.id.slice(6)] ?? 1);
    if (!l) return;
    fx[o] = i; fx[o + 1] = l; o += 2; n++;
  });
  fx[at + 8] = n;
  fx[2 * K] = at; fx[2 * K + 1] = o - at;
  return o - at;
}
