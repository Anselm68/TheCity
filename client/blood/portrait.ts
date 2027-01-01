// [Blood] Villager portraits for the HUD, rendered by the Blood renderer itself: a second (lazily created)
// CityWasm instance + GLExec on an offscreen canvas draws a tiny world that contains only people (scene
// mask 8: no terrain, the sky is the backdrop) with ONE agent flagged as portrait (render/people.blood
// F_PORTRAIT: ×3 scale, head centred at ground level, calm face, no blinking). The result is cached as a
// data URL. Registered with three/portrait.ts via setPortraitProvider, so ui3d.ts stays unchanged.
import type { AgentInfo, Building, Season } from "../../shared/protocol.ts";
import { CityWasm, CAM, CAMI, IN, AG } from "./wasm.ts";
import { GLExec } from "./gl.ts";
import { SEASONS, packAgent } from "./pack.ts";
import { packPeople } from "./fx_people.ts";

const SIZE = 192;
const WORLD = 16;
const F_PORTRAIT = 64;
const cache = new Map<string, string>();
let R: { W: CityWasm; gx: GLExec; canvas: HTMLCanvasElement } | null = null;
let failed = false;
let homes: () => Map<string, Building> = () => new Map();

async function setup(wasmUrl: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const gx = new GLExec(canvas);
  const W = await CityWasm.load(wasmUrl);
  gx.setTargets(W.targets(2));
  for (let id = 1; id <= W.e.cr_program_max(); id++) {
    const vs = W.programSrc(id, 0);
    if (vs) gx.addProgram(id, vs, W.programSrc(id, 1));
  }
  const n = WORLD * WORLD;
  const res = W.build(new Uint8Array(n), new Float32Array(n), new Float32Array(0), new Float32Array(0), WORLD, WORLD, 8);
  if (!res) throw new Error("portrait scene build failed");
  gx.loadResources(res);
  W.camInit();
  W.camInput(CAM.JUMP, WORLD / 2, WORLD / 2, 1);
  W.camInput(CAM.DIST, 2.2, 1);
  W.camInput(CAM.YAW, 0, 1);
  W.camInput(CAM.TILT, -2, 1); // lowest pitch: eye level
  W.camSnap();
  gx.resize(SIZE, SIZE);
  R = { W, gx, canvas };
}

/** Called once by main.ts: starts loading the second renderer and registers the provider. */
export function initPortraits(wasmUrl: string, register: (p: typeof portraitBlood) => void, homeMap: () => Map<string, Building>) {
  homes = homeMap;
  // debug hook for automated screenshots (portrait gallery)
  (window as unknown as { __portrait: unknown }).__portrait = portraitBlood;
  setup(wasmUrl).then(() => register(portraitBlood)).catch((e) => { failed = true; console.warn("[blood] portraits disabled:", e); });
}

/** data-URL portrait (cached per look / age bucket / season), or null (the UI keeps its SVG face). */
export function portraitBlood(info: AgentInfo, season: Season, year: number): string | null {
  if (!R || failed || R.W.dead) return null;
  const key = `${info.id}|${JSON.stringify(info.look)}|${info.job}|${Math.floor((year - info.birthYear) / 8)}|${season}|${homes().get(info.homeId)?.look?.tier ?? -1}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { W, gx, canvas } = R;
  const a = W.agents.f32();
  const c = WORLD / 2;
  a.fill(0, 0, AG);
  packAgent(a, 0, info, undefined, [c, c], [c, c], 0, true, year);
  packPeople(a, 0, info, undefined, year, season, homes());
  a[5] = a[5]! | F_PORTRAIT;
  // face the camera with a slight three-quarter turn
  const cam = W.cam.f32();
  a[6] = Math.atan2(cam[CAMI.EX]! - c, cam[CAMI.EZ]! - c) - 0.38;
  W.ast.f32().fill(0, 0, 8);
  const inp = W.input.f32();
  let n = 0;
  for (let k = 0; k < 2; k++) {
    inp[IN.TIME] = 1 + k * 0.016; inp[IN.DT] = 0.016; inp[IN.W] = SIZE; inp[IN.H] = SIZE;
    inp[IN.MINUTE] = 690; inp[IN.SEASON] = Math.max(0, SEASONS.indexOf(season)); inp[IN.DAY] = 100;
    inp[IN.TICK] = 0.3; inp[IN.SELECTED] = -1; inp[IN.HOVER] = -1; inp[IN.STORM] = 0; inp[IN.QUALITY] = 2;
    inp[IN.CSSW] = SIZE; inp[IN.CSSH] = SIZE;
    n = W.frame(1);
    if (k === 0) { a[6] = Math.atan2(cam[CAMI.EX]! - c, cam[CAMI.EZ]! - c) - 0.38; W.ast.f32().fill(0, 0, 8); } // camera eye known after a frame
  }
  if (n <= 0) return null;
  gx.exec(W.cmds.u32(), n, W.uni.f32(), W.inst.f32());
  const url = canvas.toDataURL("image/png"); // same task as the draw: no preserveDrawingBuffer needed
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  cache.set(key, url);
  return url;
}
