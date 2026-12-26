// World renderer: terrain, depth-sorted props/buildings/agents, effects, overlays.
import type { Season } from "../shared/protocol.ts";
import { cropOverlay, snowOverlay } from "./terrain.ts";
import { drawAgent, drawEmotion, propSprite } from "./sprites.ts";
import { S, type AgentView } from "./state.ts";
import { T, clamp, hash2 } from "./util.ts";

export const ZOOMS = [1, 1.5, 2, 3, 4, 6];
export const cam = { x: 0, y: 0, zi: 3, get z() { return ZOOMS[this.zi]!; } };

let canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let vw = 0, vh = 0;

export function initRenderer(c: HTMLCanvasElement) {
  canvas = c;
  ctx = c.getContext("2d")!;
  resize();
  addEventListener("resize", resize);
}

function resize() {
  vw = canvas.width = innerWidth;
  vh = canvas.height = innerHeight;
}

export function screenToWorld(sx: number, sy: number) {
  const z = cam.z;
  return { x: (sx - vw / 2) / z + cam.x, y: (sy - vh / 2) / z + cam.y };
}
export function worldToScreen(wx: number, wy: number) {
  const z = cam.z;
  return { x: Math.round((wx - cam.x) * z + vw / 2), y: Math.round((wy - cam.y) * z + vh / 2) };
}

export function clampCam() {
  if (!S.map) return;
  cam.x = clamp(cam.x, 0, S.map.width * T);
  cam.y = clamp(cam.y, 0, S.map.height * T);
}

/** Pick agent near screen point, returns id. */
export function pickAgent(sx: number, sy: number): string | null {
  const w = screenToWorld(sx, sy);
  let best: string | null = null, bd = 1e9;
  for (const a of S.agents.values()) {
    if (a.st.inside) continue;
    const ax = a.x * T, ay = a.y * T - 7;
    const d = Math.hypot(ax - w.x, ay - w.y);
    if (d < 9 && d < bd) { bd = d; best = a.info.id; }
  }
  return best;
}

// ---------------------------------------------------------------- light & seasons
export function darkness(minute: number): number {
  // 0 = full day, 1 = deep night
  const h = minute / 60;
  if (h < 5) return 1;
  if (h < 7.5) return 1 - (h - 5) / 2.5;
  if (h < 18.5) return 0;
  if (h < 21.5) return (h - 18.5) / 3;
  return 1;
}
function twilight(minute: number): number {
  const h = minute / 60;
  const a = Math.max(0, 1 - Math.abs(h - 6.5) / 1.3), b = Math.max(0, 1 - Math.abs(h - 19.5) / 1.6);
  return Math.max(a, b);
}

// ---------------------------------------------------------------- frame
interface Drawable { y: number; draw: () => void }

export function render(now: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#1d2618";
  ctx.fillRect(0, 0, vw, vh);
  const map = S.map, terr = S.terrain;
  if (!map || !terr) return;
  const z = cam.z;
  const season: Season = S.time?.season ?? "summer";
  const minute = S.time?.minute ?? 720;
  const dark = darkness(minute);
  const tSec = now / 1000;

  // world transform (integer translation keeps pixels crisp)
  const ox = Math.round(vw / 2 - cam.x * z), oy = Math.round(vh / 2 - cam.y * z);
  ctx.setTransform(z, 0, 0, z, ox, oy);
  ctx.imageSmoothingEnabled = false;

  // visible world rect (with margin)
  const x0 = -ox / z - 40, y0 = -oy / z - 60, x1 = x0 + vw / z + 80, y1 = y0 + vh / z + 120;

  ctx.drawImage(terr.canvas, 0, 0);
  const crop = cropOverlay(map, season);
  if (crop) ctx.drawImage(crop, 0, 0);
  if (season === "winter") ctx.drawImage(snowOverlay(map), 0, 0);

  // water shimmer
  if (season !== "winter") {
    ctx.fillStyle = "rgba(225,240,255,0.55)";
    for (const i of terr.waterTiles) {
      const tx = (i % map.width) * T, ty = Math.floor(i / map.width) * T;
      if (tx < x0 || tx > x1 || ty < y0 || ty > y1) continue;
      for (let k = 0; k < 2; k++) {
        const h = hash2(i, k, 77);
        const a = Math.sin(tSec * (0.8 + h) + h * 20);
        if (a < 0.55) continue;
        const px = tx + Math.floor(h * 12) + Math.round(Math.sin(tSec * 0.5 + h * 9) * 2);
        const py = ty + Math.floor(hash2(i, k, 78) * 14);
        ctx.globalAlpha = (a - 0.55) * 2;
        ctx.fillRect(px, py, 3, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // collect drawables
  const items: Drawable[] = [];
  for (const p of map.props) {
    const px = p.x * T, py = p.y * T;
    if (px < x0 || px > x1 || py < y0 || py > y1) continue;
    const sp = propSprite(p, season);
    items.push({ y: py, draw: () => ctx.drawImage(sp.c, Math.round(px - sp.ax), Math.round(py - sp.ay)) });
  }
  for (const b of S.buildings) {
    const sp = S.bSprites.get(b.id);
    if (!sp) continue;
    const bx = b.x * T, by = b.y * T;
    if (bx + b.w * T < x0 || bx > x1 || by + b.h * T < y0 || by > y1 + 60) continue;
    items.push({
      y: by + b.h * T - 1,
      draw: () => {
        ctx.drawImage(sp.day, bx + sp.ox, by + sp.oy);
        if (season === "winter") ctx.drawImage(sp.snowRoof, bx + sp.ox, by + sp.oy);
        if (sp.sails) drawSails(bx + sp.sails.x, by + sp.sails.y, sp.sails.r, tSec * ((S.time?.speed ?? 1) > 0 ? 0.6 : 0));
      },
    });
  }
  const speech: AgentView[] = [];
  for (const a of S.agents.values()) {
    if (!a.seen) continue;
    const wx = a.x * T, wy = a.y * T;
    if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue;
    const sel = a.info.id === S.selected, hov = a.info.id === S.hover;
    if (a.st.inside && !sel) continue;
    const age = (S.time?.year ?? 0) - a.info.birthYear;
    const child = a.info.job === "child" || age < 13;
    const fade = clamp((now - a.born) / 1500, 0, 1);
    items.push({
      y: wy,
      draw: () => {
        if (sel || hov) {
          ctx.strokeStyle = sel ? "#ffe060" : "rgba(255,255,255,0.8)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy), 5, 2.5, 0, 0, Math.PI * 2); ctx.stroke();
        }
        drawAgent(ctx, a.info, a.st, wx, wy, a.phase, child, a.st.inside ? 0.35 : fade);
        if (!a.st.inside && (a.st.shown !== "calm" || sel) && (a.st.intensity > 0.35 || sel || hov))
          drawEmotion(ctx, a.st.shown, wx, wy - (child ? 16 : 21), fade);
        if (fade < 1) sparkle(wx, wy - 8, fade, tSec);
      },
    });
    if (a.st.say && !a.st.inside) speech.push(a);
  }
  for (const g of S.ghosts) {
    const wx = g.x * T, wy = g.y * T, f = clamp(1 - (now - g.t) / 6000, 0, 1);
    items.push({
      y: wy,
      draw: () => {
        ctx.globalAlpha = f;
        ctx.fillStyle = "#3a3030"; ctx.fillRect(Math.round(wx) - 1, Math.round(wy) - 9, 2, 9); ctx.fillRect(Math.round(wx) - 3, Math.round(wy) - 7, 6, 2);
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.fillRect(Math.round(wx) - 1, Math.round(wy) - 12 - (1 - f) * 14, 2, 2);
        ctx.globalAlpha = 1;
      },
    });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // chimney smoke (after objects, before light)
  drawSmoke(tSec, season, dark, x0, y0, x1, y1);

  // ---- light & season grading (screen space)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const tint: Record<Season, string | null> = {
    spring: "rgba(180,255,170,0.05)", summer: "rgba(255,225,140,0.07)", autumn: "rgba(230,140,60,0.11)", winter: "rgba(160,190,255,0.10)",
  };
  if (tint[season]) { ctx.fillStyle = tint[season]!; ctx.fillRect(0, 0, vw, vh); }
  const tw = twilight(minute);
  if (tw > 0) { ctx.fillStyle = `rgba(255,130,60,${0.16 * tw})`; ctx.fillRect(0, 0, vw, vh); }
  if (dark > 0) {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = `rgba(${Math.round(255 - 200 * dark)},${Math.round(255 - 185 * dark)},${Math.round(255 - 120 * dark)},1)`;
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalCompositeOperation = "source-over";
    // lit windows and doors
    ctx.setTransform(z, 0, 0, z, ox, oy);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = clamp(dark * 1.3, 0, 1);
    for (const b of S.buildings) {
      const sp = S.bSprites.get(b.id);
      if (!sp) continue;
      const bx = b.x * T, by = b.y * T;
      if (bx + b.w * T < x0 || bx > x1 || by + b.h * T < y0 || by > y1 + 60) continue;
      // some houses go dark late at night
      if (b.kind === "house" && minute > 23 * 60 && hash2(b.x, b.y, 5) > 0.35) continue;
      if (b.kind === "house" && minute < 5 * 60) continue;
      ctx.drawImage(sp.lights, bx + sp.ox, by + sp.oy);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // rain
  if (now < S.rainUntil) drawRain(now);

  // speech bubbles & name labels in screen space (crisp text)
  drawSpeech(speech);
  const lab = S.hover ?? null;
  if (lab) {
    const a = S.agents.get(lab);
    if (a) {
      const p = worldToScreen(a.x * T, a.y * T);
      label(a.info.name, p.x, p.y + 6);
    }
  }
}

function sparkle(wx: number, wy: number, f: number, t: number) {
  ctx.fillStyle = `rgba(255,250,200,${1 - f})`;
  for (let i = 0; i < 6; i++) {
    const a = i + t * 3, r = 4 + f * 6;
    ctx.fillRect(Math.round(wx + Math.cos(a) * r), Math.round(wy + Math.sin(a) * r), 1, 1);
  }
}

function drawSails(cx: number, cy: number, r: number, t: number) {
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 4; i++) {
    const a = t + (i * Math.PI) / 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    ctx.strokeStyle = "#4a3424"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ca * r, sa * r); ctx.stroke();
    // cloth panel
    const px = -sa, py = ca;
    ctx.fillStyle = "rgba(240,230,210,0.95)";
    ctx.beginPath();
    ctx.moveTo(ca * 4, sa * 4);
    ctx.lineTo(ca * r, sa * r);
    ctx.lineTo(ca * r + px * 4, sa * r + py * 4);
    ctx.lineTo(ca * 4 + px * 4, sa * 4 + py * 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,90,60,0.6)"; ctx.lineWidth = 0.5;
    for (let k = 7; k < r; k += 4) { ctx.beginPath(); ctx.moveTo(ca * k, sa * k); ctx.lineTo(ca * k + px * 4, sa * k + py * 4); ctx.stroke(); }
  }
  ctx.fillStyle = "#3a2a1a"; ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();
}

function drawSmoke(t: number, season: Season, dark: number, x0: number, y0: number, x1: number, y1: number) {
  for (const b of S.buildings) {
    const sp = S.bSprites.get(b.id);
    if (!sp || !sp.smoke.length) continue;
    const bx = b.x * T, by = b.y * T;
    if (bx < x0 - 40 || bx > x1 || by < y0 || by > y1 + 60) continue;
    const always = b.kind === "smithy" || b.kind === "bakery" || b.kind === "tavern";
    const h = hash2(b.x, b.y, 3);
    if (!always && !(season === "winter" || season === "autumn" || dark > 0.2 || h > 0.6)) continue;
    const s0 = sp.smoke[0]!;
    for (let i = 0; i < 6; i++) {
      const life = ((t * 0.35 + i / 6 + h) % 1);
      const px = bx + s0.x + Math.sin(life * 5 + h * 10) * 2 + life * 7;
      const py = by + s0.y - life * 22;
      const r = 1.5 + life * 3.5;
      ctx.fillStyle = `rgba(${b.kind === "smithy" ? "120,115,110" : "215,215,210"},${0.55 * (1 - life)})`;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawRain(now: number) {
  ctx.fillStyle = "rgba(40,50,70,0.22)";
  ctx.fillRect(0, 0, vw, vh);
  ctx.strokeStyle = "rgba(190,205,230,0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const t = now / 1000;
  for (let i = 0; i < 260; i++) {
    const hx = hash2(i, 1, 9), hy = hash2(i, 2, 9);
    const x = ((hx * vw + t * 240) % (vw + 40)) - 20;
    const y = ((hy * vh + t * 700 * (0.8 + hx * 0.4)) % (vh + 40)) - 20;
    ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 12);
  }
  ctx.stroke();
  // occasional lightning
  if (Math.sin(t * 0.7) > 0.995 || hash2(Math.floor(t * 4), 0, 3) > 0.995) {
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(0, 0, vw, vh);
  }
}

function label(text: string, x: number, y: number) {
  ctx.font = "bold 12px Georgia, serif";
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = "rgba(30,22,14,0.85)";
  ctx.fillRect(Math.round(x - w / 2), y, Math.round(w), 17);
  ctx.fillStyle = "#f4e8cc";
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillText(text, x, y + 3);
  ctx.textAlign = "left";
}

function wrap(text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}

function drawSpeech(list: AgentView[]) {
  // priority: selected, hovered, then nearest to screen centre; cap count
  const z = cam.z;
  const ranked = list
    .map((a) => ({ a, p: worldToScreen(a.x * T, a.y * T) }))
    .sort((u, v) => {
      const pu = u.a.info.id === S.selected || u.a.info.id === S.hover ? -1e9 : 0;
      const pv = v.a.info.id === S.selected || v.a.info.id === S.hover ? -1e9 : 0;
      return pu + Math.hypot(u.p.x - vw / 2, u.p.y - vh / 2) - (pv + Math.hypot(v.p.x - vw / 2, v.p.y - vh / 2));
    })
    .slice(0, z >= 2 ? 10 : 5);
  ctx.font = "12px Georgia, serif";
  ctx.textBaseline = "top";
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  for (const { a, p } of ranked) {
    const lines = wrap(`${a.st.say!.text}`, 170);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14;
    const h = lines.length * 15 + 8;
    const headY = p.y - (a.info.job === "child" ? 14 : 22) * z;
    let bx = Math.round(p.x - w / 2), by = Math.round(headY - h - 10);
    // avoid overlap: nudge up
    for (let k = 0; k < 6; k++) {
      const hit = placed.find((q) => bx < q.x + q.w && bx + w > q.x && by < q.y + q.h && by + h > q.y);
      if (!hit) break;
      by = hit.y - h - 4;
    }
    placed.push({ x: bx, y: by, w, h });
    const sel = a.info.id === S.selected;
    ctx.fillStyle = sel ? "rgba(255,250,225,0.97)" : "rgba(252,246,230,0.93)";
    ctx.strokeStyle = "rgba(60,40,20,0.85)";
    ctx.lineWidth = 1.5;
    roundRect(bx, by, w, h, 6);
    ctx.fill(); ctx.stroke();
    // tail
    ctx.beginPath();
    ctx.moveTo(p.x - 4, by + h - 1); ctx.lineTo(p.x, Math.min(headY - 2, by + h + 8)); ctx.lineTo(p.x + 4, by + h - 1);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x - 4, by + h); ctx.lineTo(p.x, Math.min(headY - 2, by + h + 8)); ctx.lineTo(p.x + 4, by + h); ctx.stroke();
    ctx.fillStyle = "#2a1e12";
    lines.forEach((l, i) => ctx.fillText(l, bx + 7, by + 5 + i * 15));
  }
}

function roundRect(x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
