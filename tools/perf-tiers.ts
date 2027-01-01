// [Blood] Per-quality-tier cost estimate (no GL): builds the scene per tier, runs frames and walks the
// command buffer to count draw calls and submitted triangles (instanced: mesh tris × instances drawn).
// Usage: [CAM=x,z,dist] [TOP=1] bun tools/perf-tiers.ts [data/world.json] [path/to/city.wasm]
import { CityWasm, IN, CAM } from "../client/blood/wasm.ts";
import { packAgent, packBuildings, packMap } from "../client/blood/pack.ts";
const file = process.argv[2] ?? "data/world.json";
const wasmPath = process.argv[3] ?? new URL("../client/assets/city.wasm", import.meta.url).pathname;
const world = JSON.parse(await Bun.file(file).text());
const m = packMap(world.map);
const bs = packBuildings(world.buildings);
const alive = world.agents.filter((a: { alive: boolean }) => a.alive);
const NONE = 0xffffffff;
for (const q of [0, 1, 2]) {
  const W = await CityWasm.fromBytes(await Bun.file(wasmPath).arrayBuffer());
  let t = performance.now();
  const res = W.build(m.terrain, m.elev, m.props, bs, world.map.width, world.map.height, 31 | ((q + 1) << 8));
  const buildMs = performance.now() - t;
  if (!res) { console.log("build failed"); process.exit(1); }
  const tris = new Map<number, number>(), insts = new Map<number, number>();
  let i = 0;
  while (i < res.length && res[i] !== 0) {
    const type = res[i]!;
    if (type === 1) { const vc = res[i + 2]!, ic = res[i + 3]!; tris.set(res[i + 1]!, ic / 3); i += 4 + vc * 11 + ic; }
    else { const n = res[i + 2]!, st = res[i + 3]!; insts.set(res[i + 1]!, n); i += 4 + n * st; }
  }
  W.camInit();
  // CAM=x,z,dist (optional): same as the client's ?cam= jump
  if (process.env.CAM) { const [cx, cz, cd] = process.env.CAM.split(",").map(Number); W.camInput(CAM.JUMP, cx!, cz!, 1); if (cd) W.camInput(CAM.DIST, cd, 1); W.camSnap(); }
  const ag = W.agents.f32();
  alive.forEach((a: any, k: number) => packAgent(ag, k * 16, a.info, { ...a, facing: a.facing ?? "s" }, [a.x, a.y], [a.x + 0.3, a.y], 0, !a.inside, 26));
  const inp = W.input.f32();
  let draws = 0, triSum = 0, nCmd = 0;
  const per = new Map<number, number>();
  const N = 120;
  t = performance.now();
  for (let f = 0; f < N; f++) {
    inp[IN.TIME] = f / 60; inp[IN.DT] = 1 / 60; inp[IN.W] = 1400; inp[IN.H] = 900; inp[IN.MINUTE] = 720; inp[IN.SEASON] = 1;
    inp[IN.TICK] = 0.2; inp[IN.SELECTED] = -1; inp[IN.HOVER] = -1; inp[IN.QUALITY] = q; inp[IN.CSSW] = 1400; inp[IN.CSSH] = 900;
    nCmd = W.frame(alive.length);
    if (!nCmd) { console.log("frame failed"); process.exit(1); }
  }
  const frameMs = (performance.now() - t) / N;
  // walk the last frame's commands
  const c = W.cmds.u32();
  const dyn = new Map(insts);
  i = 0;
  while (i < nCmd) {
    const op = c[i]!;
    if (op === 0) break;
    if (op === 1) i += 7; else if (op === 2 || op === 3 || op === 9) i += 2; else if (op === 4) i += 3; else if (op === 5) i += 5;
    else if (op === 7) { draws++; triSum += 1; i += 1; }
    else if (op === 8) { dyn.set(c[i + 1]!, c[i + 3]! / 16); i += 4; }
    else if (op === 6) {
      const mt = tris.get(c[i + 1]!) ?? 0, ib = c[i + 2]!, first = c[i + 3]!, cnt = c[i + 4]!;
      if (mt > 0) {
        if (ib === NONE) { draws++; triSum += mt; per.set(c[i + 1]!, (per.get(c[i + 1]!) ?? 0) + mt); }
        else { const n = cnt === NONE ? Math.max(0, (dyn.get(ib) ?? 0) - first) : cnt; if (process.env.DBG && (c[i + 1] === 20 || c[i + 1] === 23)) console.log("  draw", c[i + 1], first, n); if (n > 0) { draws++; triSum += mt * n; per.set(c[i + 1]!, (per.get(c[i + 1]!) ?? 0) + mt * n); } }
      }
      i += 5;
    } else { console.log("bad op", op, "at", i); break; }
  }
  console.log(`q${q}: build ${buildMs.toFixed(0)} ms, ${(res.length / 1e6).toFixed(2)}M floats | frame CPU ${frameMs.toFixed(2)} ms | draws ${draws} | triangles ${(triSum / 1e6).toFixed(2)}M (all passes) | targets ${Array.from(W.targets(q)).join(",")}`);
  if (process.env.TOP) console.log("   top meshes (id: Mtris, mesh tris):", [...per].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, n]) => `${id}: ${(n / 1e6).toFixed(2)} (${tris.get(id)})`).join(", "));
}
