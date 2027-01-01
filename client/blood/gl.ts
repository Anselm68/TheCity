// [Blood] Generic WebGL2 executor for the Blood renderer. Knows nothing about the scene: it owns
// GL objects addressed by ids (programs, meshes, instance buffers, render targets) and executes the
// command words produced by render/frame.blood (see render/cmd.blood for the format).

const NONE = 0xffffffff;
const STRIDE = 11; // floats per vertex (render/mesh.blood)

interface Prog { p: WebGLProgram; U: WebGLUniformLocation | null; P: WebGLUniformLocation | null; frame: number }
interface Mesh { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; count: number }
interface Inst { buf: WebGLBuffer; count: number; cap: number }
interface Target {
  id: number; kind: number; scale: number; format: number; samples: number;
  w: number; h: number;
  fbo: WebGLFramebuffer | null;       // render fbo (multisampled if samples > 0)
  tex: WebGLTexture | null;           // colour (or depth for depth-only) texture
  depthTex: WebGLTexture | null;
  rbColor: WebGLRenderbuffer | null; rbDepth: WebGLRenderbuffer | null;
  resolveFbo: WebGLFramebuffer | null;
}

export class GLExec {
  readonly gl: WebGL2RenderingContext;
  private progs = new Map<number, Prog>();
  private meshes = new Map<number, Mesh>();
  private insts = new Map<number, Inst>();
  private targets = new Map<number, Target>();
  private targetDesc: Float32Array = new Float32Array(0);
  private emptyVao: WebGLVertexArrayObject;
  private floatOk: boolean;
  private frameNo = 0;
  private cur: Prog | null = null;
  private screenW = 1; private screenH = 1;
  private bound: (WebGLTexture | null)[] = [null, null, null, null];
  drawCalls = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 nicht verfügbar");
    this.gl = gl;
    this.floatOk = !!gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("OES_texture_float_linear");
    this.emptyVao = gl.createVertexArray()!;
  }

  // ------------------------------------------------------------ programs
  addProgram(id: number, vs: string, fs: string): boolean {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) ?? "";
        console.error(`[blood] shader ${id}/${type === gl.VERTEX_SHADER ? "vs" : "fs"} failed:\n${log}`);
        const lines = src.split("\n"); const m = /0:(\d+)/.exec(log);
        if (m) console.error(lines.slice(Math.max(0, +m[1]! - 3), +m[1]! + 2).join("\n"));
        return null;
      }
      return s;
    };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return false;
    const p = gl.createProgram()!;
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(`[blood] link ${id} failed:`, gl.getProgramInfoLog(p)); return false; }
    gl.useProgram(p);
    for (let i = 0; i < 4; i++) { const l = gl.getUniformLocation(p, `T${i}`); if (l) gl.uniform1i(l, i); }
    this.progs.set(id, { p, U: gl.getUniformLocation(p, "U"), P: gl.getUniformLocation(p, "uP"), frame: -1 });
    return true;
  }

  // ------------------------------------------------------------ resources
  /** Parse a resource stream from cr_build: records [1 mesh | 2 instances | 0 end]. */
  loadResources(r: Float32Array) {
    let i = 0;
    while (i < r.length) {
      const type = r[i]!;
      if (type === 0) break;
      if (type === 1) {
        const id = r[i + 1]!, vc = r[i + 2]!, ic = r[i + 3]!;
        const v = r.subarray(i + 4, i + 4 + vc * STRIDE);
        const idx = Uint32Array.from(r.subarray(i + 4 + vc * STRIDE, i + 4 + vc * STRIDE + ic));
        this.setMesh(id, v, idx);
        i += 4 + vc * STRIDE + ic;
      } else if (type === 2) {
        const id = r[i + 1]!, n = r[i + 2]!, stride = r[i + 3]!;
        this.setInstances(id, r.subarray(i + 4, i + 4 + n * stride), n);
        i += 4 + n * stride;
      } else { console.error("[blood] bad resource record", type, "at", i); break; }
    }
  }

  setMesh(id: number, verts: Float32Array, idx: Uint32Array) {
    const gl = this.gl;
    let m = this.meshes.get(id);
    if (!m) {
      const vao = gl.createVertexArray()!, vbo = gl.createBuffer()!, ibo = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const B = STRIDE * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, B, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, B, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, B, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, B, 36);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bindVertexArray(null);
      m = { vao, vbo, ibo, count: 0 };
      this.meshes.set(id, m);
    }
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    m.count = idx.length;
  }

  setInstances(id: number, data: Float32Array, count: number) {
    const gl = this.gl;
    let b = this.insts.get(id);
    if (!b) { b = { buf: gl.createBuffer()!, count: 0, cap: 0 }; this.insts.set(id, b); }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
    if (data.byteLength > b.cap) { gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); b.cap = data.byteLength; }
    else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    b.count = count;
  }

  // ------------------------------------------------------------ targets
  setTargets(desc: Float32Array) { this.targetDesc = desc; this.resize(this.screenW, this.screenH, true); }

  resize(w: number, h: number, force = false) {
    if (!force && w === this.screenW && h === this.screenH) return;
    this.screenW = w; this.screenH = h;
    const gl = this.gl;
    for (const t of this.targets.values()) this.freeTarget(t);
    this.targets.clear();
    for (let i = 0; i + 4 < this.targetDesc.length; i += 5) {
      const id = this.targetDesc[i]!, kind = this.targetDesc[i + 1]!, scale = this.targetDesc[i + 2]!, format = this.targetDesc[i + 3]!;
      const samples = Math.min(this.targetDesc[i + 4]!, gl.getParameter(gl.MAX_SAMPLES) as number);
      const tw = scale > 0 ? Math.max(1, Math.floor(w * scale)) : -scale, th = scale > 0 ? Math.max(1, Math.floor(h * scale)) : -scale;
      const t: Target = { id, kind, scale, format, samples, w: tw, h: th, fbo: null, tex: null, depthTex: null, rbColor: null, rbDepth: null, resolveFbo: null };
      const half = format === 1 && this.floatOk;
      const ifmt = half ? gl.RGBA16F : gl.RGBA8, type = half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      const mkTex = (internal: number, fmt: number, ty: number, filter: number) => {
        const tx = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, tw, th, 0, fmt, ty, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tx;
      };
      t.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      if (kind === 1) { // depth only (shadow map with hardware compare)
        t.tex = mkTex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.tex, 0);
        gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      } else if (samples > 0) { // multisampled colour (+ depth) with a resolve texture
        t.rbColor = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, t.rbColor);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, ifmt, tw, th);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, t.rbColor);
        if (kind === 0) {
          t.rbDepth = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, t.rbDepth);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, tw, th);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rbDepth);
        }
        t.tex = mkTex(ifmt, gl.RGBA, type, gl.LINEAR);
        t.resolveFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.resolveFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      } else {
        t.tex = mkTex(ifmt, gl.RGBA, type, gl.LINEAR);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
        if (kind === 0) {
          t.rbDepth = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, t.rbDepth);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rbDepth);
        }
      }
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st !== gl.FRAMEBUFFER_COMPLETE) console.error(`[blood] target ${id} incomplete: 0x${st.toString(16)}`);
      this.targets.set(id, t);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private freeTarget(t: Target) {
    const gl = this.gl;
    gl.deleteFramebuffer(t.fbo); gl.deleteFramebuffer(t.resolveFbo);
    gl.deleteTexture(t.tex); gl.deleteTexture(t.depthTex);
    gl.deleteRenderbuffer(t.rbColor); gl.deleteRenderbuffer(t.rbDepth);
  }

  // ------------------------------------------------------------ execution
  exec(cmds: Uint32Array, n: number, uniforms: Float32Array, inst: Float32Array) {
    const gl = this.gl;
    const f = new Float32Array(cmds.buffer, cmds.byteOffset, cmds.length);
    this.frameNo++;
    this.drawCalls = 0;
    this.cur = null;
    let param: [number, number, number, number] = [0, 0, 0, 0];
    let i = 0;
    while (i < n) {
      const op = cmds[i]!;
      switch (op) {
        case 0: return;
        case 1: { // TARGET t clear r g b a
          const id = cmds[i + 1]!, clear = cmds[i + 2]!;
          const t = this.targets.get(id);
          if (id === 0 || !t) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.screenW, this.screenH); }
          else {
            // never sample a texture we are about to render into (feedback loop)
            for (let u = 0; u < 4; u++) if (this.bound[u] && this.bound[u] === t.tex) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); this.bound[u] = null; }
            gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h);
          }
          if (clear) {
            gl.clearColor(f[i + 3]!, f[i + 4]!, f[i + 5]!, f[i + 6]!);
            gl.depthMask(true);
            gl.clear((clear & 1 ? gl.COLOR_BUFFER_BIT : 0) | (clear & 2 ? gl.DEPTH_BUFFER_BIT : 0));
          }
          i += 7; break;
        }
        case 2: { // PROG p
          const p = this.progs.get(cmds[i + 1]!) ?? null;
          this.cur = p;
          if (p) {
            gl.useProgram(p.p);
            if (p.frame !== this.frameNo) { if (p.U) gl.uniform4fv(p.U, uniforms); p.frame = this.frameNo; }
            if (p.P) gl.uniform4f(p.P, param[0], param[1], param[2], param[3]);
          }
          i += 2; break;
        }
        case 3: { // STATE flags
          const s = cmds[i + 1]!;
          if (s & 1) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.depthMask(!!(s & 2));
          if (s & 4) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
          else if (s & 8) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
          else gl.disable(gl.BLEND);
          if (s & 16) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }
          else if (s & 32) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); }
          else gl.disable(gl.CULL_FACE);
          if (s & 64) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3.0); } else gl.disable(gl.POLYGON_OFFSET_FILL);
          i += 2; break;
        }
        case 4: { // TEX unit target
          const t = this.targets.get(cmds[i + 2]!);
          const unit = cmds[i + 1]!;
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, t?.tex ?? null);
          if (unit < 4) this.bound[unit] = t?.tex ?? null;
          i += 3; break;
        }
        case 5: { // PARAM
          param = [f[i + 1]!, f[i + 2]!, f[i + 3]!, f[i + 4]!];
          if (this.cur?.P) gl.uniform4f(this.cur.P, param[0], param[1], param[2], param[3]);
          i += 5; break;
        }
        case 6: { // DRAW mesh inst first count
          const m = this.meshes.get(cmds[i + 1]!), ib = cmds[i + 2]!, first = cmds[i + 3]!, cnt = cmds[i + 4]!;
          i += 5;
          if (!m || !this.cur || m.count === 0) break;
          gl.bindVertexArray(m.vao);
          if (ib !== NONE) {
            const b = this.insts.get(ib);
            const count = cnt === NONE ? (b ? b.count - first : 0) : cnt;
            if (!b || count <= 0) { gl.bindVertexArray(null); break; }
            gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
            for (let k = 0; k < 4; k++) {
              gl.enableVertexAttribArray(4 + k);
              gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, 64, first * 64 + k * 16);
              gl.vertexAttribDivisor(4 + k, 1);
            }
            gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, count);
            for (let k = 0; k < 4; k++) gl.disableVertexAttribArray(4 + k);
          } else {
            gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
          }
          gl.bindVertexArray(null);
          this.drawCalls++;
          break;
        }
        case 7: { // FULLSCREEN
          if (this.cur) { gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); this.drawCalls++; }
          i += 1; break;
        }
        case 8: { // UPLOAD buf offset count
          const id = cmds[i + 1]!, off = cmds[i + 2]!, cnt = cmds[i + 3]!;
          this.setInstances(id, inst.subarray(off, off + cnt), cnt / 16);
          i += 4; break;
        }
        case 9: { // RESOLVE t
          const t = this.targets.get(cmds[i + 1]!);
          if (t?.resolveFbo) {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fbo);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.resolveFbo);
            gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          }
          i += 2; break;
        }
        default:
          console.error("[blood] unknown command", op, "at", i);
          return;
      }
    }
  }
}
