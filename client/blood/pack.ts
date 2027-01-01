// [Blood] Packs protocol data (shared/protocol.ts) into the flat arrays the Blood renderer reads.
// Layouts must match render/world.blood (buildings, props, terrain codes) and render/people.blood
// (agent records). No scene logic here — only data conversion.
import type { AgentInfo, AgentState, Building, Season, Terrain, WorldMap } from "../../shared/protocol.ts";

export const TERRAIN: Record<Terrain, number> = {
  grass: 0, meadow: 1, forest: 2, water: 3, sand: 4, rock: 5, field: 6, road: 7, plaza: 8,
};
export const KINDS = [
  "house", "church", "tavern", "market", "farm", "mill", "bakery", "smithy", "woodcutter", "well", "school", "graveyard",
  "mine", "kiln", "smelter", "brickworks", "limekiln", "glassworks", "baustelle", "altar", "kollegium",
  "schulhaus", "kornhaus", "gerberei", "wassermuehle", "badehaus", "steinbruecke", "buecherei", "spital", "rathaus",
] as const;
export const PROPS = ["tree_oak", "tree_pine", "bush", "stone", "flowers", "wheat", "stump"] as const;
export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

export const BS = 20; // building record stride
export const AG = 16; // agent record stride
export const AS = 10;  // agent state stride (Blood-owned)

/** FNV-1a, reduced to 24 bits so it survives the trip through a float. */
export function seed24(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return (h ^ (h >>> 24)) & 0xffffff;
}

export function hexColor(css: string | undefined, fallback = 0x808080): number {
  if (!css) return fallback;
  const m = /^#?([0-9a-f]{6})$/i.exec(css.trim());
  if (m) return parseInt(m[1]!, 16);
  const s = /^#?([0-9a-f]{3})$/i.exec(css.trim());
  if (s) { const [r, g, b] = s[1]!.split("").map((c) => parseInt(c + c, 16)); return (r! << 16) | (g! << 8) | b!; }
  return fallback;
}

export function packMap(map: WorldMap) {
  const n = map.width * map.height;
  const terrain = new Uint8Array(n);
  const elev = new Float32Array(n);
  for (let i = 0; i < n; i++) { terrain[i] = TERRAIN[map.terrain[i]!] ?? 0; elev[i] = map.elevation[i] ?? 0; }
  const props = new Float32Array(map.props.length * 4);
  map.props.forEach((p, i) => {
    props[i * 4] = Math.max(0, PROPS.indexOf(p.kind));
    props[i * 4 + 1] = p.x; props[i * 4 + 2] = p.y; props[i * 4 + 3] = p.v;
  });
  return { terrain, elev, props };
}

const ROOF: Record<string, number> = { ziegel: 1, schiefer: 2 };
const ANNEX = ["schuppen", "stall", "anbau", "backofen", "holz"];
const PLOT = ["garten", "obstbaum", "bank", "brunnen", "beet", "fass"];
const bits = (xs: string[] | undefined, names: string[]) => (xs ?? []).reduce((m, x) => { const i = names.indexOf(x); return i >= 0 ? m | (1 << i) : m; }, 0);
export function packBuildings(bs: Building[]): Float32Array {
  const out = new Float32Array(bs.length * BS);
  bs.forEach((b, i) => {
    const o = i * BS, L = b.look;
    out[o] = b.x; out[o + 1] = b.y; out[o + 2] = b.w; out[o + 3] = b.h;
    out[o + 4] = b.door.x; out[o + 5] = b.door.y;
    out[o + 6] = Math.max(0, KINDS.indexOf(b.kind as (typeof KINDS)[number]));
    out[o + 7] = seed24(b.id + b.name);
    out[o + 8] = L ? L.tier : -1;
    out[o + 9] = L ? L.condition : 1;
    out[o + 10] = L?.floors ?? 0;
    out[o + 11] = L?.roof ? ROOF[L.roof] ?? 0 : 0;
    out[o + 12] = L?.paint ?? 0;
    out[o + 13] = L?.flowers ? 1 : 0;
    out[o + 14] = b.stufe ?? 0;
    out[o + 15] = b.construction ?? -1;
    out[o + 16] = b.altar?.stufe ?? 0;
    out[o + 17] = b.altar?.ruine ? 1 : 0;
    out[o + 18] = bits(L?.annex, ANNEX); // [Blood WP2] bit masks, decoded in render/houses.blood (A_*, P_*)
    out[o + 19] = bits(L?.plot, PLOT);
  });
  return out;
}

const FACING: Record<AgentState["facing"], number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
const ACT = ["sleeping", "walking", "working", "eating", "praying", "drinking", "talking", "trading", "exploring", "learning", "idle", "mourning"];

/** One agent record (AG floats) at `o`. t0 in renderer seconds. */
export function packAgent(out: Float32Array, o: number, info: AgentInfo, st: AgentState | undefined,
  from: [number, number], to: [number, number], t0: number, visible: boolean, year: number) {
  out[o] = from[0]; out[o + 1] = from[1]; out[o + 2] = to[0]; out[o + 3] = to[1]; out[o + 4] = t0;
  const age = year - info.birthYear;
  let f = 0;
  if (visible) f |= 1;
  if (st?.moving) f |= 2;
  if (info.sex === "f") f |= 4;
  if (age < 13) f |= 8;
  if (age >= 62) f |= 16;
  if (info.look.hat) f |= 32;
  out[o + 5] = f;
  out[o + 6] = st ? FACING[st.facing] : 0;
  out[o + 7] = (seed24(info.id) & 0xffff) / 65535;
  out[o + 8] = hexColor(info.look.skin, 0xe0b090);
  out[o + 9] = age >= 62 ? 0xd8d4cc : hexColor(info.look.hair, 0x5a3a20);
  out[o + 10] = hexColor(info.look.shirt, 0x7a5a3a);
  out[o + 11] = hexColor(info.look.pants, 0x4a3a2a);
  out[o + 12] = hexColor(info.look.hat, 0x6a4a2a);
  out[o + 13] = st ? Math.max(0, ACT.indexOf(st.activity)) : 0;
  out[o + 14] = 0;
  out[o + 15] = 0;
}
