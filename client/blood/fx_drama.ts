// [Blood] Packs drama state (VillageView: burning / charred houses, wolves) into the fx section of
// module k = 0 (render/fx_drama.blood): [nBurning, nCharred, nWolves, building indices…, wolf x, y …].
// Data packing only; all effects are drawn in Blood.
import type { Building, VillageView } from "../../shared/protocol.ts";
import { FXK, writeSection } from "./fxbuf.ts";

export const FX_DRAMA_K = FXK.drama;

// screenshot / debug overrides: ?fire=b4,b7&charred=b9&wolves=30,28 (wolf pack centre)
const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
const T_FIRE = q.get("fire")?.split(","), T_CHAR = q.get("charred")?.split(",");
const T_WOLF = q.get("wolves")?.split(",").map(Number);

export function packDrama(fx: Float32Array, at: number, v0: VillageView | undefined, buildings: Building[]): number {
  let v = v0;
  if (T_FIRE || T_CHAR || T_WOLF) {
    const wx = T_WOLF?.[0] ?? 0, wy = T_WOLF?.[1] ?? 0;
    v = { ...(v0 ?? {}), burning: T_FIRE ?? v0?.burning, charred: T_CHAR ?? v0?.charred,
      wolves: T_WOLF ? [{ x: wx, y: wy }, { x: wx + 1.6, y: wy + 0.8 }, { x: wx - 1.2, y: wy + 1.4 }, { x: wx + 0.4, y: wy - 1.5 }] : v0?.wolves } as VillageView;
  }
  const idx = new Map<string, number>();
  buildings.forEach((b, i) => idx.set(b.id, i));
  const burning = (v?.burning ?? []).map((id) => idx.get(id)).filter((i): i is number => i !== undefined).slice(0, 4);
  const charred = (v?.charred ?? []).map((id) => idx.get(id)).filter((i): i is number => i !== undefined).slice(0, 4 - burning.length);
  const wolves = (v?.wolves ?? []).slice(0, 12);
  const out: number[] = [burning.length, charred.length, wolves.length, ...burning, ...charred];
  for (const w of wolves) out.push(w.x, w.y);
  return writeSection(fx, FX_DRAMA_K, at, out);
}
