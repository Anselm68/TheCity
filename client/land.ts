// [Land] client side of server/land.ts: the "Land & Nahrung" box in the Übersicht and place marks on the minimap.
import type { LandView, PlaceKind } from "../shared/protocol.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const KIND: Record<PlaceKind, [string, string]> = {
  fertile: ["fruchtbares Land", "#e8c860"], berries: ["Beeren", "#d0506a"], mushrooms: ["Pilze", "#c89a6a"], hunting: ["Jagdgrund", "#8a6a3a"],
  fishing: ["Fischgrund", "#6ac0e8"], clay: ["Lehm", "#c07a50"], stone: ["Steinbruch", "#b8b8b0"], ruins: ["Ruine", "#e0d8c8"],
};

export function drawLand(dash: HTMLElement, v: LandView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashLand");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashLand";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const rows: [string, string][] = [
    ["Erkundet", `${Math.round(v.known * 100)} % des Umlands`],
    ["Felder", `${v.fields}${v.newFields ? ` (davon ${v.newFields} neu gerodet)` : ""} · ${v.farmers} Bauern`],
    ["Ertrag je Bauer", `${Math.round(v.fieldFactor * 100)} %${v.fieldFactor < 0.92 ? " – zu wenig Land für so viele Hände" : v.fieldFactor > 1.08 ? " – viel Land je Hand" : ""}`],
    ["Vorräte", `reichen für etwa ${v.reserveDays} Tage`],
    ["Rationen", v.ration === 2 ? "Notrationen" : v.ration === 1 ? "knappe Portionen" : "normal"],
  ];
  if (v.clearing) rows.push(["Rodung", `${v.clearing.name}: ${v.clearing.done} von ${v.clearing.total} Feldern`]);
  if (v.grain) rows.push(["Kornkauf", v.grain]);
  const places = v.places.map((p) => `<span class="tag" style="border-left:3px solid ${KIND[p.kind][1]}">${esc(p.name)}</span>`).join("");
  box.innerHTML = `<div class="dd">Land &amp; Nahrung <span class="dim">(Erkundung, Felder, Vorräte)</span></div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (places ? `<div class="dproj"><span class="k">Entdeckte Orte</span> ${places}</div>` : "");
}

/** small coloured diamonds for discovered places on the minimap */
export function drawPlaceMarks(x: CanvasRenderingContext2D, sx: number, sy: number, v: LandView | undefined) {
  if (!v) return;
  for (const p of v.places) {
    const cx = (p.x + 0.5) * sx, cy = (p.y + 0.5) * sy, r = 3.2;
    x.fillStyle = KIND[p.kind][1];
    x.strokeStyle = "rgba(20,20,20,.8)"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); x.closePath();
    x.fill(); x.stroke();
  }
}
