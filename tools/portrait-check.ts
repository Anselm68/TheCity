// Renders the portrait frame (client/blood/portrait.ts setup, no GL) for every agent of a world file
// and reports traps. Usage: bun tools/portrait-check.ts [data/world.json]
import { CityWasm, CAM, CAMI, IN, AG } from "../client/blood/wasm.ts";
import { SEASONS, packAgent } from "../client/blood/pack.ts";
import { packPeople } from "../client/blood/fx_people.ts";
const world = JSON.parse(await Bun.file(process.argv[2] ?? "data/world.json").text());
const bytes = await Bun.file(new URL("../client/assets/city.wasm", import.meta.url).pathname).arrayBuffer();
const homes = new Map(world.buildings.map((b: any) => [b.id, b]));
const WORLD = 16, n = WORLD * WORLD, c = WORLD / 2;
let W = await CityWasm.fromBytes(bytes);
const setup = () => {
  W.build(new Uint8Array(n), new Float32Array(n), new Float32Array(0), new Float32Array(0), WORLD, WORLD, 8);
  W.camInit(); W.camInput(CAM.JUMP, c, c, 1); W.camInput(CAM.DIST, 2.2, 1); W.camInput(CAM.YAW, 0, 1); W.camInput(CAM.TILT, -2, 1); W.camSnap();
};
setup();
let bad = 0;
const year = world.time?.year ?? 26;
for (const ag of world.agents) {
  for (const season of SEASONS) {
    const a = W.agents.f32(); a.fill(0, 0, AG);
    packAgent(a, 0, ag.info, undefined, [c, c], [c, c], 0, true, year);
    packPeople(a, 0, ag.info, undefined, year, season, homes as any);
    a[5] = a[5]! | 64;
    const cam = W.cam.f32(); a[6] = Math.atan2(cam[CAMI.EX]! - c, cam[CAMI.EZ]! - c) - 0.38;
    W.ast.f32().fill(0, 0, 8);
    const inp = W.input.f32();
    for (let k = 0; k < 2; k++) {
      inp[IN.TIME] = 1 + k * 0.016; inp[IN.DT] = 0.016; inp[IN.W] = 192; inp[IN.H] = 192; inp[IN.MINUTE] = 690; inp[IN.SEASON] = SEASONS.indexOf(season); inp[IN.DAY] = 100;
      inp[IN.TICK] = 0.3; inp[IN.SELECTED] = -1; inp[IN.HOVER] = -1; inp[IN.STORM] = 0; inp[IN.QUALITY] = 2; inp[IN.CSSW] = 192; inp[IN.CSSH] = 192;
      W.frame(1);
    }
    if (W.dead) { bad++; console.log("TRAP", ag.info.id, ag.info.name, season, Array.from(a.slice(0, 16))); W = await CityWasm.fromBytes(bytes); setup(); }
  }
}
console.log("agents", world.agents.length, "traps", bad);
