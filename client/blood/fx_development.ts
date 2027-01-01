// [Blood] Packs the village development switches (Stats.entw.fx, server/entwicklung.ts) into the fx
// section of module k = 9 (render/fx_development.blood): [flags, wagons, lit, era].
// flags: 1 paved, 2 lanterns, 4 wall, 8 wallDone, 16 market, 32 bridge. All geometry is built in Blood.
import type { EntwView } from "../../shared/protocol.ts";
import { FXK, writeSection } from "./fxbuf.ts";

export const FX_DEVELOPMENT_K = FXK.development;

// screenshot / debug override: ?entw=paved,lanterns,wall,walldone,market,bridge,wagons3,lit0.5 (or "all", "none")
const T_ENTW = typeof location !== "undefined" ? new URLSearchParams(location.search).get("entw") : null;

export function packDevelopment(fx: Float32Array, at: number, entw: EntwView | undefined): number {
  const f = entw?.fx;
  let flags = 0, wagons = 0, lit = 1, era = 0;
  if (f) {
    flags = (f.paved ? 1 : 0) | (f.lanterns ? 2 : 0) | (f.wall ? 4 : 0) | (f.wallDone ? 8 : 0) | (f.market ? 16 : 0) | (f.bridge ? 32 : 0);
    wagons = f.wagons ?? 0; lit = f.lit ?? 1; era = f.era ?? 0;
  }
  if (T_ENTW !== null) {
    const t = T_ENTW.split(",");
    const all = t.includes("all");
    flags = all ? 63 : t.includes("none") ? 0 : flags;
    const bit = (k: string, b: number) => { if (t.includes(k)) flags |= b; };
    bit("paved", 1); bit("lanterns", 2); bit("wall", 4); bit("walldone", 12); bit("market", 16); bit("bridge", 32);
    const w = t.find((x) => x.startsWith("wagons")); if (w) wagons = Number(w.slice(6)) || 0; else if (all) wagons = 3;
    const l = t.find((x) => x.startsWith("lit")); if (l) lit = Number(l.slice(3));
  }
  return writeSection(fx, FX_DEVELOPMENT_K, at, [flags, wagons, lit, era]);
}
