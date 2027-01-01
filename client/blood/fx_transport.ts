// [Blood] [Transport] data packing for render/fx_transport.blood (fx section k = 2) plus the HTML site
// labels (Erzgrube / Kohlenmeiler / Schmelzofen) of the old client. Blood does all geometry: this file
// only keeps the cart trips and hearts that arrived as messages, a continuous village clock for the
// trip progress, and copies agent hand carts / flags into the fx buffer.
import { REAL_SECONDS_PER_VILLAGE_MINUTE, type AgentState, type CartTrip } from "../../shared/protocol.ts";
import { S } from "../state.ts";
import { selectBuilding } from "../ui3d.ts";
import { initSiteNav } from "../sites.ts";
import { CART_POS } from "../three/transport3d.ts"; // minimap cart marks (client/sites.ts draws them)
import { CAM, CAMI, AS, type CityWasm } from "./wasm.ts";

const K = 2, HEADER = 16, MAX_TRIPS = 10, MAX_HAND = 14, MAX_HEARTS = 12, HEART_LIFE = 6.6;
const LOADS: CartTrip["load"][] = ["ore", "charcoal", "logs", "grain", "flour", "iron", "tools", "nails"];
const CARRY_LOAD: Partial<Record<NonNullable<AgentState["carrying"]>, number>> = { ore: 0, charcoal: 1, wood: 2, wheat: 3, flour: 4 };
const LIGHT = new Set<CartTrip["load"]>(["tools", "nails", "flour"]);

interface Trip { trip: CartTrip; start: number }
interface Heart { bi: number; t0: number; secret: boolean }

const trips: Trip[] = [];
const hearts: Heart[] = [];
let clock = -1;
// screenshot / debug overrides: ?fxdemo=smelting,hearts
const DEMO = new Set((new URLSearchParams(location.search).get("fxdemo") ?? "").split(","));
let smeltK = 0;

/** village clock in minutes since year 0, continuous between ticks */
function tickClock(dt: number) {
  const t = S.time;
  if (!t) return;
  const target = (t.year * 360 + (t.day - 1)) * 1440 + t.minute + 0.5;
  if (clock < 0 || Math.abs(clock - target) > 4) clock = target;
  else { clock += (dt * (t.fast ?? t.speed)) / REAL_SECONDS_PER_VILLAGE_MINUTE; clock += (target - clock) * Math.min(1, dt * 0.5); }
}

export function addCart(trip: CartTrip) {
  if (clock < 0 || trip.path.length < 4) return;
  if (trips.length >= MAX_TRIPS) trips.shift();
  trips.push({ trip, start: clock });
}

export function addHeart(buildingId: string, secret = false) {
  const bi = S.buildings.findIndex((b) => b.id === buildingId);
  if (bi < 0) return;
  hearts.push({ bi, t0: performance.now(), secret });
  if (hearts.length > MAX_HEARTS) hearts.shift();
}

function pathPoint(p: number[], u: number): [number, number] {
  let total = 0;
  for (let k = 2; k < p.length; k += 2) total += Math.hypot(p[k]! - p[k - 2]!, p[k + 1]! - p[k - 1]!);
  let s = u * total;
  for (let k = 2; k < p.length; k += 2) {
    const l = Math.hypot(p[k]! - p[k - 2]!, p[k + 1]! - p[k - 1]!);
    if (s <= l && l > 0) return [p[k - 2]! + (p[k]! - p[k - 2]!) * (s / l), p[k - 1]! + (p[k + 1]! - p[k - 1]!) * (s / l)];
    s -= l;
  }
  return [p[p.length - 2]!, p[p.length - 1]!];
}

/** Pack the section at fx[at..]; writes fx[2k], fx[2k+1]; returns floats used. */
export function packTransport(W: CityWasm, fx: Float32Array, at: number, now: number, dt: number, slotOf: Map<string, number>): number {
  tickClock(dt);
  const cap = fx.length;
  let o = at + HEADER;
  if (o > cap) { fx[2 * K] = 0; fx[2 * K + 1] = 0; return 0; }
  CART_POS.length = 0;
  // ---- cart trips
  for (let i = trips.length - 1; i >= 0; i--) if ((clock - trips[i]!.start) / Math.max(1, trips[i]!.trip.dur) >= 1) trips.splice(i, 1);
  let nTrips = 0;
  for (const t of trips) {
    const p = t.trip.path, n = p.length >> 1;
    if (o + 5 + n * 2 > cap) break;
    const prog = Math.max(0, (clock - t.start) / Math.max(1, t.trip.dur));
    fx[o] = t.trip.kind === "hand" ? 0 : LIGHT.has(t.trip.load) ? 2 : 1;
    fx[o + 1] = Math.max(0, LOADS.indexOf(t.trip.load));
    fx[o + 2] = prog; fx[o + 3] = t.trip.id; fx[o + 4] = n;
    fx.set(p.slice(0, n * 2), o + 5);
    o += 5 + n * 2; nTrips++;
    const [x, y] = pathPoint(p, prog);
    CART_POS.push({ x, y, ox: t.trip.kind === "ox" });
  }
  // ---- wheelbarrows in front of villagers carrying goods (nearest to the camera first)
  const cam = W.cam.f32(), ast = W.ast.f32();
  const tx = cam[CAMI.TX]!, tz = cam[CAMI.TZ]!;
  const cand: { s: number; load: number; d: number }[] = [];
  for (const [id, v] of S.agents) {
    const st = v.st;
    if (!st || !v.seen || st.inside || !st.carrying || st.activity !== "walking" || !st.moving) continue;
    const load = CARRY_LOAD[st.carrying];
    const s = slotOf.get(id);
    if (load === undefined || s === undefined) continue;
    cand.push({ s, load, d: Math.hypot(ast[s * AS]! - tx, ast[s * AS + 1]! - tz) });
  }
  cand.sort((a, b) => a.d - b.d);
  let nHand = 0;
  for (const c of cand) {
    if (nHand >= MAX_HAND || o + 6 > cap) break;
    const b = c.s * AS;
    fx[o] = ast[b]!; fx[o + 1] = ast[b + 1]!; fx[o + 2] = ast[b + 2]!; fx[o + 3] = c.load; fx[o + 4] = ast[b + 3]!; fx[o + 5] = 1;
    CART_POS.push({ x: ast[b]! + Math.sin(ast[b + 2]!) * 0.36, y: ast[b + 1]! + Math.cos(ast[b + 2]!) * 0.36, ox: false });
    o += 6; nHand++;
  }
  // ---- hearts
  for (let i = hearts.length - 1; i >= 0; i--) if ((now - hearts[i]!.t0) / 1000 > HEART_LIFE) hearts.splice(i, 1);
  let nHearts = 0;
  for (const h of hearts) {
    if (o + 3 > cap) break;
    fx[o] = h.bi; fx[o + 1] = (now - h.t0) / 1000; fx[o + 2] = h.secret ? 1 : 0;
    o += 3; nHearts++;
  }
  // ---- header
  const on = !!S.stats?.smithy?.smelting || DEMO.has("smelting");
  smeltK += ((on ? 1 : 0) - smeltK) * Math.min(1, dt * 1.5);
  fx.fill(0, at, at + HEADER);
  fx[at] = nTrips; fx[at + 1] = nHand; fx[at + 2] = nHearts; fx[at + 3] = smeltK;
  fx[at + 4] = 0; // [merge] trader wagons are drawn by fx_development (WP2 Planwagen), not here
  fx[2 * K] = at; fx[2 * K + 1] = o - at;
  updateLabels(W);
  return o - at;
}

// ------------------------------------------------------------------ site labels (HTML overlay)
const labels = new Map<string, { el: HTMLDivElement; key: string; vis: boolean }>();
let labelW: CityWasm | null = null;

function goSite(id: string) {
  const W = labelW, b = S.buildingById.get(id);
  if (!W || !b) return;
  W.camInput(CAM.DIST, Math.min(W.cam.f32()[CAMI.DIST]!, 17));
  W.camInput(CAM.JUMP, b.x + b.w / 2, b.y + b.h / 2, 0);
  S.follow = false; W.camInput(CAM.FOLLOW, 0);
  document.getElementById("followBtn")?.classList.remove("on");
  document.getElementById("dashboard")?.classList.remove("open"); document.getElementById("dashBtn")?.classList.remove("on");
  selectBuilding(id);
}

let navInit = false;
function updateLabels(W: CityWasm) {
  labelW = W;
  const host = document.getElementById("overlay");
  if (!host) return;
  if (!navInit) { navInit = true; const d = document.getElementById("dashboard"); if (d) initSiteNav(d, (b) => goSite(b.id)); }
  const cam = W.cam.f32();
  const show = cam[CAMI.CDIST]! > 15;
  const cw = host.clientWidth || window.innerWidth, ch = host.clientHeight || window.innerHeight;
  const seen = new Set<string>();
  const sm = S.stats?.smithy;
  const mining = [...S.agents.values()].some((v) => v.info.job === "miner" && v.st && !v.st.inside && v.st.activity === "working");
  for (const b of S.buildings) {
    if (b.kind !== "mine" && b.kind !== "kiln" && b.kind !== "smelter") continue;
    seen.add(b.id);
    let L = labels.get(b.id);
    if (!L) {
      const el = document.createElement("div");
      el.className = "tr-site";
      el.title = "Anklicken: Arbeitsplatz ansehen";
      const id = b.id;
      el.addEventListener("pointerdown", (e) => { e.stopPropagation(); goSite(id); });
      host.appendChild(el);
      L = { el, key: "", vis: true };
      labels.set(b.id, L);
    }
    const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
    const lift = b.kind === "mine" ? 2.25 : b.kind === "kiln" ? 1.75 : 1.6;
    const p = W.project(cx, W.height(cx, cz) + lift, cz, cw, ch);
    const vis = show && p[3]! > 0.5 && p[0]! > -40 && p[0]! < cw + 40 && p[1]! > -40 && p[1]! < ch + 40;
    if (vis !== L.vis) { L.vis = vis; L.el.style.display = vis ? "" : "none"; }
    if (!vis) continue;
    const icon = b.kind === "mine" ? "⛏" : b.kind === "kiln" ? "♨" : "🔥";
    const name = b.kind === "mine" ? "Erzgrube" : b.kind === "kiln" ? "Kohlenmeiler" : "Schmelzofen";
    const st = b.kind === "kiln" ? (sm?.meiler?.phase === "brennt" ? "schwelt" : sm?.meiler?.phase === "kuehlt" ? "kühlt aus" : "wird geschichtet")
      : b.kind === "smelter" ? (sm?.smelting ? "glüht" : "") : (mining ? "in Betrieb" : "");
    const key = `${icon}|${name}|${st}`;
    if (key !== L.key) {
      L.key = key;
      L.el.innerHTML = `<span class="i">${icon}</span>${name}${st ? ` <span class="s">${st}</span>` : ""}`;
      L.el.classList.toggle("hot", st === "glüht" || st === "schwelt");
    }
    L.el.style.transform = `translate3d(${p[0]!.toFixed(1)}px,${p[1]!.toFixed(1)}px,0) scale(${cam[CAMI.CDIST]! > 45 ? 0.9 : 1})`;
  }
  for (const [id, L] of labels) if (!seen.has(id)) { L.el.remove(); labels.delete(id); }
}

/** for screenshot scripts: inject a trip without a server message */
export function debugCart(trip: CartTrip, progress: number) {
  if (clock < 0) return;
  trips.push({ trip, start: clock - progress * trip.dur });
}
(window as unknown as { __wp3?: Record<string, unknown> }).__wp3 = { ...((window as unknown as { __wp3?: Record<string, unknown> }).__wp3 ?? {}), debugCart, addHeart };
