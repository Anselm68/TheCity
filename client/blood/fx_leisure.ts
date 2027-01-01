// [Blood] Leisure gatherings → fx section k = 3 for render/fx_leisure.blood (records [kind, x, groundY, z, n]).
// fx sections: header table + chained offsets (fxbuf.ts).
import type { FreizeitView } from "../../shared/protocol.ts";
import { FXK, writeSection } from "./fxbuf.ts";

const KIND: Record<string, number> = { kegeln: 1, tanz: 2, kinder: 3 };
export function packLeisure(fx: Float32Array, at: number, v: FreizeitView | undefined, height: (x: number, z: number) => number): number {
  const out: number[] = [];
  for (const g of v?.gatherings ?? []) {
    const k = KIND[g.kind];
    if (!k || out.length >= 12 * 5) continue;
    const x = g.kind === "tanz" ? g.x + 0.2 : g.x, z = g.kind === "tanz" ? g.y + 0.2 : g.y;
    out.push(k, x, height(x, z), z, g.n);
  }
  return writeSection(fx, FXK.leisure, at, out);
}
