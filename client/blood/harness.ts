// [Blood] Headless smoke test of city.wasm with a saved world (no GL): scene build, frames, picking.
// Usage: bun client/blood/harness.ts [path/to/world.json]
import { CityWasm, IN } from "./wasm.ts";
import { packAgent, packBuildings, packMap } from "./pack.ts";
const file = process.argv[2] ?? "data/world.json";
const world = JSON.parse(await Bun.file(file).text());
const W = await CityWasm.fromBytes(await Bun.file(new URL("../assets/city.wasm", import.meta.url).pathname).arrayBuffer());
console.log("abi version", W.e.cr_version());
const m = packMap(world.map);
const bs = packBuildings(world.buildings);
let t = performance.now();
const res = W.build(m.terrain, m.elev, m.props, bs, world.map.width, world.map.height, 31);
console.log("build", res ? `${(res.length / 1e6).toFixed(2)}M floats` : "FAILED", `${Math.round(performance.now() - t)} ms`);
if (!res) process.exit(1);
// summarise records
let i = 0;
while (i < res.length && res[i] !== 0) {
  const type = res[i]!;
  if (type === 1) { const vc = res[i + 2]!, ic = res[i + 3]!; console.log(`  mesh ${res[i + 1]} verts ${vc} tris ${ic / 3}`); i += 4 + vc * 11 + ic; }
  else if (type === 2) { const n = res[i + 2]!, st = res[i + 3]!; console.log(`  inst ${res[i + 1]} count ${n}`); i += 4 + n * st; }
  else { console.log("bad record", type, i); process.exit(1); }
}
for (let id = 1; id <= W.e.cr_program_max(); id++) { const s = W.programSrc(id, 1); if (s) console.log(`  program ${id}: ${W.programSrc(id, 0).length} + ${s.length} bytes`); }
console.log("targets", Array.from(W.targets(1)));
W.camInit();
const alive = world.agents.filter((a: { alive: boolean }) => a.alive);
const ag = W.agents.f32();
alive.forEach((a: any, k: number) => packAgent(ag, k * 16, a.info, { ...a, facing: a.facing ?? "s" }, [a.x, a.y], [a.x + 0.3, a.y], 0, !a.inside, 26));
const inp = W.input.f32();
let nCmd = 0;
t = performance.now();
for (let f = 0; f < 120; f++) {
  inp[IN.TIME] = f / 60; inp[IN.DT] = 1 / 60; inp[IN.W] = 1400; inp[IN.H] = 900; inp[IN.MINUTE] = 600 + f; inp[IN.SEASON] = f % 4;
  inp[IN.TICK] = 0.2; inp[IN.SELECTED] = f > 60 ? 3 : -1; inp[IN.HOVER] = -1; inp[IN.QUALITY] = 1; inp[IN.CSSW] = 1400; inp[IN.CSSH] = 900;
  nCmd = W.frame(alive.length);
  if (!nCmd) { console.log("frame failed at", f); process.exit(1); }
}
console.log(`120 frames in ${Math.round(performance.now() - t)} ms, ${nCmd} cmd words, uniforms[0..4]`, Array.from(W.uni.f32().slice(0, 4)));
t = performance.now();
let hits = 0;
for (let y = 0; y < 900; y += 30) for (let x = 0; x < 1400; x += 40) if (W.pick(alive.length, x, y, 1400, 900) !== -1) hits++;
console.log(`picks: ${hits} hits in ${Math.round(performance.now() - t)} ms; centre pick`, W.pick(alive.length, 700, 450, 1400, 900));
console.log("view quad", Array.from(W.viewQuad()).map((v) => v.toFixed(1)).join(" "));
console.log("dead?", W.dead);
