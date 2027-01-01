// Replays a frame dumped by tools/trap-dump.ts in Bun: bun tools/trap-replay.ts dump.json [city.wasm]
import { CityWasm } from "../client/blood/wasm.ts";
const d = JSON.parse(await Bun.file(process.argv[2]!).text());
const W = await CityWasm.fromBytes(await Bun.file(process.argv[3] ?? new URL("../client/assets/city.wasm", import.meta.url).pathname).arrayBuffer());
const f = (s: string) => { const b = Buffer.from(s, "base64"); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const cache = f(d.cache);
(W as any).cache = (W as any).alloc(cache.length, "f32"); (W as any).cache.f32().set(cache);
W.cam.f32().set(f(d.cam)); W.input.f32().set(f(d.input)); W.agents.f32().set(f(d.agents)); W.ast.f32().set(f(d.ast)); W.fx.f32().set(f(d.fx));
const r = W.frame(d.n);
console.log("frame ->", r, "dead", W.dead);
