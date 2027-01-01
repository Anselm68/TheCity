// [Blood] Entry of the Blood/WebGL2 client (/blood): WebSocket + shared state (client/state.ts), the
// existing HTML UI (client/ui3d.ts, unchanged), input → Blood camera, and the frame loop:
// pack agents → cr_frame (Blood) → GLExec.exec (generic WebGL2). All scene logic lives in render/.
import { REAL_SECONDS_PER_VILLAGE_MINUTE, WS_PATH, type AgentInfo, type AgentState, type Building, type ClientMsg, type Season, type ServerMsg } from "../../shared/protocol.ts";
import { S, type AgentView } from "../state.ts";
import {
  addChronicle, closeBuilding, drawDashboard, drawMinimap, initDashboard, initUI, recordInsideTalk, renderChronicle,
  select, selectBuilding, selectedBuilding, setCamAdapter, setConnected, setSender, updateBuildingPanel, updateDetail,
  updatePanel, updateTopbar, onGodAuth, sendSpeed,
} from "../ui3d.ts";
import { addZeitung, initZeitung, setZeitung } from "../zeitung.ts";
import { initBerichte, onBericht } from "../berichte.ts";
import { initSuche } from "../suche.ts";
import { ico } from "../icons.ts";
import { clamp } from "../util.ts";
import { CityWasm, CAM, CAMI, IN, MAX_AGENTS, AG, AS } from "./wasm.ts";
import { GLExec } from "./gl.ts";
import { SEASONS, packAgent, packBuildings, packMap } from "./pack.ts";
import { quality as gfxQuality, fpsLimit } from "../three/quality.ts"; // old client's Grafik select (ui3d.ts mounts it)
import { setPortraitProvider } from "../three/portrait.ts";
import * as THREE from "three";
import { Overlay, type OverlayInput, type BuildingBadgeInput } from "../three/overlay.ts"; // [Sprechblasen] DOM speech bubbles with the spoken text
import { FX_HEADER, FXK } from "./fxbuf.ts";
import { packDrama } from "./fx_drama.ts"; // [Blood WP1] burning houses, wolves
import { packGuilds } from "./fx_guilds.ts"; // [Blood WP1] watchmen's lanterns, Kollegium effects
import { packDevelopment } from "./fx_development.ts"; // [Blood WP2] paving, lanterns, wall, market, bridge
import { addCart, addHeart, packTransport } from "./fx_transport.ts"; // [Blood WP3] carts, hearts, Schmelzofen, site labels
import { packSmithy } from "./fx_smithy.ts"; // [Blood WP3] Kohlenmeiler, Erzgrube, anvil sparks, Haspel
import { packMoney } from "./fx_money.ts"; // [Blood WP3] Verfall, Stiftungen, Festschmuck, Zelte
import { packPeople } from "./fx_people.ts"; // [Blood WP4] people looks / poses
import { initPortraits } from "./portrait.ts"; // [Blood WP4] HUD portraits rendered by Blood
import { packLeisure } from "./fx_leisure.ts"; // [Blood WP4] Kegeln, Tanz, Kinderspiele
import { packBeing } from "./fx_being.ts"; // [Blood WP4] altar aura, oracle
import { initEntwFlight, packInauguration } from "./fx_inauguration.ts"; // [Blood WP4] inaugurations
import { packKnowledge } from "./fx_knowledge.ts"; // [Blood WP4] discovered laws
import { packWeather, weatherProps } from "./fx_weather.ts"; // [Blood WP5] weather, fog of war
import { fieldsStale, packAnimals, withFieldProps } from "./fx_animals.ts"; // [Blood WP6] crops, dogs

const params = new URLSearchParams(location.search);
const QMAP: Record<string, number> = { niedrig: 0, mittel: 1, hoch: 2, "0": 0, "1": 1, "2": 2 };
// quality tier: ?q=0|1|2|niedrig|mittel|hoch, else the old client's "Grafik" setting (three/quality.ts)
const quality = QMAP[params.get("q") ?? ""] ?? QMAP[gfxQuality] ?? 1;
// frame-rate limit (three/quality.ts fpsLimit, ?fps= override for measurements; 0 = unlimited)
const fpsOverride = params.has("fps") ? Number(params.get("fps")) : null;
// device pixel ratio cap per tier (?dpr= overrides)
const DPR_CAP = [1, 1.5, 2][quality]!;
// overrides for screenshots / debugging (same as the Three.js client): ?minute=1180&season=winter&day=30&cam=x,z,dist,yawDeg&storm=1
const ov = {
  minute: params.has("minute") ? Number(params.get("minute")) : null as number | null,
  season: params.get("season") as Season | null,
  day: params.has("day") ? Number(params.get("day")) : null as number | null,
  storm: params.get("storm") === "1",
  comet: params.get("comet") === "1", // [Komet] debug
};

// ---------------------------------------------------------------- setup
const stage = document.getElementById("stage")!;
const canvas = document.createElement("canvas");
canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
stage.appendChild(canvas);
const label = document.createElement("div");
label.style.cssText = "position:absolute;pointer-events:none;padding:2px 8px;border-radius:9px;background:rgba(28,19,12,.82);color:#f6ead2;font:13px/1.4 Cantarell,sans-serif;transform:translate(-50%,-100%);white-space:nowrap;display:none;z-index:5";
document.getElementById("overlay")!.appendChild(label);

const gx = new GLExec(canvas);
const W = await CityWasm.load("/assets/city.wasm");
gx.setTargets(W.targets(quality));
for (let id = 1; id <= W.e.cr_program_max(); id++) {
  const vs = W.programSrc(id, 0);
  if (!vs) continue;
  gx.addProgram(id, vs, W.programSrc(id, 1));
}
initPortraits("/assets/city.wasm", setPortraitProvider, () => S.buildingById);
initEntwFlight(W, () => ({ buildings: S.buildings, map: S.map, entw: S.stats?.entw }), (id) => selectBuilding(id), () => { if (S.follow) { S.follow = false; W.camInput(CAM.FOLLOW, 0); document.getElementById("followBtn")?.classList.remove("on"); } });
const epoch = performance.now();
const secs = (t: number) => (t - epoch) / 1000;

// agent slots: stable index per living agent (Blood keeps per-slot state)
const slotOf = new Map<string, number>();
const idOfSlot: (string | null)[] = [];
const freeSlots: number[] = [];
function slot(id: string): number {
  let s = slotOf.get(id);
  if (s !== undefined) return s;
  s = freeSlots.pop() ?? idOfSlot.length;
  if (s >= MAX_AGENTS) return -1;
  slotOf.set(id, s); idOfSlot[s] = id;
  W.ast.f32().fill(0, s * AS, s * AS + AS); // fresh state (re-initialised by Blood)
  return s;
}
function freeSlot(id: string) {
  const s = slotOf.get(id);
  if (s === undefined) return;
  slotOf.delete(id); idOfSlot[s] = null; freeSlots.push(s);
}

let minimapCanvas: HTMLCanvasElement | null = null;
let mapW = 0, mapH = 0;
setCamAdapter({
  centerOn: (x, y) => W.camInput(CAM.JUMP, x, y, 0),
  viewQuad: (out) => {
    const q = W.viewQuad();
    out.length = 0;
    for (let k = 0; k < 4; k++) out.push([q[k * 2]!, q[k * 2 + 1]!]);
  },
  minimapBase: () => minimapCanvas,
});
initUI();
initZeitung();
initBerichte();
initDashboard();
initSuche({
  icon: ico("suche"),
  onAgent: (id) => { W.camInput(CAM.DIST, Math.min(W.cam.f32()[CAMI.DIST]!, 16)); select(id, true); S.follow = true; W.camInput(CAM.FOLLOW, 1); document.getElementById("followBtn")?.classList.add("on"); },
  onBuilding: (id) => {
    const b = S.buildingById.get(id); if (!b) return;
    W.camInput(CAM.DIST, Math.min(W.cam.f32()[CAMI.DIST]!, 17)); W.camInput(CAM.JUMP, b.x + b.w / 2, b.y + b.h / 2, 0);
    S.follow = false; W.camInput(CAM.FOLLOW, 0); document.getElementById("followBtn")?.classList.remove("on"); selectBuilding(id);
  },
});

// ---------------------------------------------------------------- world build
let built = false;
let rebuildTimer = 0;
function buildWorld(mask: number) {
  if (!S.map) return;
  const t0 = performance.now();
  const m = packMap(S.map);
  // props + synthetic kinds: field states (20, WP6) and fog of war (97, WP5); Blood readers filter by kind
  const props = weatherProps(withFieldProps(m.props, S.stats?.economy?.fields, S.map), S.map);
  const res = W.build(m.terrain, m.elev, props, packBuildings(S.buildings), S.map.width, S.map.height, mask | ((quality + 1) << 8));
  if (!res) { console.error("[blood] scene build failed"); return; }
  gx.loadResources(res);
  if (!built) {
    mapW = S.map.width; mapH = S.map.height;
    const px = W.minimap(m.terrain, m.elev, mapW, mapH);
    minimapCanvas = document.createElement("canvas");
    minimapCanvas.width = mapW; minimapCanvas.height = mapH;
    minimapCanvas.getContext("2d")!.putImageData(new ImageData(px, mapW, mapH), 0, 0);
    W.camInit();
    W.camInput(CAM.DIST, 14, 1);
    const camP = params.get("cam");
    if (camP) {
      const [x, z, d, yaw] = camP.split(",").map(Number);
      W.camInput(CAM.JUMP, x!, z!, 1);
      if (d) W.camInput(CAM.DIST, d, 1);
      if (yaw !== undefined && !isNaN(yaw)) W.camInput(CAM.YAW, (yaw * Math.PI) / 180, 1);
      W.camSnap();
    }
    built = true;
  }
  console.log(`[blood] scene build ${mask} in ${Math.round(performance.now() - t0)} ms (${(res.length / 1e6).toFixed(2)} M floats)`);
}
const scheduleRebuild = () => { clearTimeout(rebuildTimer); rebuildTimer = window.setTimeout(() => buildWorld(1 | 2 | 16), 400); };

// ---------------------------------------------------------------- network
let ws: WebSocket | null = null;
let retry = 1000;
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${WS_PATH}`);
  ws.onopen = () => { S.connected = true; retry = 1000; setConnected(true); };
  ws.onclose = () => { S.connected = false; setConnected(false); setTimeout(connect, retry); retry = Math.min(retry * 1.6, 8000); };
  ws.onerror = () => ws?.close();
  ws.onmessage = (ev) => { let m: ServerMsg; try { m = JSON.parse(ev.data as string); } catch { return; } handle(m); };
}
const send = (m: ClientMsg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
setSender(send);
setConnected(false);
connect();

function addAgent(info: AgentInfo) {
  S.infos.set(info.id, info);
  const ex = S.agents.get(info.id);
  if (ex) { ex.info = info; return; }
  const home = S.buildingById.get(info.homeId);
  const x = home ? home.door.x + 0.5 : 0, y = home ? home.door.y + 0.5 : 0;
  const v: AgentView = { info, st: undefined as unknown as AgentState, fx: x, fy: y, tx: x, ty: y, t0: 0, x, y, phase: 0, born: performance.now(), seen: false };
  S.agents.set(info.id, v);
  slot(info.id);
}

let clockBase = { minute: 0, at: 0, speed: 1 };
function handle(m: ServerMsg) {
  switch (m.type) {
    case "init": {
      S.map = m.map; S.buildings = m.buildings;
      S.buildingById = new Map(m.buildings.map((b) => [b.id, b]));
      S.agents.clear(); slotOf.clear(); idOfSlot.length = 0; freeSlots.length = 0; W.ast.f32().fill(0);
      for (const a of m.agents) addAgent(a);
      S.dead = new Map((m.dead ?? []).map((d) => [d.id, d]));
      S.time = m.time; S.stats = m.stats;
      clockBase = { minute: m.time.minute, at: performance.now(), speed: m.time.fast ?? m.time.speed };
      S.chronicle = [...m.chronicle].sort((a, b) => b.year - a.year || b.day - a.day);
      S.hist = [{ t: performance.now(), s: m.stats }];
      renderChronicle();
      setZeitung(m.zeitung ?? []);
      buildWorld(31);
      updateTopbar();
      break;
    }
    case "tick": {
      const now = performance.now();
      S.time = m.time; S.stats = m.stats;
      clockBase = { minute: m.time.minute, at: now, speed: m.time.fast ?? m.time.speed };
      S.tickInterval = clamp(now - S.lastTick, 80, 600);
      S.lastTick = now;
      for (const st of m.agents) {
        let v = S.agents.get(st.id);
        if (!v) { const info = S.infos.get(st.id); if (!info) continue; addAgent(info); v = S.agents.get(st.id)!; }
        const jump = !v.seen || Math.hypot(st.x - v.x, st.y - v.y) > 4;
        v.fx = jump ? st.x : v.x; v.fy = jump ? st.y : v.y;
        v.tx = st.x; v.ty = st.y; v.t0 = now;
        if (jump) { v.x = st.x; v.y = st.y; }
        v.st = st; v.seen = true;
      }
      const last = S.hist[S.hist.length - 1];
      if (!last || now - last.t > 1000) { S.hist.push({ t: now, s: m.stats }); if (S.hist.length > 900) S.hist.shift(); }
      updateTopbar();
      if (built && fieldsStale(S.stats?.economy?.fields, now)) buildWorld(4); // crops follow the field states
      recordInsideTalk(m.agents);
      if (S.selected) updatePanel();
      updateBuildingPanel();
      break;
    }
    case "agentAdded": addAgent(m.agent); break;
    case "agentDied": {
      const i = S.infos.get(m.id), y = S.time?.year ?? 0;
      if (i) S.dead.set(m.id, { id: i.id, name: i.name, sex: i.sex, job: i.job, birthYear: i.birthYear, deathYear: y, age: y - i.birthYear, cause: m.cause });
      S.agents.delete(m.id); freeSlot(m.id);
      if (S.selected === m.id) select(null);
      break;
    }
    case "chronicle": addChronicle(m.entry); break;
    case "zeitung": addZeitung(m.issue); break;
    case "bericht": onBericht(m.id); break;
    case "houseLook": { const b = S.buildingById.get(m.id); if (b) { b.look = m.look; scheduleRebuild(); updateBuildingPanel(true); } break; }
    case "building": {
      const old = S.buildingById.get(m.building.id);
      if (old) { const i = S.buildings.indexOf(old); if (i >= 0) S.buildings[i] = m.building; }
      else S.buildings.push(m.building);
      S.buildingById.set(m.building.id, m.building);
      scheduleRebuild(); updateBuildingPanel(true);
      break;
    }
    case "fog": if (S.map) { S.map.known = m.known; if (built) buildWorld(16); } break; // fog of war lives in the fx build
    case "godAuth": onGodAuth(m.ok, m.ctx); break;
    case "agentDetail": if (m.detail.id === S.selected) { S.detail = m.detail; updateDetail(); updatePanel(); } break;
    case "cart": addCart(m.cart); break;
    case "heart": addHeart(m.building, !!m.secret); break;
    default: break;
  }
}

// ---------------------------------------------------------------- input
let drag: { x: number; y: number; moved: boolean; btn: number } | null = null;
let hoverAt: [number, number] | null = null;
let hoverSlot = -1;
const stopFollow = () => { if (S.follow) { S.follow = false; W.camInput(CAM.FOLLOW, 0); document.getElementById("followBtn")?.classList.remove("on"); } };
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  drag = { x: e.clientX, y: e.clientY, moved: false, btn: e.button };
});
canvas.addEventListener("pointermove", (e) => {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > (e.pointerType === "touch" ? 10 : 4)) drag.moved = true;
    if (drag.moved) {
      if (drag.btn === 2 || drag.btn === 1 || e.shiftKey) { W.camInput(CAM.ROTATE, -dx * 0.006); W.camInput(CAM.TILT, dy * 0.005); }
      else { W.camInput(CAM.PAN, dx, dy, canvas.clientHeight); stopFollow(); }
      drag.x = e.clientX; drag.y = e.clientY;
    }
  }
  if (e.pointerType === "mouse") hoverAt = [e.clientX, e.clientY];
});
const pointerEnd = (e: PointerEvent) => {
  if (e.type === "pointerup" && drag && !drag.moved && drag.btn === 0) {
    const r = canvas.getBoundingClientRect();
    const hit = W.pick(nPacked, e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    if (hit >= 0 && idOfSlot[hit]) select(idOfSlot[hit]!);
    else if (hit <= -2 && S.buildings[-2 - hit]) selectBuilding(S.buildings[-2 - hit]!.id);
    else { select(null); closeBuilding(); }
  }
  drag = null;
};
canvas.addEventListener("pointerup", pointerEnd);
canvas.addEventListener("pointercancel", pointerEnd);
canvas.addEventListener("pointerleave", () => { hoverAt = null; hoverSlot = -1; S.hover = null; label.style.display = "none"; });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); W.camInput(CAM.ZOOM, Math.pow(1.0018, e.deltaY)); }, { passive: false });
document.getElementById("followBtn")?.addEventListener("click", () => W.camInput(CAM.FOLLOW, S.follow ? 1 : 0)); // ui3d toggles S.follow first
const keys = new Set<string>();
window.addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).tagName === "INPUT") return;
  keys.add(e.key.toLowerCase());
  if (e.key === "+" || e.key === "=") W.camInput(CAM.ZOOM, 0.8);
  if (e.key === "-") W.camInput(CAM.ZOOM, 1.25);
  if (e.key === "Escape") { select(null); closeBuilding(); }
  if (e.key === "Home") W.camInput(CAM.RESET);
  if (e.key === " ") { sendSpeed(S.time?.speed ? 0 : 1); e.preventDefault(); }
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------------------- speech bubbles
// [Sprechblasen] the Blood badge only shows "•••"; the spoken words are DOM bubbles (same look as the old client)
const bubbles = new Overlay(document.getElementById("overlay")!);
const bubblePool: OverlayInput[] = [];
const bubbleProject = (p: THREE.Vector3) => {
  const q = W.project(p.x, p.y, p.z, lastCw, lastCh);
  if (q[3]! < 0.5) return null;
  const c = W.cam.f32();
  return { x: q[0]!, y: q[1]!, dist: Math.hypot(p.x - c[CAMI.EX]!, p.y - c[CAMI.EY]!, p.z - c[CAMI.EZ]!) };
};
let lastCw = 1, lastCh = 1;

// [Komet] the camera looks down on the village and rarely sees the sky, so the comet is also painted as a soft
// overlay in the upper corner at night. If the real sky comet (shader) is on screen, the overlay steps aside.
let cometEl: HTMLCanvasElement | null = null;
const COMET_DIR = (() => { const v = [-0.62, 0.22, -0.75]; const l = Math.hypot(v[0]!, v[1]!, v[2]!); return v.map((x) => x / l); })();
function cometCanvas(): HTMLCanvasElement {
  // a painted night-sky band at the top edge (like the backdrop of a diorama) with the comet in it
  const W0 = 1600, H0 = 300;
  const c = document.createElement("canvas");
  c.width = W0; c.height = H0; c.id = "comet";
  Object.assign(c.style, { position: "fixed", left: "0", top: "0", width: "100vw", height: "min(38vh, 360px)", pointerEvents: "none", opacity: "0", transition: "opacity 2.5s", zIndex: "1" });
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, H0);
  sky.addColorStop(0, "rgba(8,14,34,0.95)"); sky.addColorStop(0.5, "rgba(14,24,52,0.78)"); sky.addColorStop(1, "rgba(20,32,64,0)");
  g.fillStyle = sky; g.fillRect(0, 0, W0, H0);
  for (let i = 0; i < 260; i++) { // stars, thinning towards the village
    const x = (i * 613) % W0, y = ((i * 379) % 1000) / 1000; const yy = y * y * H0 * 0.8;
    g.fillStyle = `rgba(225,232,255,${(0.25 + ((i * 31) % 10) / 14) * (1 - y)})`; const r = (i % 7 === 0) ? 1.8 : 1.1; g.fillRect(x, yy, r, r);
  }
  const hx = W0 * 0.72, hy = 150, ang = Math.atan2(-105, -420), len = 470; // tail sweeps up to the left
  g.save(); g.translate(hx, hy); g.rotate(ang); g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i++) {
    const w = [40, 22, 9][i]!, a = [0.14, 0.2, 0.32][i]!;
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, `rgba(215,232,255,${a})`); gr.addColorStop(0.5, `rgba(165,195,255,${a * 0.45})`); gr.addColorStop(1, "rgba(150,180,255,0)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -3); g.quadraticCurveTo(len * 0.5, -w, len, -w * 1.5); g.lineTo(len, w * 0.5); g.quadraticCurveTo(len * 0.5, w * 0.45, 0, 3); g.closePath(); g.fill();
  }
  g.restore();
  g.globalCompositeOperation = "lighter";
  const rg = g.createRadialGradient(hx, hy, 0, hx, hy, 30);
  rg.addColorStop(0, "rgba(255,252,240,1)"); rg.addColorStop(0.2, "rgba(230,240,255,0.75)"); rg.addColorStop(1, "rgba(180,210,255,0)");
  g.fillStyle = rg; g.beginPath(); g.arc(hx, hy, 30, 0, Math.PI * 2); g.fill();
  return c;
}
function updateCometOverlay(on: boolean, minute: number) {
  const night = minute >= 1200 || minute < 300 ? 1 : minute >= 1140 ? (minute - 1140) / 60 : minute < 360 ? (360 - minute) / 60 : 0;
  let vis = on ? night : 0;
  if (vis > 0) { // real sky comet visible? then no overlay
    const c = W.cam.f32(), d = 60;
    const q = W.project(c[CAMI.EX]! + COMET_DIR[0]! * d, c[CAMI.EY]! + COMET_DIR[1]! * d, c[CAMI.EZ]! + COMET_DIR[2]! * d, lastCw, lastCh);
    if (q[3]! > 0.5 && q[0]! > 0 && q[0]! < lastCw && q[1]! > 0 && q[1]! < lastCh) vis = 0;
  }
  if (!cometEl && vis > 0) { cometEl = cometCanvas(); document.body.appendChild(cometEl); }
  if (cometEl) { const o = vis.toFixed(2); if (cometEl.style.opacity !== o) cometEl.style.opacity = o; }
}
function updateBubbles(now: number, cw: number, ch: number) {
  lastCw = cw; lastCh = ch;
  const st = W.ast.f32();
  const list: OverlayInput[] = [];
  let pi = 0;
  for (let s = 0; s < idOfSlot.length; s++) {
    const id = idOfSlot[s];
    const v = id ? S.agents.get(id) : undefined;
    if (!v || !v.st || !v.seen || !v.st.say || v.st.inside) continue;
    const inp = bubblePool[pi] ?? (bubblePool[pi] = { id: "", pos: new THREE.Vector3(), name: "", showName: false, emotion: null, say: null, sayTo: null, priority: 0 });
    pi++;
    inp.id = id!;
    inp.pos.set(st[s * AS]!, st[s * AS + 5]! + 0.8, st[s * AS + 1]!);
    inp.name = v.info.name;
    inp.emotion = null; // Blood draws the emotion tokens
    inp.say = v.st.say.text;
    inp.sayTo = v.st.say.to ?? null;
    inp.priority = id === S.selected ? 2 : id === S.hover ? 1 : 0;
    list.push(inp);
  }
  const far = W.cam.f32()[CAMI.DIST] ?? 30;
  const maxB = far < 18 ? 10 : far < 35 ? 6 : far < 55 ? 3 : 1;
  bubbles.update(list, bubbleProject, cw, ch, maxB, 0, now);
  updateOccupancy(cw, ch, far);
}

// [Belegung] badge above each building: how many villagers are inside, with their strongest moods
let hoverBld: string | null = null;
const occ = new Map<string, { n: number; e: { e: string; k: number }[] }>();
const bbPool: BuildingBadgeInput[] = [];
const hoverB = { id: "", pos: new THREE.Vector3(), name: "" };
bubbles.onBuildingClick = (id) => selectBuilding(id);
function buildingTop(b: Building, out: THREE.Vector3) {
  const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
  const h = b.kind === "church" ? 8.5 : b.kind === "mill" ? 6.5 : b.kind === "house" ? [0, 2.6, 3.8, 4.8, 5.8][b.stufe ?? 2]! : b.kind === "well" || b.kind === "graveyard" || b.kind === "market" ? 1.6 : 4.0;
  out.set(cx, W.height(cx, cz) + h, cz);
}
function updateOccupancy(cw: number, ch: number, far: number) {
  occ.clear();
  for (const v of S.agents.values()) {
    const inside = v.st?.inside;
    if (!inside) continue;
    let o = occ.get(inside);
    if (!o) occ.set(inside, (o = { n: 0, e: [] }));
    o.n++;
    o.e.push({ e: v.st.shown, k: v.st.shown === "calm" ? v.st.intensity * 0.3 : v.st.intensity });
  }
  const bl: BuildingBadgeInput[] = [];
  let bi = 0;
  for (const [id, o] of occ) {
    const b = S.buildingById.get(id);
    if (!b) continue;
    o.e.sort((a, c) => c.k - a.k);
    const inp = bbPool[bi] ?? (bbPool[bi] = { id: "", pos: new THREE.Vector3(), count: 0, emos: [], selected: false });
    bi++;
    inp.id = id; buildingTop(b, inp.pos); inp.count = o.n;
    inp.emos.length = 0;
    for (const x of o.e) { if (inp.emos.length >= 4) break; inp.emos.push(x.e as BuildingBadgeInput["emos"][number]); }
    inp.selected = id === selectedBuilding(); // [Belegung] highlight the open building's badge
    bl.push(inp);
  }
  const selB = selectedBuilding(); // [Belegung] the open building keeps its badge even when empty
  if (selB && !occ.has(selB)) {
    const b = S.buildingById.get(selB);
    if (b) {
      const inp = bbPool[bi] ?? (bbPool[bi] = { id: "", pos: new THREE.Vector3(), count: 0, emos: [], selected: false });
      bi++;
      inp.id = selB; buildingTop(b, inp.pos); inp.count = 0; inp.emos.length = 0; inp.selected = true;
      bl.push(inp);
    }
  }
  const hb = hoverBld ? S.buildingById.get(hoverBld) : undefined;
  if (hb) { hoverB.id = hb.id; hoverB.name = hb.name; buildingTop(hb, hoverB.pos); }
  bubbles.updateBuildings(bl, hb ? hoverB : null, bubbleProject, cw, ch, far);
}

// ---------------------------------------------------------------- frame loop
let nPacked = 0;
let lastFrame = performance.now(), lastUi = 0, lastHover = 0, frames = 0;
function packAgents(now: number) {
  const a = W.agents.f32();
  const year = S.time?.year ?? 0;
  let n = 0;
  for (let s = 0; s < idOfSlot.length; s++) {
    const id = idOfSlot[s];
    const v = id ? S.agents.get(id) : undefined;
    if (!v) { a.fill(0, s * AG, s * AG + AG); n = s + 1; continue; }
    const visible = v.seen && !!v.st && (!v.st.inside || id === S.selected);
    // interpolation is done in Blood: pass both snapshots + arrival time
    packAgent(a, s * AG, v.info, v.st, [v.fx, v.fy], [v.tx, v.ty], secs(v.t0), visible, year);
    packPeople(a, s * AG, v.info, v.st, year, ov.season ?? S.time?.season, S.buildingById);
    // [Sprechblasen] no "•••" badge where the DOM bubble already shows the words
    if (bubbles.hasBubble(id!)) { const f = a[s * AG + 14]!; if ((f >>> 20) & 1) a[s * AG + 14] = f - (1 << 20); }
    // keep S.agents positions for the HTML UI (minimap dots, panels)
    const k = clamp((now - v.t0) / S.tickInterval, 0, 1);
    v.x = v.fx + (v.tx - v.fx) * k; v.y = v.fy + (v.ty - v.fy) * k;
    n = s + 1;
  }
  return n;
}

// frame-rate limit as in the old client; after 20 s without input at most 30 frames/s
let lastInput = performance.now();
for (const ev of ["pointerdown", "pointermove", "wheel", "keydown"]) window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true });

/** Fill the fx input buffer: every module writes its section + header (fxbuf.ts); returns the storm input. */
function packFx(now: number, dt: number, day: number): number {
  const hg = (x: number, z: number) => W.height(x, z);
  const st = S.stats;
  let fx = W.fx.f32();
  let at = FX_HEADER;
  at += packDrama(fx, at, st?.village, S.buildings);
  at += packSmithy(fx, at);
  at += packTransport(W, fx, at, now, dt, slotOf);
  at += packLeisure(fx, at, st?.freizeit, hg);
  at += packBeing(fx, at, st?.wesen, S.buildingById, dt, hg);
  at += packGuilds(fx, at, S.agents, slotOf, st?.gilden);
  at += packInauguration(fx, at, st?.entw, S.buildings, dt, hg);
  at += packKnowledge(fx, at, st?.entw);
  at += packMoney(fx, at);
  at += packDevelopment(fx, at, st?.entw);
  at += packAnimals(() => W.fx.f32(), at, S.agents, S.buildingById, hg);
  fx = W.fx.f32();
  const [storm, used] = packWeather(fx, at, now, ov.storm || S.rainUntil > now, day, (S.time?.year ?? 0) + (S.stats?.economy?.weather ?? 1));
  at += used;
  fxUsed = at;
  return storm;
}
let fxUsed = 0;
// debug: ?heart=<buildingId> lets hearts rise above that house every 3 s
const heartDemo = params.get("heart");
if (heartDemo) setInterval(() => addHeart(heartDemo, false), 3000);

function frame(now: number) {
  {
    let lim = fpsOverride ?? fpsLimit;
    if (now - lastInput > 20000 && keys.size === 0 && fpsOverride === null) lim = lim ? Math.min(lim, 30) : 30;
    if (lim && now - lastFrame < 1000 / lim - 1.5) { requestAnimationFrame(frame); return; }
  }
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  const dpr = params.has("dpr") ? Number(params.get("dpr")) : Math.min(window.devicePixelRatio || 1, DPR_CAP);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  const pw = Math.max(1, Math.round(cw * dpr)), ph = Math.max(1, Math.round(ch * dpr));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  gx.resize(pw, ph);

  // keyboard camera
  let kx = 0, ky = 0;
  if (keys.has("arrowleft") || keys.has("a")) kx -= 1;
  if (keys.has("arrowright") || keys.has("d")) kx += 1;
  if (keys.has("arrowup") || keys.has("w")) ky -= 1;
  if (keys.has("arrowdown") || keys.has("s")) ky += 1;
  if (kx || ky) { W.camInput(CAM.PAN, -kx * 900 * dt, -ky * 900 * dt, ch); stopFollow(); }
  if (keys.has("q")) W.camInput(CAM.ROTATE, dt * 1.6);
  if (keys.has("e")) W.camInput(CAM.ROTATE, -dt * 1.6);
  if (keys.has("r")) W.camInput(CAM.TILT, dt * 0.9);
  if (keys.has("f")) W.camInput(CAM.TILT, -dt * 0.9);

  if (built && !W.dead) {
    nPacked = packAgents(now);
    const t = S.time;
    let minute = ov.minute ?? (t ? clockBase.minute + ((now - clockBase.at) / 1000) * clockBase.speed / REAL_SECONDS_PER_VILLAGE_MINUTE : 600);
    if (t && ov.minute === null) minute = Math.min(minute, clockBase.minute + 30);
    minute = ((minute % 1440) + 1440) % 1440;
    const day = ov.day ?? t?.day ?? 1;
    const storm = packFx(now, dt, day); // before taking the input view (packers call into wasm)
    const inp = W.input.f32();
    inp[IN.TIME] = secs(now); inp[IN.DT] = dt; inp[IN.W] = pw; inp[IN.H] = ph;
    inp[IN.MINUTE] = minute;
    inp[IN.SEASON] = SEASONS.indexOf(ov.season ?? t?.season ?? "spring");
    inp[IN.DAY] = day;
    inp[IN.TICK] = S.tickInterval / 1000;
    inp[IN.SELECTED] = S.selected ? slotOf.get(S.selected) ?? -1 : -1;
    inp[IN.HOVER] = hoverSlot;
    inp[IN.STORM] = storm;
    inp[IN.QUALITY] = quality;
    inp[IN.CSSW] = cw; inp[IN.CSSH] = ch;
    const cometOn = ov.comet || !!S.stats?.village?.comet;
    inp[IN.COMET] = cometOn ? 1 : 0;
    updateCometOverlay(cometOn, minute);
    const n = W.frame(nPacked);
    if (n > 0) gx.exec(W.cmds.u32(), n, W.uni.f32(), W.inst.f32());
    frames++;

    if (hoverAt && now - lastHover > 80 && !drag?.moved) {
      lastHover = now;
      const r = canvas.getBoundingClientRect();
      const hit = W.pick(nPacked, hoverAt[0] - r.left, hoverAt[1] - r.top, r.width, r.height);
      hoverSlot = hit >= 0 ? hit : -1;
      hoverBld = hit <= -2 ? S.buildings[-2 - hit]?.id ?? null : null; // [Belegung] building name on hover
      S.hover = hit >= 0 ? idOfSlot[hit] ?? null : null;
      canvas.style.cursor = hit !== -1 ? "pointer" : drag ? "grabbing" : "grab";
    }
    // name tag above the hovered villager
    const tagSlot = hoverSlot >= 0 ? hoverSlot : -1;
    const tagId = tagSlot >= 0 ? idOfSlot[tagSlot] : null;
    if (tagId) {
      const st = W.ast.f32();
      const p = W.project(st[tagSlot * AS]!, st[tagSlot * AS + 5]! + 0.95, st[tagSlot * AS + 1]!, cw, ch);
      const info = S.infos.get(tagId);
      if (p[3]! > 0.5 && info) { label.style.display = "block"; label.style.left = `${p[0]}px`; label.style.top = `${p[1]}px`; label.textContent = info.name; }
      else label.style.display = "none";
    } else label.style.display = "none";
    updateBubbles(now, cw, ch);
  }
  if (now - lastUi > 250) { lastUi = now; drawMinimap(); drawDashboard(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug hook for automated tests / screenshots
(window as unknown as { __city: unknown }).__city = {
  S, W, gx, select, selectBuilding, ov, slotOf, idOfSlot,
  frames: () => frames, quality, fxUsed: () => fxUsed,
  pickAt: (x: number, y: number) => { const r = canvas.getBoundingClientRect(); return W.pick(nPacked, x - r.left, y - r.top, r.width, r.height); },
};
