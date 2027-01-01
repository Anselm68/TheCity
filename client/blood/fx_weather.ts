// [Blood] Weather data for render/fx_weather.blood (module k = 10 of the fx buffer) and the fog-of-war
// pseudo-props for the scene build. Data packing only: the weather itself (rain/snow days, wind,
// mist, lightning, sky) is computed in Blood; the host only smooths the god-storm switch over time
// (state that Blood exports cannot keep).
import type { WorldMap } from "../../shared/protocol.ts";
import { FXK, writeSection } from "./fxbuf.ts";

/** fx section k = 11 (fxbuf.ts): [storm, wet, day, seed, forceFlash, forcePrecip, 0, 0] */
const K = FXK.weather;
/** pseudo-prop kind for an unexplored tile (fx_weather.KNOWN_KIND) */
const KNOWN_KIND = 97;

const params = new URLSearchParams(location.search);
// debug / screenshot overrides: ?flash=1 (lightning now), ?precip=0.8 (force rain or snow intensity)
const forceFlash = params.has("flash") ? Number(params.get("flash")) : 0;
const forcePrecip = params.has("precip") ? Number(params.get("precip")) : -1;

let storm = -1, wet = -1, last = 0;

/**
 * Fill the weather section of the fx buffer at fx[at..]. Returns [smoothed storm value (0..1) to use as
 * the frame's storm input, floats used]. `stormOn`: god storm / storm chronicle active (or ?storm=1).
 */
export function packWeather(fx: Float32Array, at: number, now: number, stormOn: boolean, day: number, seed: number): [number, number] {
  const target = stormOn ? 1 : 0;
  const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
  last = now;
  if (storm < 0) { storm = target; wet = target; } // start in the current state (screenshots, reloads)
  storm += (target - storm) * (1 - Math.exp(-dt / 2.5));
  // ground gets wet quickly, dries slowly
  wet += (storm - wet) * (1 - Math.exp(-dt / (storm > wet ? 6 : 90)));
  return [storm, writeSection(fx, K, at, [storm, wet, day, seed, forceFlash, forcePrecip, 0, 0])];
}

/** Props for the scene build plus one [KNOWN_KIND, x, y, 0] record per unexplored tile (fog of war). */
export function weatherProps(props: Float32Array, map: WorldMap): Float32Array {
  if (!map.known) return props;
  const n = map.width * map.height;
  const bin = atob(map.known);
  const unknown: number[] = [];
  for (let i = 0; i < n; i++) {
    const byte = i >> 3 < bin.length ? bin.charCodeAt(i >> 3) : 0;
    if (!((byte >> (i & 7)) & 1)) unknown.push(i);
  }
  if (!unknown.length) return props;
  const out = new Float32Array(props.length + unknown.length * 4);
  out.set(props);
  let o = props.length;
  for (const i of unknown) {
    out[o] = KNOWN_KIND; out[o + 1] = i % map.width; out[o + 2] = Math.floor(i / map.width); out[o + 3] = 0;
    o += 4;
  }
  return out;
}
