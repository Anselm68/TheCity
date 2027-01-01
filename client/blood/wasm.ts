// [Blood] Loader + typed wrappers for render/ (city.wasm). Owns every persistent buffer that Blood
// reads/writes (world cache, camera, agent state, per-frame outputs) inside wasm linear memory.
// Slices are passed as (ptr, len) pairs; views are recreated after each call because Blood may
// grow the memory.

type Exports = WebAssembly.Exports & {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?: () => void;
  __blood_last_trap_ptr?: () => number;
  blood_alloc(n: number, align: number): number;
  blood_free(p: number, n: number): void;
  cr_version(): number;
  cr_cache_size(w: number, h: number, nb: number): number;
  cr_cam_size(): number;
  cr_build(tp: number, tn: number, ep: number, en: number, pp: number, pn: number, bp: number, bn: number, w: number, h: number, mask: number, cp: number, cn: number, op: number, on: number): number;
  cr_targets(q: number, op: number, on: number): number;
  cr_program_max(): number;
  cr_program_src(id: number, stage: number, op: number, on: number): number;
  cr_cam_init(cp: number, cn: number, kp: number, kn: number): void;
  cr_cam_input(cp: number, cn: number, op: number, a: number, b: number, c: number): void;
  cr_cam_snap(cp: number, cn: number, kp: number, kn: number): void;
  cr_frame(cp: number, cn: number, ip: number, inn: number, ap: number, an: number, sp: number, sn: number, kp: number, kn: number,
    fp: number, fn: number, up: number, un: number, np: number, nn: number, mp: number, mn: number): number;
  cr_pick(cp: number, cn: number, kp: number, kn: number, ap: number, an: number, sp: number, sn: number, x: number, y: number, w: number, h: number): number;
  cr_view_quad(cp: number, cn: number, op: number, on: number): void;
  cr_height(kp: number, kn: number, x: number, z: number): number;
  cr_project(cp: number, cn: number, x: number, y: number, z: number, w: number, h: number, op: number, on: number): void;
  cr_minimap(tp: number, tn: number, ep: number, en: number, w: number, h: number, op: number, on: number): number;
};

/** A typed array living in wasm memory (ptr + element count). */
export class WBuf {
  constructor(private w: CityWasm, readonly ptr: number, readonly len: number, readonly kind: "f32" | "u32" | "u8") {}
  get bytes() { return this.len * (this.kind === "u8" ? 1 : 4); }
  f32(): Float32Array { return new Float32Array(this.w.mem.buffer, this.ptr, this.len); }
  u32(): Uint32Array { return new Uint32Array(this.w.mem.buffer, this.ptr, this.len); }
  u8(): Uint8Array { return new Uint8Array(this.w.mem.buffer, this.ptr, this.len); }
  free() { this.w.e.blood_free(this.ptr, this.bytes); }
}

export const MAX_AGENTS = 1024;
/** dynamic instance output (floats): people + every module's per-frame instances (frame.Frame.cap) */
export const INST_FLOATS = 262144;
/** fx input buffer (floats), see fxbuf.ts */
export const FX_FLOATS = 16384;
export const AG = 16, AS = 10;

export class CityWasm {
  e!: Exports;
  mem!: WebAssembly.Memory;
  dead = false;
  // persistent buffers
  cam!: WBuf; input!: WBuf; agents!: WBuf; ast!: WBuf; uni!: WBuf; inst!: WBuf; cmds!: WBuf; fx!: WBuf; quad!: WBuf; proj!: WBuf;
  cache: WBuf | null = null;
  private out: WBuf | null = null;
  private text: WBuf | null = null;

  static async load(url: string): Promise<CityWasm> {
    const res = await fetch(url, { cache: "no-store" });
    const { instance } = await WebAssembly.instantiateStreaming(res, {});
    return CityWasm.init(instance);
  }

  /** For tests (Bun): instantiate from bytes. */
  static async fromBytes(bytes: ArrayBuffer): Promise<CityWasm> {
    const { instance } = await WebAssembly.instantiate(bytes, {});
    return CityWasm.init(instance);
  }

  private static init(instance: WebAssembly.Instance): CityWasm {
    const w = new CityWasm();
    w.e = instance.exports as Exports;
    w.mem = w.e.memory;
    w.e.__wasm_call_ctors?.();
    w.cam = w.alloc(w.e.cr_cam_size(), "f32");
    w.input = w.alloc(16, "f32");
    w.agents = w.alloc(MAX_AGENTS * AG, "f32");
    w.ast = w.alloc(MAX_AGENTS * AS, "f32");
    w.uni = w.alloc(132, "f32"); // vec4 U[33] (frame.U_COUNT)
    w.inst = w.alloc(INST_FLOATS, "f32");
    w.cmds = w.alloc(65536, "u32");
    w.fx = w.alloc(FX_FLOATS, "f32");
    w.quad = w.alloc(8, "f32");
    w.proj = w.alloc(4, "f32");
    w.cam.f32().fill(0); w.ast.f32().fill(0); w.agents.f32().fill(0); w.fx.f32().fill(0);
    return w;
  }

  alloc(n: number, kind: "f32" | "u32" | "u8"): WBuf {
    const bytes = n * (kind === "u8" ? 1 : 4);
    const p = this.e.blood_alloc(Math.max(16, bytes), 16) >>> 0;
    if (!p) throw new Error(`blood_alloc(${bytes}) failed`);
    return new WBuf(this, p, n, kind);
  }

  /** Describe the last Blood trap (after an exception from an export). */
  trapInfo(err: unknown): string {
    try {
      const p = this.e.__blood_last_trap_ptr?.() ?? 0;
      if (p) {
        const v = new DataView(this.mem.buffer, p >>> 0, 16);
        const kind = v.getUint32(0, true), expr = v.getUint32(4, true), fw = v.getUint32(8, true), fl = v.getUint32(12, true);
        const fn = fl > 0 ? new TextDecoder().decode(new Uint8Array(this.mem.buffer, fw, fl)) : "";
        if (kind || expr || fl) return `Blood trap kind=${kind} expr=${expr} in ${fn} (${String(err)})`;
      }
    } catch { /* ignore */ }
    return String(err);
  }

  /** Run an export; on a trap the instance is dead (Blood rejects re-entry) — log once. */
  call<T>(name: string, f: () => T, fallback: T): T {
    if (this.dead) return fallback;
    try { return f(); } catch (err) {
      this.dead = true;
      console.error(`[blood] ${name} failed:`, this.trapInfo(err));
      return fallback;
    }
  }

  private copyIn(data: ArrayLike<number>, kind: "f32" | "u8"): WBuf {
    const b = this.alloc(Math.max(1, data.length), kind);
    if (kind === "f32") b.f32().set(data); else b.u8().set(data);
    return b;
  }

  /** Scene build → resource stream (Float32Array copy, safe to keep). Also fills the world cache.
   *  mask: registry.B_* bits | (quality + 1) << 8 (nature density / detail; 0 = high). */
  build(terrain: Uint8Array, elev: Float32Array, props: Float32Array, buildings: Float32Array, w: number, h: number, mask: number): Float32Array | null {
    const nb = buildings.length / 20;
    const need = this.e.cr_cache_size(w, h, nb);
    if (!this.cache || this.cache.len < need) {
      // keep the old contents (the nature chunk table survives builds without the nature mask)
      const nc = this.alloc(Math.ceil(need * 1.1), "f32");
      if (this.cache) { nc.f32().set(this.cache.f32().subarray(0, Math.min(this.cache.len, nc.len))); this.cache.free(); }
      this.cache = nc;
    }
    const t = this.copyIn(terrain, "u8"), e = this.copyIn(elev, "f32"), p = this.copyIn(props, "f32"), b = this.copyIn(buildings, "f32");
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!this.out) this.out = this.alloc(4 << 20, "f32");
        const cache = this.cache!, out = this.out;
        const n = this.call("cr_build", () => this.e.cr_build(t.ptr, terrain.length, e.ptr, elev.length, p.ptr, props.length, b.ptr, buildings.length,
          w, h, mask, cache.ptr, cache.len, out.ptr, out.len) >>> 0, 0);
        if (n === 0) return null;
        if (n <= out.len) return new Float32Array(this.mem.buffer, out.ptr, n).slice();
        out.free(); this.out = this.alloc(Math.ceil(n * 1.25), "f32");
      }
      return null;
    } finally { t.free(); e.free(); p.free(); b.free(); }
  }

  targets(quality: number): Float32Array {
    const b = this.alloc(64, "f32");
    const n = this.e.cr_targets(quality, b.ptr, b.len);
    const r = new Float32Array(this.mem.buffer, b.ptr, n).slice();
    b.free();
    return r;
  }

  programSrc(id: number, stage: number): string {
    if (!this.text) this.text = this.alloc(1 << 17, "u8");
    const n = this.e.cr_program_src(id, stage, this.text.ptr, this.text.len) >>> 0;
    if (n === 0) return "";
    if (n > this.text.len) { this.text.free(); this.text = this.alloc(n * 2, "u8"); return this.programSrc(id, stage); }
    return new TextDecoder().decode(new Uint8Array(this.mem.buffer, this.text.ptr, n));
  }

  camInit() { const c = this.cache!; this.call("cr_cam_init", () => this.e.cr_cam_init(this.cam.ptr, this.cam.len, c.ptr, c.len), undefined); }
  camSnap() { const c = this.cache!; this.call("cr_cam_snap", () => this.e.cr_cam_snap(this.cam.ptr, this.cam.len, c.ptr, c.len), undefined); }
  camInput(op: number, a = 0, b = 0, c = 0) { this.call("cr_cam_input", () => this.e.cr_cam_input(this.cam.ptr, this.cam.len, op, a, b, c), undefined); }

  /** One frame; returns the number of command words (0 = nothing to draw). */
  frame(nAgents: number): number {
    const c = this.cache;
    if (!c) return 0;
    return this.call("cr_frame", () => this.e.cr_frame(this.cam.ptr, this.cam.len, this.input.ptr, this.input.len,
      this.agents.ptr, nAgents * AG, this.ast.ptr, this.ast.len, c.ptr, c.len, this.fx.ptr, this.fx.len,
      this.uni.ptr, this.uni.len, this.inst.ptr, this.inst.len, this.cmds.ptr, this.cmds.len) >>> 0, 0);
  }

  pick(nAgents: number, x: number, y: number, w: number, h: number): number {
    const c = this.cache;
    if (!c) return -1;
    return this.call("cr_pick", () => this.e.cr_pick(this.cam.ptr, this.cam.len, c.ptr, c.len, this.agents.ptr, nAgents * AG, this.ast.ptr, this.ast.len, x, y, w, h), -1);
  }

  viewQuad(): Float32Array {
    this.call("cr_view_quad", () => this.e.cr_view_quad(this.cam.ptr, this.cam.len, this.quad.ptr, this.quad.len), undefined);
    return this.quad.f32();
  }

  height(x: number, z: number): number {
    const c = this.cache;
    return c ? this.call("cr_height", () => this.e.cr_height(c.ptr, c.len, x, z), 0) : 0;
  }

  project(x: number, y: number, z: number, w: number, h: number): Float32Array {
    this.call("cr_project", () => this.e.cr_project(this.cam.ptr, this.cam.len, x, y, z, w, h, this.proj.ptr, this.proj.len), undefined);
    return this.proj.f32();
  }

  minimap(terrain: Uint8Array, elev: Float32Array, w: number, h: number): Uint8ClampedArray<ArrayBuffer> {
    const t = this.copyIn(terrain, "u8"), e = this.copyIn(elev, "f32"), o = this.alloc(w * h * 4, "u8");
    this.call("cr_minimap", () => this.e.cr_minimap(t.ptr, terrain.length, e.ptr, elev.length, w, h, o.ptr, o.len), 0);
    const r = new Uint8ClampedArray(o.u8());
    t.free(); e.free(); o.free();
    return r;
  }
}

// camera ops (render/camera.blood)
export const CAM = { PAN: 1, ROTATE: 2, TILT: 3, ZOOM: 4, JUMP: 5, DIST: 6, YAW: 7, FOLLOW: 8, RESET: 9, GLIDE: 10 } as const;
// camera state indices used by the host (read-only)
export const CAMI = { TX: 0, TZ: 1, DIST: 2, YAW: 3, CDIST: 8, FOLLOW: 11, EX: 16, EY: 17, EZ: 18 } as const;
// frame input indices (render/frame.blood)
export const IN = { TIME: 0, DT: 1, W: 2, H: 3, MINUTE: 4, SEASON: 5, DAY: 6, TICK: 7, SELECTED: 8, HOVER: 9, STORM: 10, QUALITY: 11, CSSW: 12, CSSH: 13, COMET: 14 } as const;
