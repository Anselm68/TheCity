# Blood renderer (`/blood`)

A second 3D client for TheCity. The scene logic is written in **Blood** (`render/`), compiled to
WebAssembly (`client/assets/city.wasm`), and drawn by a thin, generic **WebGL2** host in
TypeScript (`client/blood/`). The Three.js client (`/`) is untouched and keeps working.

Open it at `http://<host>:<port>/blood`. It uses the same WebSocket protocol, the same
`client/state.ts` store and the same HTML UI (`client/ui3d.ts`, topbar, panels, chronicle, minimap,
dashboard, search). The only difference is the 3D view.

## Layout

```
render/                      Blood package `cityrender` (all scene logic)
  package.blood              package + list of wasm exports (ffi symbols)
  build.sh                   blood check + build → ../client/assets/city.wasm
  abi.blood                  @export wrappers: the ONLY place that defines the JS ABI
  math.blood                 V3, Mat4 (perspective/ortho/look_at/inverse), noise, colour helpers
  mesh.blood                 Mesh builder (stride 11), primitives, resource stream records
  world.blood                terrain codes, building records, Ground (height field), world cache
  terrain.blood              terrain mesh, diorama skirt, water surface mesh, minimap pixels
  houses.blood               all buildings (HouseLook → style), bridges; merged into one mesh
  nature.blood               prop meshes (oak, pine, bush, stone, flowers, wheat, stump) + instances
  people.blood               villager figure mesh, per-agent state, per-frame instances
  light.blood                time of day / season → sun, moon, sky, fog, ambient colours
  camera.blood               orbit/pan/zoom/tilt camera state, damping, follow, ray
  pick.blood                 picking (agents, buildings) and minimap view quad
  shaders.blood              GLSL ES 3.00 sources (shared header, scene/water/sky/post shaders)
  cmd.blood                  command buffer format + builder
  registry.blood             id tables, render targets, program table, module hooks
  frame.blood                per-frame: camera, light, uniforms, instances, draw list
  *_tests.blood              blood tests (math, meshes, end-to-end ABI incl. picking)
client/blood/
  main.ts                    entry: WebSocket, state, UI reuse, input, frame loop
  wasm.ts                    loader, wasm-memory buffers, typed export wrappers, trap decoding
  gl.ts                      generic WebGL2 executor (programs, meshes, instances, targets, commands)
  pack.ts                    protocol data → flat arrays (terrain codes, building / agent records)
  harness.ts                 headless smoke test: bun client/blood/harness.ts data/world.json
```

Server routes (`server/main.ts`): `/blood` serves `index3d.html` with `main.js` replaced by
`mainblood.js`; `/mainblood.js` is bundled from `client/blood/main.ts`; `.wasm` files under
`/assets` are served as `application/wasm`.

## Build and test

```sh
export PATH="$HOME/.blood/bin:$PATH"
cd render
./build.sh                 # blood check + wasm build (city.wasm, ~200 KB)
blood test                 # 12 tests: math, meshes, scene build, frame, picking
blood lint
cd .. && ~/.bun/bin/bun client/blood/harness.ts data/world.json   # headless run on a save
~/.bun/bin/bunx tsc --noEmit -p .                                  # typecheck host
```

No server restart is needed after rebuilding the wasm or editing `client/blood/*.ts`: the bundle
and the wasm are fetched fresh on page load.

URL parameters (same idea as the Three.js client): `?minute=1110` (time of day override),
`season=spring|summer|autumn|winter`, `day=30`, `cam=x,z,dist,yawDeg`, `storm=1`,
`q=0|1|2` (quality: shadow map size, MSAA), `dpr=1`. Debug hook: `window.__city`
(`S`, `W`, `gx`, `pickAt(x,y)`, `frames()`, slot maps).

## Design

Blood exports are **stateless functions over buffers owned by the host** (Blood has no mutable
globals in exports). All persistent state lives in wasm linear memory, allocated once by
`wasm.ts` with `blood_alloc`:

| buffer   | type  | size                         | written by | content |
|----------|-------|------------------------------|-----------|---------|
| `cache`  | f32   | `cr_cache_size(w,h,nb)`       | cr_build  | world cache: header, height grid, water level/mask, building boxes |
| `cam`    | f32   | `cr_cam_size()` (48)          | Blood     | camera state (target, distance, yaw, tilt, damped copies, eye, follow) |
| `input`  | f32   | 16                            | host      | per-frame input (time, size, minute, season, selection …) |
| `agents` | f32   | 16 × slots                    | host      | agent records (two snapshots + arrival time, look, flags) |
| `ast`    | f32   | 8 × slots                     | Blood     | per-agent render state (position, heading, walk phase, speed, y) |
| `fx`     | f32   | 4096                          | host      | module input sections (reserved for fx modules) |
| `uni`    | f32   | 128 (32 vec4)                 | Blood     | uniform block `U[32]` uploaded to every program once per frame |
| `inst`   | f32   | (slots + 64) × 16             | Blood     | per-frame instance data (people, ring, fx) |
| `cmds`   | u32   | 16384                         | Blood     | command words for the frame |

Agent slots are stable per agent id (`main.ts` keeps `slotOf`); Blood interpolates between the
two snapshots itself, so the host only copies tick data.

### Exports (render/abi.blood)

Slices cross the boundary as `(ptr, len)` pairs, so every `[T]` parameter is two wasm arguments.

| export | signature | purpose |
|---|---|---|
| `cr_version` | `() -> u32` | ABI version (1) |
| `cr_cache_size` | `(w, h, nb) -> u32` | floats needed for the world cache |
| `cr_cam_size` | `() -> u32` | floats of camera state |
| `cr_build` | `(terrain[u8], elev[f32], props[f32], buildings[f32], w, h, mask, mut cache[f32], mut out[f32]) -> u32` | build meshes / static instances into `out` as a resource stream; fills `cache`. Returns floats needed; if larger than `out.len`, nothing useful was written: grow and retry. 0 = cache too small |
| `cr_targets` | `(quality, mut out[f32]) -> u32` | render target table, 5 floats per target |
| `cr_program_max` | `() -> u32` | highest program id to query |
| `cr_program_src` | `(id, stage 0=vs 1=fs, mut out[u8]) -> u32` | GLSL source bytes (0 = no such program; > len = retry bigger) |
| `cr_cam_init` / `cr_cam_snap` | `(mut cam, cache)` | initialise on the plaza / jump damped state to the goal |
| `cr_cam_input` | `(mut cam, op, a, b, c)` | camera op (see below) |
| `cr_frame` | `(mut cam, input, agents, mut ast, cache, fx, mut uni, mut inst, mut cmds) -> u32` | one frame; returns command words (0 = buffers too small / nothing) |
| `cr_pick` | `(cam, cache, agents, ast, sx, sy, cssW, cssH) -> i32` | `>= 0` agent slot, `-1` nothing, `-2-k` building index k |
| `cr_view_quad` | `(cam, mut out[8])` | ground footprint of the view (minimap) |
| `cr_height` | `(cache, x, z) -> f32` | ground height |
| `cr_project` | `(cam, x, y, z, cssW, cssH, mut out[4])` | world → CSS pixels: x, y, depth, visible |
| `cr_minimap` | `(terrain, elev, w, h, mut out[u8]) -> u32` | RGBA minimap base image |

A trap inside Blood surfaces as a JS exception; the instance must not be called again.
`wasm.ts` (`call()`) logs the decoded trap (`__blood_last_trap_ptr`: kind, expr id, function name)
once and stops rendering.

### Input records

Coordinates: 1 unit = 1 tile, world X = tile x, world Z = tile y, Y up.

- terrain: one byte per tile: grass 0, meadow 1, forest 2, water 3, sand 4, rock 5, field 6, road 7, plaza 8.
- props: 4 floats `[kind, x, y, v]`, kind: oak 0, pine 1, bush 2, stone 3, flowers 4, wheat 5, stump 6.
- buildings: 20 floats (`BS`): `x y w h doorX doorY kind seed tier(-1 none) condition floors
  roof(0 none/1 ziegel/2 schiefer) paint flowers stufe construction(-1 none) altarStufe altarRuine
  annexCount plotCount`. Kind index = order of `KINDS` in `pack.ts` (house 0 … rathaus 29).
- agents: 16 floats (`AG`): `fromX fromY toX toY t0(sec) flags facing(rad) seed skin hair shirt pants hat
  activity carrying spare`; colours are `0xRRGGBB` stored as float; flags: 1 visible, 2 moving,
  4 female, 8 child, 16 elder, 32 hat.
- frame input: `0 time 1 dt 2 drawW 3 drawH 4 minute 5 season(0..3) 6 day 7 tickSeconds 8 selectedSlot
  9 hoverSlot 10 storm 11 quality 12 cssW 13 cssH`.
- camera ops: `1 PAN(dxPx, dyPx, viewHPx) 2 ROTATE(rad) 3 TILT(rad) 4 ZOOM(factor) 5 JUMP(x, z, instant)
  6 DIST(d, instant) 7 YAW(rad, instant) 8 FOLLOW(on) 9 RESET 10 GLIDE(vx, vz)`.

### Resource stream (cr_build output)

A sequence of records, terminated by `0`:

- `1, id, vertexCount, indexCount, vertices[vc × 11], indices[ic]` — mesh. Vertex layout
  (`STRIDE` 11): `pos.xyz normal.xyz colour.rgb aux.xy` → attributes 0..3. `aux` is
  per-material (terrain: path / field weight; buildings: material, random; nature: foliage flag,
  sway weight; people: limb, colour slot).
- `2, id, count, 16, data[count × 16]` — static instance buffer (4 × vec4 → attributes 4..7).

Mesh and instance buffer ids share one number space; the id tables are in `registry.blood`.

### Command buffer (cmd.blood)

u32 words; float operands are stored as raw f32 bits in the same array.

| op | words | meaning |
|---|---|---|
| 0 END | 1 | stop |
| 1 TARGET | `t clearBits r g b a` | bind target (0 = screen), clear bit 1 colour / 2 depth |
| 2 PROG | `p` | use program; `U[32]` uploaded once per frame per program; current PARAM → `uP` |
| 3 STATE | `flags` | 1 depth test, 2 depth write, 4 alpha blend, 8 additive, 16 cull back, 32 cull front, 64 polygon offset |
| 4 TEX | `unit target` | bind a target's texture (`T0..T3`); shadow map is a depth texture with compare mode (`sampler2DShadow`) |
| 5 PARAM | `x y z w` | set `uniform vec4 uP` |
| 6 DRAW | `mesh inst first count` | indexed draw; `inst` = instance buffer or `0xffffffff`; `count` 0xffffffff = all |
| 7 FULLSCREEN | 1 | 3-vertex fullscreen triangle (`gl_VertexID`) |
| 8 UPLOAD | `buf offset count` | copy `inst[offset .. offset+count]` (floats) into instance buffer `buf` |
| 9 RESOLVE | `t` | blit MSAA target into its resolve texture |

Render targets (`cr_targets`): rows `[id, kind (0 colour+depth, 1 depth, 2 colour), size (> 0
fraction of drawing buffer, < 0 fixed px), format (0 rgba8, 1 rgba16f with rgba8 fallback), samples]`.
Defaults: 1 shadow (2048² depth, 1024/4096 at q 0/2), 2 HDR (rgba16f, 4× MSAA except q 0),
3/4 bloom ping-pong at ¼ size.

### Frame pipeline (frame.blood)

1. camera update (damping, follow selected agent, ground clamp), light from minute/season.
2. uniforms `U[32]`: 0-3 view-proj, 4-7 light view-proj, 8 camera+time, 9 sun dir+night,
   10 sun colour+shadow on, 11 zenith+exposure, 12 horizon+fog density, 13 hemi up+golden,
   14 hemi down+fog start, 15 viewport, 16-19 inverse view-proj, 20 moon dir+snow, 21 season
   tint+wind, 22 fog colour+shadow texel, 23 light dir+dayness, 24 crop colour+amount,
   25 bloom/vignette/saturation. Macros with names in `shaders.blood` (`COMMON`).
3. people + selection ring instances, uploads.
4. shadow pass (terrain, buildings, trees, people) → `T_SHADOW`.
5. HDR pass: sky (fullscreen), terrain, buildings, nature, people, water (blended), ring → resolve.
6. bloom: bright pass + 2 separable blur iterations at ¼ res.
7. composite to screen: bloom, ACES tone mapping, grade, saturation, vignette, gamma, grain.

Typical frame: ~26 draw calls, ~260 command words, ~3 µs of Blood per frame for 268 agents
(headless), scene build ~150 ms for the 128×96 save (≈ 230 k terrain triangles, 150 k building triangles).

Shaders: every program is `HEAD + #defines + COMMON + body`. One scene shader serves terrain,
buildings, nature, people and the ring via `MODE_*` defines; `SHADOW` define builds the depth-only
variant. Lighting: wrap diffuse, hemispheric ambient, Poisson PCF shadows, cool shadow tint,
translucency for foliage, rim light, night desaturation; windows glow at night (material
`M_GLASS`), lantern material `M_GLOW` is emissive.

## Adding a module (effects, new meshes)

Each feature lives in **its own file** `render/fx_<name>.blood` with namespace
`cityrender.fx.<name>`. Shared files are touched by **one line per hook**, so parallel agents only
conflict on trivially mergeable lines.

1. Take your id range from the table at the top of `registry.blood` (meshes/instance buffers and
   program ids `20 + 10k .. 29 + 10k`). Define constants in your own file.
2. Static geometry: `pub fn build(terrain: [u8], props: [f32], buildings: [f32], g: cityrender.world.Ground, mut out: Vec<f32>)`
   — create `cityrender.mesh.Mesh`es, then `cityrender.mesh.emit_mesh(mut out, id, m)` /
   `emit_instances(mut out, id, data)`. Add one line to `registry.build_modules`.
   Use `g.height(x, z)` for ground height and `cityrender.world.door_yaw(...)` for building orientation.
3. Per-frame drawing: `pub fn draw(f: cityrender.frame.Frame, fx: [f32], pass: u32, mut c: cityrender.cmd.Cmds, mut inst: Vec<f32>)`
   — for `pass == PASS_SHADOW / PASS_OPAQUE / PASS_TRANSPARENT` emit `c.state(..)`, `c.prog(..)`,
   `c.param(..)`, `c.draw(..)`. Dynamic instances: append 16 floats each to `inst`, then
   `c.upload(buf, offset, count)` before drawing. Add one line to `registry.draw_modules`.
4. Shaders: `pub fn program(id: u32, stage: u32) -> str` returns the body (`HEAD` + `COMMON` with all
   uniforms are prepended); reuse `light()`, `fogColor()`, `skyColor()`. Or reuse the core scene
   program (`P_STATIC`, `P_NATURE`) with the standard vertex layout. One line in `registry.module_program`.
5. Data from the server (carts, events, guild state, …): give the module a section in the `fx`
   buffer. Convention: `fx[2k]` = offset, `fx[2k+1]` = float count of module k's section
   (k from the fx table below, not the id table), data from offset 64; pack with
   `writeSection` from `client/blood/fxbuf.ts` and return the floats used. Packing lives in `client/blood/fx_<name>.ts`;
   `main.ts` calls it from the frame loop (one line). Keep the TS side to data packing only.
6. Tests in `render/fx_<name>_tests.blood`; run `blood test`.
7. Do not touch `abi.blood` / `package.blood` unless a genuinely new ABI function is needed
   (avoid it; prefer the fx buffer).

## Blood pitfalls hit (0.0.28)

- No type aliases (`type X = Y` refused). Types and functions in another namespace must be fully
  qualified (`cityrender.V3`, `cityrender.v3(..)`, `cityrender.PI`); namespace aliases
  (`let r = cityrender.registry`) and function values (`let f = cityrender.v3`) are not supported →
  write a tiny `priv fn v(x, y, z)` helper per file.
- `@overflow(wrap)` is a *function* attribute, not a block; inline use `.wrapping_mul()`.
- Range loop variable type follows the bounds: literal ranges are `u64` → `.to_u32()`.
- Arguments the callee writes need `mut` at the call site too: `f(mut buf)`.
- `if` chains where one branch yields a value and another `()` don't type-check → `let _ = f(..)`.
- Returning a borrowed parameter needs a `move` parameter (`fn blur(move src: Vec<f32>, ..)`, call with `move x`).
- Untyped integer literals inside tuples need a typed binding (`let zero: u64 = 0`).
- No mutable globals in exports: keep state in host-owned buffers (or `std.hot.box_*`).
- Build from inside the package directory (`blood build` in `render/`), not with a path argument.
- Raw strings `r#"..."#` work well for GLSL; string concatenation for `HEAD + defines + body`.
- After a trap the wasm instance is unusable; the host must stop calling it.
- wasm memory may grow during any call → always re-create typed array views after a call (`WBuf.f32()`).

## Status (phase 2, merged)

Phase 1 plus the six phase-2 work packages, merged into one renderer:
WP1 lights & night (light map, lanterns, windows, fire/charred houses, wolves, guild lanterns),
WP2 development & houses (house looks, paths, walls, market wagons, maypole, town-hall turret with
clock, bridge, street lanterns, construction), WP3 transport & economy (carts, hand carts, hearts,
smithy/meiler/ore pit/smelter, money: foundations, worn buildings, quartered men's camp), WP4 people
& social (25k-vertex posed figure, gestures, items, badges, leisure/dance, being, inauguration,
knowledge; Blood portraits in the UI), WP5 weather & sky (rain/snow, storm, lightning, wet ground,
puddles, mist, fog of war, richer sky), WP6 nature & animals (20 species, fields, seasons, animals).

### Module list (render/)

```
core       abi, math, mesh, world, terrain, houses, light, camera, pick, cmd, registry, frame, shaders
lights     lights.blood (Lights API, see below)
nature     nature.blood (species meshes, placement, chunk table + culling), fx_animals.blood
people     people.blood (figure, LOD figure, badges)
fx         fx_drama, fx_guilds (WP1) · fx_development (WP2) · fx_transport, fx_smithy, fx_money (WP3)
           · fx_leisure (+ shared prop kit), fx_being, fx_inauguration, fx_knowledge (WP4) · fx_weather (WP5)
tests      *_tests.blood (blood test --all-reaching: 40 tests)
```
Paving: the cobbles are not geometry. `terrain.build_pave_overlay` copies the terrain cells within 2 tiles of
the paved tiles (aux a1 = field - max(paved, forest) * (1 - field)); fx_development draws it after the terrain
with P_TERRAIN and uP = (1, fine, 0, 7777) (identical depth, LEQUAL), and TERRAIN_FS draws procedural rounded
cobbles there (dirt roads with ruts elsewhere).
TS side: one packer per module (`client/blood/fx_*.ts`), all chained through `fxbuf.ts`.

### Id table (meshes and instance buffers share the numbering)

| ids | owner |
|---|---|
| 1..9 | core: terrain, water, buildings, skirt, pave |
| 10..19 | nature trees/rocks (M_OAK = 10 + species) |
| 20, 21, 22, 23 | M_PERSON (dynamic people instances), M_RING, M_BADGE, M_PERSON_LO (half-detail figure) |
| 30..32 | lights.blood (light-map quads) |
| 40..59 | fx_drama (smoke, flames, wolves 40..43) |
| 60..79 | fx_smithy |
| 80..99 | fx_transport (carts) |
| 100..119 | fx_leisure + shared prop kit |
| 120..139 | fx_being |
| 140..159 | fx_guilds |
| 160..179 | fx_inauguration |
| 180..199 | fx_knowledge |
| 200..219 | fx_money |
| 220..259 | fx_development (220 street+plaza paving overlay, 244 plaza-only paving overlay, 240..243 static street-lantern light buffers) |
| 260..279 | nature extras (M_LOG = 260 + species - 10: grass, crops, ...) |
| 280..299 | fx_animals |
| 300..319 | fx_weather (moved from 260..264: precip 301, ...) |

Programs: 1..13 core, 14..16 lights, 20..22 drama, 40..42 transport/smithy/money (rigid, sprite),
50/51 shared prop kit `fx.leisure.P_PROP / P_SH_PROP` (leisure, inauguration, knowledge, guilds;
the old WP1 P_PROP 17/18 is gone), 59 people badges, 60 being glow, 120..128 weather; P_MAX 130.
Render targets: 0 screen, 1 shadow, 2 HDR, 3/4 bloom, 5/6 light map.

### fx buffer layout (header table)

`FX_FLOATS = 16384` (wasm.ts). `fx[2k] = offset, fx[2k+1] = float count` of module k's section,
data from `fx[64]` (`FX_HEADER`). Each TS packer has the signature `(fx, at, ...) => floatsUsed`
and writes its own header through `writeSection(fx, k, at, data)` (fxbuf.ts), which drops a
section that does not fit (header stays 0 → the Blood side draws nothing). `main.ts packFx` chains
them (`at += used`). Blood reads sections only through `cityrender.fx.transport.section(fx, k)`
/ `fx.leisure.section(fx, k)`, which bounds-check offset + length against `fx.len()`.

| k | module | k | module |
|---|---|---|---|
| 0 | drama | 7 | knowledge |
| 1 | smithy | 8 | money |
| 2 | transport (+ hearts) | 9 | development |
| 3 | leisure | 10 | free |
| 4 | being | 11 | weather |
| 5 | guilds | 12 | animals |
| 6 | inauguration | | |

### Uniforms

`vec4 U[33]` (`frame.U_COUNT = 132`, wasm.ts allocates 132 floats): U[0..24] phase 1,
U[25].w minute (WP1), U[26] light map (WP1), U[27..31] burn boxes/state (fx_drama),
**U[32] = (wetness, cloud cover, rain, 0)** from fx_weather via `light.compute_wx` (`U_WET`,
`U_CLOUD`, `U_RAIN`). Nature albedo darkens with `U_WET`; terrain/buildings get wetness and puddles
from fx_weather's own overlay programs.

### World cache additions

`C_MAYPOLE_X/Z/OK` (12..14): maypole spot from `fx.development.maypole_spot`, shared by the dance
(fx_leisure) and the festival bunting (fx_money) so only one pole stands on the plaza.
`C_OFF_N` (15): nature chunk table (`world.NT_*`: 16×16-tile chunks, (first, count) per species and
chunk), written by a nature build; kept across rebuilds without the nature mask (wasm.ts copies
the old cache when it grows). nature.draw validates it against the world size.

### Lights hooks

`registry.light_modules` (PASS_LIGHTS): development street lanterns (static light buffers 240..243,
groups lit by `fx.development.lit_groups`), smithy (meiler glow, ore-pit lantern, anvil flash),
transport (smelter mouth/top while smelting), money (camp fire at night), being (subtle altar aura,
stronger for pillar/oracle, reddish for a curse). Door lanterns use `houses.door_inset(b, o)` so the
light sits on the lantern mesh (huts 0.3, stufe 4 0.16, civic 0.25).

### Quality tiers

`quality` = `?q=0|1|2`, else the old client's Grafik select (`client/three/quality.ts`:
niedrig/mittel/hoch → 0/1/2; `fpsLimit` too, `?fps=` overrides). Changing it reloads the page
(like the Three.js client). The build mask carries `(quality + 1) << 8`.

| | q0 niedrig | q1 mittel | q2 hoch |
|---|---|---|---|
| shadow map | 1024 | 2048 | 4096 |
| MSAA | off | 4× | 4× |
| bloom | 1/8 res, 2 blur passes | 1/4 res, 4 passes | 1/4 res, 4 passes |
| light map | 512² | 1024² | 1536² |
| DPR cap | 1 | 1.5 | 2 |
| grass / ferns / mushrooms | none | 75 % grass | all |
| flowers, reeds | 50 % | all | all |
| broadleaf crowns | half the leaf cards | full | full |
| broadleaf full mesh to (far LOD beyond, ids 320..324) | 16 units | 26 | 40 |
| small ground cover drawn to | 18 units | 30 | 55 |
| figures | all half-detail, no figure shadows | full mesh < 14 units | full mesh < 28 units |
| precipitation particles | 40 % | 75 % | 100 % |

Always on: frustum culling of nature chunks (camera frustum in the main pass, light frustum in
the shadow pass, consecutive visible chunks merged into one instanced draw), off-screen figures
skipped, figure shadows with the half-detail mesh and only below camera distance 42, tree shadows
with the far LOD mesh.

Measured (tools/perf-tiers.ts, data/world.json, submitted triangles per frame, all passes;
phase 1 for comparison: 26 draws, 4.6M): camera distance 16: q0 5.8M / 170 draws, q1 6.4M / 180,
q2 7.2M / 185; distance 40: 7.3M / 8.5M / 8.9M; distance 60: 7.7M / 8.0M / 8.5M. Blood frame CPU
≈ 0.1 ms, scene build ≈ 0.4 s.

Tools: `bun tools/perf-tiers.ts data/world.json [city.wasm]` (build time, frame CPU, draw calls and
submitted triangles per tier, headless); `bun tools/shot-gpu.ts <url> <out|-> [wait] [w] [h]
[measureMs] [--swiftshader] [--click=x,y] [--js=code]` (real GPU through ANGLE/Vulkan; fps, draw
calls); `bun tools/portrait-check.ts` (portrait frame for every agent, reports traps);
`tools/trap-dump.ts` / `trap-replay.ts` (capture the inputs of a trapping frame in the browser,
replay in Bun).

## Lights API

Point lights (lanterns, windows, fires, wisps) are accumulated into a **top-down light map**
(`render/lights.blood`): every light is one 16-float instance drawn as a quad into two world-aligned
rgba16f targets that cover the whole map (`T_LIGHT` 5: colour·falloff + weight, `T_LIGHTDIR` 6:
weighted direction / height / distance; 1024² at q 1, 512² / 1536² at q 0 / 2). The scene shaders
call `pointLight(worldPos, normal)` (in `shaders.COMMON`) which reconstructs a dominant light
direction and height per pixel: walls facing a lantern are lit, back faces and roofs above it are
not, the ground gets a soft pool, water mirrors it. Cost does not depend on the number of lights,
static lights cost no CPU per frame, and the same records drive additive **glow halos** (bloom does
the rest). Fragment shaders of modules may call `pointLight(vW, n)` too (main pass only: the maps
are bound to units 1 and 2 there).

Light record (`cityrender.lights.LS` = 16 floats):

| floats | meaning |
|---|---|
| 0-3 | x, y (absolute), z, radius (tiles) |
| 4-7 | linear colour r, g, b, intensity (~1 = a candle lantern, 3-5 = a house fire) |
| 8-11 | flicker 0..1, seed, flags, night threshold |
| 12-15 | halo size (0 = none), halo strength, 0, 0 |

Flags: `F_NIGHT` (1) on only after dusk (`smoothstep(threshold, threshold + 0.15, night)`, stagger
the threshold per light so lanterns light up one after another), `F_CURFEW` (2) a house light that
goes out at a per-light bedtime (21:50 … 01:00) until dawn. Dynamic lights have no flags.

**Static lights** (positions known at scene build): collect records at build time and emit them as
an instance buffer in your own id range, then draw that buffer in the light pass:

```blood
// build(...)
let ls: Vec<f32> = []
cityrender.lights.lantern(mut ls, pos, 3.0, 1.3, seed)            // warm dusk lantern with halo
cityrender.lights.push(mut ls, pos, radius, col, intensity, flicker, seed, flags, threshold, halo, halo_gain)
cityrender.mesh.emit_instances(mut out, MY_LIGHTS, ls)
// draw(f, fx, pass, mut c, mut inst)
if pass == cityrender.frame.PASS_LIGHTS { cityrender.lights.draw_static(mut c, MY_LIGHTS) }
```

**Dynamic lights** (moving / data-driven, per frame): in `PASS_LIGHTS` the `inst` argument of
`draw` *is the frame's light list*; append records:

```blood
if pass == cityrender.frame.PASS_LIGHTS {
    cityrender.lights.add(mut inst, pos, 4.0, cityrender.rgb(0xff7a20), 2.5, 0.4, seed, 0.8, 0.3)
}
```

Rules for `PASS_LIGHTS` (value 3, called once per frame before the shadow pass): only
`draw_static` / `c.draw(cityrender.lights.M_QUAD, buf, first, count)` on `c`, no state or program
changes (the recorded draws are replayed three times: light colour map, light direction map, halos);
only light records on `inst`. Modules that ignore `PASS_LIGHTS` are unaffected.

Built-in lights: every house-body building gets a door lantern (`cityrender.lights.door_lantern_pos`
returns its exact position and the door normal, so lantern *models* can be aligned to it) and a soft
window spill; public buildings (church, tavern, school, Rathaus, bath, library, hospital) stay lit
all night, houses follow the curfew. Watchmen carry lanterns (`fx_guilds`), fires light the
neighbourhood (`fx_drama`), the Kollegium tower glows and its wisp lights the square.

Other helpers for effect modules: program `cityrender.lights.P_PROP` (+ `P_SH_PROP` for shadows)
draws any standard-layout mesh instanced with `iA = (x, y, z, yaw)`, `iB = (scale, glow gain, 0, 0)`;
vertices with material aux.x = 4 glow (`emit = colour * glow gain`). `cityrender.fx.drama.particle`
+ `draw_particles` draw procedural billboards (flame sheets, smoke, embers, mist) animated on the GPU.

Post: bloom uses four widening separable blur passes; at night the bright-pass threshold drops,
bloom strength and vignette rise, and the composite grades moonlit areas blue-teal with lifted
blacks while lantern-lit (warm) pixels keep a golden, saturated tone (U[25]: bloom, vignette,
saturation, minute/1440; U[26]: 1/world size, light map on, point-light gain, bloom threshold;
U[27..30] burning/charred building footprints, U[31] their states — see `shaders.COMMON`).

Screenshot/debug overrides for these effects (packed in `client/blood/fx_drama.ts` /
`fx_guilds.ts`): `?fire=b4,b7&charred=b9&wolves=30,28&kfx=irrlicht,nebel,fehlschlag`.
fx sections used: module k = 0 (drama) at `fx[0..1]`, k = 5 (guilds) at `fx[10..11]`; data at
`64 + 400·k` (max 400 floats per module).
