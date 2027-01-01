// [Blood] Packs guild state into the fx section of module k = 5 (render/fx_guilds.blood):
// [nWatch, irrlicht, nebel, fehlschlag, watchman agent slots…]. Watchmen = job "watchman", outdoors,
// awake; Blood decides whether it is dark enough to light the lantern. Data packing only.
import type { GildenView } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { FXK, writeSection } from "./fxbuf.ts";

export const FX_GUILDS_K = FXK.guilds;
const MAX_WATCH = 24;

// screenshot / debug override: ?kfx=irrlicht,nebel,fehlschlag
const T_KFX = typeof location !== "undefined" ? new URLSearchParams(location.search).get("kfx")?.split(",") : undefined;

export function packGuilds(fx: Float32Array, at: number, agents: Map<string, AgentView>, slotOf: Map<string, number>, g: GildenView | undefined): number {
  const has = (k: string) => (T_KFX?.includes(k) || (g?.fx ?? []).some((f) => f.kind === k)) ? 1 : 0;
  const slots: number[] = [];
  for (const [id, a] of agents) {
    if (slots.length >= MAX_WATCH) break;
    if (a.info.job !== "watchman" || !a.seen || !a.st || a.st.inside || a.st.activity === "sleeping") continue;
    const s = slotOf.get(id);
    if (s === undefined || s < 0) continue;
    slots.push(s);
  }
  return writeSection(fx, FX_GUILDS_K, at, [slots.length, has("irrlicht"), has("nebel"), has("fehlschlag"), ...slots]);
}
