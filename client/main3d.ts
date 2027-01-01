// TheCity 3D client entry: WebSocket + state (same protocol as the 2D client), input, main loop.
import { fpsLimit } from "./three/quality.ts"; // [Sparen]
import { REAL_SECONDS_PER_VILLAGE_MINUTE, WS_PATH, type AgentInfo, type AgentState, type ClientMsg, type Season, type ServerMsg } from "../shared/protocol.ts";
import { S, type AgentView } from "./state.ts";
import { World3D } from "./three/scene.ts";
import { DramaFx } from "./three/drama3d.ts"; // [Drama] burning houses, wolves
import { SmithyFx } from "./three/smithy3d.ts"; // [Schmiede] Kohlenmeiler, Erzgrube, anvil sparks
import { TransportFx } from "./three/transport3d.ts"; // [Transport] carts, hearts, Schmelzofen glow, site labels
import { Animals } from "./three/animals.ts"; // [Bewohner]
import { initSiteNav } from "./sites.ts"; // [Transport] "Zur Grube" etc.
import { PEOPLE_ENV } from "./three/people.ts"; // [Optik]
import {
  addChronicle, closeBuilding, drawDashboard, drawMinimap, initDashboard, initUI, recordInsideTalk, renderChronicle,
  select, selectBuilding, selectedBuilding, setCamAdapter, setConnected, setSender, updateBuildingPanel, updateDetail,
  updatePanel, updateTopbar,
  onGodAuth, sendSpeed, // [Gottpasswort] [Tempopasswort]
} from "./ui3d.ts";
import { clamp } from "./util.ts";
import { addZeitung, initZeitung, setZeitung } from "./zeitung.ts"; // [Wissen & Chronik] Dorfzeitung
import { initBerichte, onBericht } from "./berichte.ts"; // [Monatsbericht] Berichte panel
import { setPortraitRenderer } from "./three/portrait.ts"; // [Oberfläche]
import { FreizeitFx } from "./three/freizeit3d.ts"; // [Freizeit] Kegel, Tanzbaum, Murmeln at gatherings
import { initSuche } from "./suche.ts"; // [Suche]
import { ico } from "./icons.ts"; // [Suche]
import { WesenFx } from "./three/wesen3d.ts"; // [Wesen] light pillar, oracle glow, blessing sparks, curse cloud
import { GildenFx } from "./three/gilden3d.ts"; // [Gilden] watchmen's lanterns, Kollegium wisp / mist / backfire flash
import { EinweihungFx, entwTarget } from "./three/einweihung3d.ts"; // [Optik2] garlands, petals, camera flight to projects
import { WissenFx } from "./three/wissen3d.ts"; // [Optik2] discovered laws visible in the world
import { GeldFx } from "./three/geld3d.ts"; // [Geld] Verfall, Stiftungen, Festschmuck, Zelte der Knechte
import { EntwFx } from "./three/entw3d.ts"; // [Entwicklung] Steinwege, Laternen, Stadtmauer, Marktstände, Steinbrücke, Planwagen

const params = new URLSearchParams(location.search);
const world = new World3D(document.getElementById("stage")!, document.getElementById("overlay")!, {
  fx: params.get("fx") !== "0",
  dpr: params.has("dpr") ? Number(params.get("dpr")) : undefined,
});
const dramaFx = new DramaFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Drama]
const smithyFx = new SmithyFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Schmiede]
const transportFx = new TransportFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0, document.getElementById("overlay")!); // [Transport]
const freizeitFx = new FreizeitFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Freizeit]
const wesenFx = new WesenFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Wesen]
const gildenFx = new GildenFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Gilden]
const entwFx = new EntwFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Entwicklung]
const einweihungFx = new EinweihungFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Optik2]
const wissenFx = new WissenFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0, (x, z) => world.terrain?.waterLevelAt(x, z) ?? 0); // [Optik2]
const geldFx = new GeldFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Geld]
const animals = new Animals(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Bewohner] dogs, cats, horses, pigs, geese, bird flocks
const cc = world.camCtl;
setCamAdapter({
  centerOn: (x, y) => cc.jumpTo(x, y),
  viewQuad: (out) => world.viewQuad(out),
  minimapBase: () => world.terrain?.minimap ?? null,
});
setPortraitRenderer(world.renderer); // [Oberfläche] villager portraits use the scene renderer
initUI();
initZeitung(); // [Wissen & Chronik]
initBerichte(); // [Monatsbericht]
initDashboard();
world.overlay.onBuildingClick = (id) => selectBuilding(id);
initSuche({ // [Suche] find a person or building: select it, fly there, follow the person
  icon: ico("suche"),
  onAgent: (id) => { cc.dist = Math.min(cc.dist, 16); select(id, true); S.follow = true; document.getElementById("followBtn")?.classList.add("on"); },
  onBuilding: (id) => { const b = S.buildingById.get(id); if (!b) return; cc.dist = Math.min(cc.dist, 17); cc.jumpTo(b.x + b.w / 2, b.y + b.h / 2); S.follow = false; document.getElementById("followBtn")?.classList.remove("on"); selectBuilding(id); },
});
{ // [Transport] site labels select the site; dashboard buttons fly the camera there
  const goSite = (b: { id: string; x: number; y: number; w: number; h: number }) => {
    cc.dist = Math.min(cc.dist, 17); cc.jumpTo(b.x + b.w / 2, b.y + b.h / 2);
    S.follow = false; document.getElementById("followBtn")?.classList.remove("on");
    document.getElementById("dashboard")?.classList.remove("open"); document.getElementById("dashBtn")?.classList.remove("on");
    selectBuilding(b.id);
  };
  transportFx.onSiteClick = (id) => { const b = S.buildingById.get(id); if (b) goSite(b); };
  initSiteNav(document.getElementById("dashboard")!, goSite);
}
{ // [Optik2] tab "Entwicklung": a click on a built or running project flies the camera there
  document.getElementById("dashboard")!.addEventListener("pointerdown", (e) => {
    const el = (e.target as HTMLElement).closest("[data-entwgo]") as HTMLElement | null;
    if (!el) return;
    const t = entwTarget(el.dataset.entwgo!, S.buildings, S.map, S.stats?.entw, world.terrain?.bridges);
    if (!t) return;
    e.preventDefault();
    cc.dist = t.dist; cc.jumpTo(t.x, t.z);
    if (t.yaw !== undefined) cc.yaw = t.yaw + Math.PI * 2 * Math.round((cc.yaw - t.yaw) / (Math.PI * 2)); // turn towards the front
    S.follow = false; document.getElementById("followBtn")?.classList.remove("on");
    document.getElementById("dashboard")?.classList.remove("open"); document.getElementById("dashBtn")?.classList.remove("on");
    if (t.b) selectBuilding(t.b.id);
  });
}
let hoverBuilding: string | null = null;

// optional overrides for screenshots / debugging: ?minute=1180&season=winter&day=30&cam=x,z,dist,yawDeg
const ov = {
  minute: params.has("minute") ? Number(params.get("minute")) : null as number | null,
  season: (params.get("season") as Season | null),
  day: params.has("day") ? Number(params.get("day")) : null as number | null,
  storm: params.get("storm") === "1",
};

// ---------------------------------------------------------------- network
let ws: WebSocket | null = null;
let retry = 1000;
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${WS_PATH}`);
  ws.onopen = () => { S.connected = true; retry = 1000; setConnected(true); };
  ws.onclose = () => {
    S.connected = false; setConnected(false);
    setTimeout(connect, retry);
    retry = Math.min(retry * 1.6, 8000);
  };
  ws.onerror = () => ws?.close();
  ws.onmessage = (ev) => {
    let m: ServerMsg;
    try { m = JSON.parse(ev.data as string); } catch { return; }
    handle(m);
  };
}
const send = (m: ClientMsg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
setSender(send);
setConnected(false);
connect();

function addAgent(info: AgentInfo, fresh: boolean) {
  S.infos.set(info.id, info);
  const existing = S.agents.get(info.id);
  if (existing) { existing.info = info; world.addPerson(info, false); return; } // upsert
  const home = S.buildingById.get(info.homeId);
  const x = home ? home.door.x + 0.5 : 0, y = home ? home.door.y + 0.5 : 0;
  const v: AgentView = {
    info, st: undefined as unknown as AgentState,
    fx: x, fy: y, tx: x, ty: y, t0: 0, x, y, phase: Math.random() * 6,
    born: fresh ? performance.now() : -1e9, seen: false,
  };
  S.agents.set(info.id, v);
  world.addPerson(info, fresh);
}

let initialised = false;
let clockBase = { minute: 0, at: 0, speed: 1 };
function handle(m: ServerMsg) {
  switch (m.type) {
    case "init": {
      S.map = m.map;
      S.buildings = m.buildings;
      S.buildingById = new Map(m.buildings.map((b) => [b.id, b]));
      S.agents.clear();
      PEOPLE_ENV.year = m.time.year; PEOPLE_ENV.tierOf = (id) => S.buildingById.get(id)?.look?.tier; // [Optik] age + wealth for the villagers' looks
      world.initWorld(m.map, m.buildings, ov.season ?? m.time.season);
      for (const a of m.agents) addAgent(a, false);
      S.dead = new Map((m.dead ?? []).map((d) => [d.id, d])); // [Suche]
      S.time = m.time; S.stats = m.stats;
      clockBase = { minute: m.time.minute, at: performance.now(), speed: m.time.fast ?? m.time.speed }; // [Nachtraffer]
      S.chronicle = [...m.chronicle].sort((a, b) => b.year - a.year || b.day - a.day);
      S.hist = [{ t: performance.now(), s: m.stats }];
      renderChronicle();
      setZeitung(m.zeitung ?? []); // [Wissen & Chronik]
      if (!initialised) {
        const p = world.terrain!.plaza;
        cc.dist = 14;
        cc.jumpTo(p.x, p.z + 0.5, true);
        const camP = params.get("cam");
        if (camP) {
          const [x, z, d, yaw] = camP.split(",").map(Number);
          cc.tx = x!; cc.tz = z!; if (d) cc.dist = d; if (yaw !== undefined && !isNaN(yaw)) cc.yaw = (yaw * Math.PI) / 180;
          cc.jumpTo(cc.tx, cc.tz, true);
        }
        initialised = true;
      }
      updateTopbar();
      break;
    }
    case "tick": {
      const now = performance.now();
      S.time = m.time; S.stats = m.stats;
      clockBase = { minute: m.time.minute, at: now, speed: m.time.fast ?? m.time.speed }; // [Nachtraffer]
      PEOPLE_ENV.year = m.time.year; // [Optik]
      S.tickInterval = clamp(now - S.lastTick, 80, 600);
      S.lastTick = now;
      for (const st of m.agents) {
        let v = S.agents.get(st.id);
        if (!v) {
          const info = S.infos.get(st.id);
          if (!info) continue;
          addAgent(info, false);
          v = S.agents.get(st.id)!;
        }
        const jump = !v.seen || Math.hypot(st.x - v.x, st.y - v.y) > 4;
        v.fx = jump ? st.x : v.x; v.fy = jump ? st.y : v.y;
        v.tx = st.x; v.ty = st.y; v.t0 = now;
        if (jump) { v.x = st.x; v.y = st.y; }
        v.st = st; v.seen = true;
      }
      const last = S.hist[S.hist.length - 1];
      if (!last || now - last.t > 1000) {
        S.hist.push({ t: now, s: m.stats });
        if (S.hist.length > 900) S.hist.shift();
      }
      updateTopbar();
      recordInsideTalk(m.agents);
      if (S.selected) updatePanel();
      updateBuildingPanel();
      break;
    }
    case "agentAdded": addAgent(m.agent, true); break;
    case "agentDied": {
      { const i = S.infos.get(m.id), y = S.time?.year ?? 0; if (i) S.dead.set(m.id, { id: i.id, name: i.name, sex: i.sex, job: i.job, birthYear: i.birthYear, deathYear: y, age: y - i.birthYear, cause: m.cause }); } // [Suche]
      world.killPerson(m.id, m.cause);
      S.agents.delete(m.id);
      if (S.selected === m.id) select(null);
      break;
    }
    case "chronicle": addChronicle(m.entry); break;
    case "zeitung": addZeitung(m.issue); break; // [Wissen & Chronik]
    case "bericht": onBericht(m.id); break; // [Monatsbericht]
    case "houseLook": { // [Häuser] renovation / decoration / decay of one house
      const b = S.buildingById.get(m.id);
      if (b) { b.look = m.look; world.rebuildBuilding(b); updateBuildingPanel(true); }
      break;
    }
    case "cart": transportFx.addCart(m.cart); break; // [Transport]
    case "heart": transportFx.addHeart(S.buildingById.get(m.building), !!m.secret); break; // [Transport] [Romance]
    case "building": { // [Wohnen] stufe / capacity / construction progress of one building changed: rebuild only it
      const old = S.buildingById.get(m.building.id);
      if (old) {
        const i = S.buildings.indexOf(old);
        if (i >= 0) S.buildings[i] = m.building;
        S.buildingById.set(m.building.id, m.building);
        const vis = old.kind !== m.building.kind || old.construction !== m.building.construction || old.stufe !== m.building.stufe || old.look?.tier !== m.building.look?.tier || old.look?.floors !== m.building.look?.floors
          || old.altar?.stufe !== m.building.altar?.stufe || old.altar?.ruine !== m.building.altar?.ruine; // [Wesen]
        if (vis) world.rebuildBuilding(m.building);
        updateBuildingPanel(true);
      }
      break;
    }
    case "fog": if (S.map) { S.map.known = m.known; world.setKnown(m.known); } break; // [Land] exploration
    case "godAuth": onGodAuth(m.ok, m.ctx); break; // [Gottpasswort]
    case "agentDetail": if (m.detail.id === S.selected) { S.detail = m.detail; updateDetail(); updatePanel(); } break;
  }
}

// ---------------------------------------------------------------- input
const canvas = world.renderer.domElement;
let drag: { x: number; y: number; moved: boolean; btn: number } | null = null;
// [Touch] all active pointers; two fingers = pinch zoom + twist rotate + parallel drag tilts
const pts = new Map<number, { x: number; y: number; type: string }>();
let pinch: { d: number; a: number; my: number } | null = null;
let multiTouched = false; // a gesture with 2+ fingers happened → no tap selection at its end
canvas.style.touchAction = "none";
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
const pinchState = () => {
  const [p, q] = [...pts.values()];
  return { d: Math.hypot(q!.x - p!.x, q!.y - p!.y), a: Math.atan2(q!.y - p!.y, q!.x - p!.x), my: (p!.y + q!.y) / 2 };
};
canvas.addEventListener("pointerdown", (e) => {
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic or already released pointer */ }
  if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, moved: false, btn: e.button }; multiTouched = false; }
  else { drag = null; multiTouched = true; if (pts.size === 2) pinch = pinchState(); }
});
canvas.addEventListener("pointermove", (e) => {
  const pt = pts.get(e.pointerId);
  if (pt) { pt.x = e.clientX; pt.y = e.clientY; }
  if (pts.size === 2 && pinch && pt) {
    const now = pinchState();
    if (now.d > 1 && pinch.d > 1) cc.zoom(pinch.d / now.d);
    let da = now.a - pinch.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    cc.rotate(da);
    cc.tilt((now.my - pinch.my) * 0.006);
    pinch = now;
    if (S.follow) { S.follow = false; document.getElementById("followBtn")!.classList.remove("on"); }
  } else if (drag && pts.size <= 1) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const slop = e.pointerType === "touch" ? 10 : 4;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > slop) drag.moved = true;
    if (drag.moved) {
      if (drag.btn === 2 || drag.btn === 1 || e.shiftKey) { cc.rotate(-dx * 0.006); cc.tilt(dy * 0.005); } // [Kamera] right/middle drag: turn + tilt
      else {
        cc.pan(dx, dy, canvas.clientHeight);
        if (S.follow) { S.follow = false; document.getElementById("followBtn")!.classList.remove("on"); }
      }
      drag.x = e.clientX; drag.y = e.clientY;
    }
  }
  if (e.pointerType === "mouse") hoverAt = [e.clientX, e.clientY];
});
const pointerEnd = (e: PointerEvent) => {
  const had = pts.has(e.pointerId);
  pts.delete(e.pointerId);
  if (!had) return;
  if (e.type === "pointerup" && drag && !drag.moved && drag.btn === 0 && !multiTouched) {
    const a = world.pick(e.clientX, e.clientY, S.agents);
    if (a) select(a);
    else {
      const b = world.pickBuilding(e.clientX, e.clientY);
      if (b) selectBuilding(b); else { select(null); closeBuilding(); }
    }
  }
  if (pts.size === 2) pinch = pinchState();
  else pinch = null;
  if (pts.size === 1) { const [p] = [...pts.values()]; drag = { x: p!.x, y: p!.y, moved: true, btn: 0 }; } // keep panning with the remaining finger
  else drag = null;
  canvas.style.cursor = "";
};
canvas.addEventListener("pointerup", pointerEnd);
canvas.addEventListener("pointercancel", pointerEnd);
canvas.addEventListener("pointerleave", () => { hoverAt = null; S.hover = null; hoverBuilding = null; });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  cc.zoom(Math.pow(1.0018, e.deltaY));
}, { passive: false });
let hoverAt: [number, number] | null = null;

const keys = new Set<string>();
window.addEventListener("keydown", (e: KeyboardEvent) => {
  if ((e.target as HTMLElement).tagName === "INPUT") return;
  keys.add(e.key.toLowerCase());
  if (e.key === "+" || e.key === "=") cc.zoom(0.8);
  if (e.key === "-") cc.zoom(1.25);
  if (e.key === "Escape") { select(null); closeBuilding(); }
  if (e.key === "Home") cc.resetView(); // [Kamera]
  if (e.key === " ") { sendSpeed(S.time?.speed ? 0 : 1); e.preventDefault(); } // [Tempopasswort]
});
window.addEventListener("keyup", (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------------------- loop
let lastFrame = performance.now();
let lastUi = 0, lastHover = 0;
// [Sparen] frame-rate limit; after 20 s without input at most 30 frames/s
let lastInput = performance.now();
for (const ev of ["pointerdown", "pointermove", "wheel", "keydown"]) window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true });
function frame(now: number) {
  {
    let lim = fpsLimit;
    if (now - lastInput > 20000 && keys.size === 0) lim = lim ? Math.min(lim, 30) : 30;
    if (lim && now - lastFrame < 1000 / lim - 1.5) { requestAnimationFrame(frame); return; }
  }
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;

  // keyboard pan / rotate
  let kx = 0, ky = 0;
  if (keys.has("arrowleft") || keys.has("a")) kx -= 1;
  if (keys.has("arrowright") || keys.has("d")) kx += 1;
  if (keys.has("arrowup") || keys.has("w")) ky -= 1;
  if (keys.has("arrowdown") || keys.has("s")) ky += 1;
  if (kx || ky) { cc.pan(-kx * 900 * dt, -ky * 900 * dt, canvas.clientHeight); S.follow = false; }
  if (keys.has("q")) cc.rotate(dt * 1.6);
  if (keys.has("e")) cc.rotate(-dt * 1.6);
  if (keys.has("r")) cc.tilt(dt * 0.9); // [Kamera] steeper
  if (keys.has("f")) cc.tilt(-dt * 0.9); // [Kamera] flatter

  // interpolate agents
  for (const v of S.agents.values()) {
    if (!v.seen) continue;
    const k = clamp((now - v.t0) / S.tickInterval, 0, 1);
    v.x = v.fx + (v.tx - v.fx) * k; v.y = v.fy + (v.ty - v.fy) * k;
  }

  if (hoverAt && now - lastHover > 60) {
    lastHover = now;
    S.hover = world.pick(hoverAt[0], hoverAt[1], S.agents);
    hoverBuilding = S.hover || drag?.moved ? null : world.pickBuilding(hoverAt[0], hoverAt[1]);
    canvas.style.cursor = S.hover || hoverBuilding ? "pointer" : drag?.moved ? "grabbing" : "grab";
  }

  // smooth clock between ticks (sim minutes advance with speed)
  const t = S.time;
  let minute = ov.minute ?? (t ? clockBase.minute + ((now - clockBase.at) / 1000) * clockBase.speed / REAL_SECONDS_PER_VILLAGE_MINUTE : 600);
  if (t && ov.minute === null) minute = Math.min(minute, clockBase.minute + 30);
  minute = ((minute % 1440) + 1440) % 1440;
  dramaFx.update(S.stats?.village, now / 1000); // [Drama]
  if (world.terrain) smithyFx.update(S.stats?.smithy, S.buildings, now / 1000, dt); // [Schmiede]
  if (world.terrain && S.map) world.setFields(S.stats?.economy?.fields, S.map); // [Wirtschaft] crops per field tile
  if (world.terrain) freizeitFx.update(S.stats?.freizeit, now / 1000); // [Freizeit]
  if (world.terrain) wesenFx.update(S.stats?.wesen, S.buildings, now / 1000, dt, world.sky?.state.night ?? 0); // [Wesen]
  if (world.terrain) gildenFx.update(S.agents, S.buildings, S.stats?.gilden, world.sky?.state.night ?? 0, now / 1000); // [Gilden]
  if (world.terrain) entwFx.update(S.map ?? undefined, world.terrain.bridges, S.buildings, S.stats?.entw, world.sky?.state.night ?? 0, now / 1000); // [Entwicklung]
  if (world.terrain) { einweihungFx.update(S.buildings, S.stats?.entw, now / 1000); wissenFx.update(S.map ?? undefined, S.buildings, S.stats?.entw, now / 1000, S.stats?.economy?.fields); } // [Optik2]
  if (world.terrain) geldFx.update(S.map ?? undefined, S.buildings, S.stats?.entw, S.stats?.geld, world.sky?.state.night ?? 0, now / 1000); // [Geld]
  if (world.terrain) transportFx.update(dt, now, { agents: S.agents, buildings: S.buildings, smithy: S.stats?.smithy, time: S.time, camDist: cc.cdist, camTarget: cc.target, cam: cc.cam, w: canvas.clientWidth, h: canvas.clientHeight, night: world.sky?.state.night ?? 0 }); // [Transport]
  if (world.terrain) animals.update(dt, { agents: S.agents, buildings: S.buildings, minute, season: ov.season ?? t?.season ?? "spring", night: world.sky?.state.night ?? 0, camTarget: cc.target }); // [Bewohner]
  world.frame(dt, now, {
    agents: S.agents,
    minute,
    day: ov.day ?? t?.day ?? 1,
    season: ov.season ?? t?.season ?? "spring",
    storm: ov.storm || S.rainUntil > now,
    selected: S.selected, hover: S.hover, follow: S.follow,
    selectedBuilding: selectedBuilding(), hoverBuilding,
  });
  if (now - lastUi > 250) { lastUi = now; drawMinimap(); drawDashboard(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug hook for automated tests
(window as unknown as { __city: unknown }).__city = {
  S, world, cc, select, selectBuilding, ov,
  transportFx, // [Transport] for screenshot scripts
  wissenFx, einweihungFx, // [Optik2] for screenshot scripts
  frames: () => world.renderer.info.render.frame,
};
