// [Blood] Discovered laws → fx section k = 7 for render/fx_knowledge.blood: one bitmask over the 17 visible
// effects (order = render/fx_knowledge.blood, same ids as client/three/wissen3d.ts WISSEN_FX).
import type { EntwView } from "../../shared/protocol.ts";
import { FXK, writeSection } from "./fxbuf.ts";

export const WISSEN_FX = ["fruchtfolge", "dreifelder", "schwerer_pflug", "rieselwiesen", "sense", "fischreuse", "raeuchern", "wildwechsel", "plenterschlag",
  "kleeweide", "bienenkorb", "pottasche", "nordstein", "saegemuehle", "tonroehren", "windrad", "hemmrad"] as const;
let forced: number | null = null;

export function packKnowledge(fx: Float32Array, at: number, v: EntwView | undefined): number {
  let mask = 0;
  if (v) {
    const known = new Set(v.tree.filter((h) => h.state === "bekannt" || h.state === "vergessen").map((h) => h.id));
    WISSEN_FX.forEach((id, i) => { if (known.has(id) || (id === "sense" && known.has("lederriemen"))) mask |= 1 << i; });
  }
  return writeSection(fx, FXK.knowledge, at, [forced ?? mask]);
}
// debug hook for screenshots: force a mask (null = live data)
if (typeof window !== "undefined") (window as unknown as { __fxKnowledge: unknown }).__fxKnowledge = { force: (m: number | null) => { forced = m; } };
