// [Blood] WP6 data packing for the nature and animal modules (render/nature.blood, render/fx_animals.blood).
// Only data conversion lives here:
//  • field states (EconomyView.fields, one char per field tile) → pseudo-props [20, x, y, code] appended to
//    the prop list of the scene build, so the crops (wheat / vegetables / fallow, height + colour) follow
//    the economy; `fieldsStale` tells the frame loop when a nature rebuild (mask 4) is due.
//  • dog owners → fx section k = 12 (fxbuf.ts header table), 8 floats per dog:
//    [x, y, z, heading (rad), moving 0/1, inside 0/1, colour 0xRRGGBB, 1]. Blood places the dog next to
//    its owner (or at the door while the owner is inside) and animates it.
import type { Building, WorldMap } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { FXK, writeSection } from "./fxbuf.ts";

const FIELD_CODE: Record<string, number> = { b: 1, p: 2, s: 3, g: 4, h: 5, r: 6, v: 7, f: 8, x: 9, w: 10 };
const P_FIELD = 20;
let builtFields = "";
let lastRebuild = 0;

/** Prop list plus one field-state pseudo-prop per field tile (unchanged if states are missing or out of step). */
export function withFieldProps(props: Float32Array, fields: string | undefined, map: WorldMap): Float32Array {
  builtFields = fields ?? "";
  if (!fields) return props;
  const cells: number[] = [];
  let j = 0;
  for (let i = 0; i < map.terrain.length; i++) {
    if (map.terrain[i] !== "field") continue;
    const code = FIELD_CODE[fields[j++] ?? ""] ?? 0;
    cells.push(P_FIELD, i % map.width, Math.floor(i / map.width), code);
  }
  if (j !== fields.length) return props; // map and states out of step (a new init follows)
  const out = new Float32Array(props.length + cells.length);
  out.set(props);
  out.set(cells, props.length);
  return out;
}

/** True when the field states differ from the ones in the last build (at most every 15 s). */
export function fieldsStale(fields: string | undefined, now: number): boolean {
  if (!fields || fields === builtFields || now - lastRebuild < 15000) return false;
  lastRebuild = now;
  return true;
}

// ---------------------------------------------------------------- dogs
const FX_SLOT = FXK.animals;
const STRIDE = 8;
const MAX_DOGS = 6;
const DOG_JOBS = new Set(["hunter", "watchman", "farmer", "woodcutter"]);
const DOG_COLOURS = [0x8a5a30, 0x3a302a, 0xd8b880, 0xf0e8dc, 0x6a4a30, 0xb07840];
const FACING: Record<string, number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
let owners: string[] = [];

function chooseOwners(agents: Map<string, AgentView>) {
  const homes = new Set<string>();
  owners = [];
  const ids = [...agents.keys()].sort();
  for (const id of ids) {
    const v = agents.get(id)!;
    if (!DOG_JOBS.has(v.info.job) || homes.has(v.info.homeId)) continue;
    homes.add(v.info.homeId);
    owners.push(id);
    if (owners.length >= MAX_DOGS) break;
  }
}

/** Pack the dog owners into the fx section (call after the agents were interpolated for this frame).
 *  `fxView` is called after all heights were sampled (a wasm call may grow memory and detach older views). */
export function packAnimals(fxView: () => Float32Array, at: number, agents: Map<string, AgentView>, buildingById: Map<string, Building>, heightAt: (x: number, z: number) => number): number {
  if (agents.size > 0 && (owners.length === 0 || owners.some((o) => !agents.has(o)))) chooseOwners(agents);
  const rec = new Float32Array(owners.length * STRIDE);
  owners.forEach((id, i) => {
    const o = i * STRIDE;
    const v = agents.get(id);
    if (!v?.st || !v.seen) return;
    const inside = v.st.inside ? buildingById.get(v.st.inside) : undefined;
    const x = inside ? inside.door.x + 0.5 : v.x;
    const z = inside ? inside.door.y + 0.75 : v.y;
    const moving = !inside && v.st.moving;
    // heading: direction of travel while walking (smoother than the 4-way facing), else the facing
    const dx = v.tx - v.fx, dz = v.ty - v.fy;
    const head = moving && Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : FACING[v.st.facing] ?? 0;
    rec[o] = x; rec[o + 1] = heightAt(x, z); rec[o + 2] = z; rec[o + 3] = head;
    rec[o + 4] = moving ? 1 : 0; rec[o + 5] = inside ? 1 : 0; rec[o + 6] = DOG_COLOURS[i % DOG_COLOURS.length]!; rec[o + 7] = 1;
  });
  return writeSection(fxView(), FX_SLOT, at, rec);
}
