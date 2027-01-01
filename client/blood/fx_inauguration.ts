// [Blood] Inauguration of council projects → fx section k = 6 for render/fx_inauguration.blood (posts, garlands,
// pennant strings, petals as world-space records; same layout rules as client/three/einweihung3d.ts), plus the
// camera flight to projects from the dashboard's Entwicklung tab (data-entwgo), as in client/main3d.ts.
import type { Building, EntwView, WorldMap } from "../../shared/protocol.ts";
import { entwTarget } from "../three/einweihung3d.ts";
import { FXK, writeSection } from "./fxbuf.ts";
import { CAM, CAMI, type CityWasm } from "./wasm.ts";

const BLD: Record<string, string> = { schulhaus: "schulhaus", kornhaus: "kornhaus", gerberei: "gerberei", wassermuehle: "wassermuehle", badehaus: "badehaus", buecherei: "buecherei", spital: "spital", rathaus: "rathaus" };
const REC = 10;
let petals = 0;

type V = [number, number, number];
export function packInauguration(fx: Float32Array, at: number, v: EntwView | undefined, buildings: Building[], dt: number, height: (x: number, z: number) => number): number {
  const out: number[] = [];
  const rec = (...a: number[]) => { if (out.length + REC > 360) return; for (let i = 0; i < REC; i++) out.push(a[i] ?? 0); };
  const post = (x: number, z: number, h: number, days: number): V => { const y = height(x, z); rec(1, x, y, z, h, days); return [x, y + h - 0.05, z]; };
  const f = v?.fx;
  let plaza = Infinity;
  for (const e of f?.einweihung ?? []) {
    if (e.id === "felder") continue;
    if (!BLD[e.id]) { plaza = Math.min(plaza, e.days); continue; }
    const b = buildings.find((x) => x.kind === BLD[e.id] && x.construction === undefined);
    if (!b) continue;
    const days = Math.min(7, e.days);
    const bx = b.x + b.w / 2, bz = b.y + b.h / 2;
    const fx0 = b.door.x + 0.5 - bx, fz0 = b.door.y + 0.5 - bz;
    const fwd: [number, number] = Math.abs(fx0) > Math.abs(fz0) ? [Math.sign(fx0), 0] : [0, Math.sign(fz0)];
    const right: [number, number] = [-fwd[1], fwd[0]];
    const W = Math.abs(right[0]) > 0.5 ? b.w : b.h, D = Math.abs(fwd[0]) > 0.5 ? b.w : b.h;
    const front: [number, number] = [bx + fwd[0] * (D / 2 + 0.35), bz + fwd[1] * (D / 2 + 0.35)];
    const a = post(front[0] - right[0] * 0.55, front[1] - right[1] * 0.55, 1.25, days);
    const c = post(front[0] + right[0] * 0.55, front[1] + right[1] * 0.55, 1.25, days);
    rec(2, ...a, ...c, days);
    const gy = height(bx, bz);
    const eave = gy + (b.kind === "gerberei" ? 0.9 : b.kind === "badehaus" || b.kind === "buecherei" ? 1.3 : b.kind === "kornhaus" ? 1.7 : 1.6);
    const corner = (s: number): V => [bx + fwd[0] * (D / 2 - 0.2) + right[0] * s * (W / 2 - 0.2), eave, bz + fwd[1] * (D / 2 - 0.2) + right[1] * s * (W / 2 - 0.2)];
    rec(3, ...a, ...corner(-1), days, 3);
    rec(3, ...c, ...corner(1), days, 11);
    rec(3, ...corner(-1), ...corner(1), days, 7);
  }
  if (plaza < Infinity && f) {
    const r = 2.6, tops: V[] = [];
    for (let k = 0; k < 4; k++) { const ang = (k / 4) * Math.PI * 2 + 0.4; tops.push(post(f.cx + Math.cos(ang) * r, f.cy + Math.sin(ang) * r, 1.6, plaza)); }
    for (let k = 0; k < 4; k++) rec(3, ...tops[k]!, ...tops[(k + 1) % 4]!, plaza, k * 5 + 2);
    rec(3, ...tops[0]!, ...tops[2]!, plaza, 17);
  }
  const fest = f?.fest;
  petals += ((fest?.on ? 1 : 0) - petals) * Math.min(1, dt * 1.8);
  if (fest && petals > 0.02) rec(4, fest.x + 0.5, height(fest.x + 0.5, fest.y + 0.5), fest.y + 0.5, petals);
  return writeSection(fx, FXK.inauguration, at, out);
}

/** Dashboard "Entwicklung" tab: a click on a project flies the camera there (smoothly: goal moves, camera glides). */
export function initEntwFlight(W: CityWasm, state: () => { buildings: Building[]; map: WorldMap | null; entw: EntwView | undefined },
  onBuilding: (id: string) => void, stopFollow: () => void) {
  document.getElementById("dashboard")?.addEventListener("pointerdown", (e) => {
    const el = (e.target as HTMLElement).closest("[data-entwgo]") as HTMLElement | null;
    if (!el) return;
    const s = state();
    const t = entwTarget(el.dataset.entwgo!, s.buildings, s.map, s.entw);
    if (!t) return;
    e.preventDefault();
    stopFollow();
    W.camInput(CAM.DIST, t.dist);
    W.camInput(CAM.JUMP, t.x, t.z, 0);
    if (t.yaw !== undefined) { const cur = W.cam.f32()[CAMI.YAW]!; W.camInput(CAM.YAW, t.yaw + Math.PI * 2 * Math.round((cur - t.yaw) / (Math.PI * 2))); } // turn the short way
    document.getElementById("dashboard")?.classList.remove("open"); document.getElementById("dashBtn")?.classList.remove("on");
    if (t.b) onBuilding(t.b.id);
  });
}
