// [Wirtschaft] client side of server/economy.ts: "Lager & Wirtschaft" box in the Übersicht
// (stock per good, production / consumption yesterday, shortages, fields, labour market).
import type { EconomyView } from "../shared/protocol.ts";
import { job as jobName } from "./labels.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const GROUPS: [string, [string, string][]][] = [
  ["Nahrung", [["korn", "Korn"], ["mehl", "Mehl"], ["brot", "Brot"], ["fleisch", "Fleisch"], ["fisch", "Fisch"], ["gemuese", "Gemüse"], ["kaese", "Käse"]]],
  ["Baustoffe", [["holz", "Holz"], ["bretter", "Bretter"], ["stein", "Stein"], ["lehm", "Lehm"], ["sand", "Sand"], ["ziegel", "Ziegel"], ["kalk", "Kalk"], ["glas", "Glas"]]],
  ["Tuch", [["wolle", "Wolle"], ["flachs", "Flachs"], ["tuch", "Tuch"]]],
  ["Schmiede", [["holzkohle", "Holzkohle"], ["erz", "Erz"], ["eisen", "Eisen"], ["werkzeug", "Werkzeug"], ["naegel", "Nägel"], ["spiesse", "Spieße"]]],
];
const FIELD: [string, string, string][] = [
  ["b", "brach", "#9a9468"], ["p", "gepflügt", "#6a4a2e"], ["s", "gesät", "#a6d870"], ["g", "grün", "#7cb848"], ["h", "hoch", "#b4c456"],
  ["r", "reif", "#f0cf6a"], ["v", "Gemüse reif", "#4f8a3a"], ["f", "fault", "#8a7448"], ["x", "Stoppeln", "#d8c890"], ["w", "Brache", "#8aaa5a"],
];

export function drawEconomy(dash: HTMLElement, v: EconomyView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashEcon");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashEcon";
    dash.insertBefore(box, dash.querySelector("#dashSmithy") ?? dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const delta = (k: string) => {
    const p = v.prod[k] ?? 0, c = v.cons[k] ?? 0;
    if (!p && !c) return "";
    const d = p - c;
    return ` <span class="${d >= 0 ? "ep" : "em"}" title="gestern: +${p} erzeugt, −${c} verbraucht">${d >= 0 ? "+" : "−"}${Math.abs(d)}</span>`;
  };
  const groups = GROUPS.map(([title, gs]) => {
    const items = gs.filter(([k]) => (v.stock[k] ?? 0) > 0 || v.prod[k] || v.cons[k]);
    if (!items.length) return "";
    return `<div class="erow"><span class="k">${title}</span><span class="dproj">${items.map(([k, n]) => `<span class="tag"><b>${v.stock[k] ?? 0}</b> ${n}${delta(k)}</span>`).join(" ")}</span></div>`;
  }).join("");
  const total = Object.values(v.fieldSum).reduce((a, b) => a + b, 0) || 1;
  const bar = FIELD.filter(([c]) => v.fieldSum[c]).map(([c, n, col]) => `<span style="width:${(v.fieldSum[c]! / total) * 100}%;background:${col}" title="${n}: ${v.fieldSum[c]} Felder"></span>`).join("");
  const legend = FIELD.filter(([c]) => v.fieldSum[c]).map(([c, n, col]) => `<span class="eleg"><i style="background:${col}"></i>${n} ${v.fieldSum[c]}</span>`).join(" ");
  const jobs = v.jobs.filter((j) => j.have || j.want).map((j) => {
    const cls = j.have < j.want ? "em" : j.have > j.want * 1.25 + 1 && j.job !== "farmer" ? "eo" : "";
    return `<span class="tag ${cls}" title="${j.have} arbeiten, gebraucht etwa ${j.want}">${esc(jobName(j.job, "m"))} <b>${j.have}</b>/${j.want}</span>`;
  }).join(" ");
  const h = v.harvest;
  box.innerHTML = `<div class="dd">Lager &amp; Wirtschaft <span class="dim">(Vorrat · gestern ± · Bedarf)</span></div>` +
    `<div class="dgrid"><span class="k">Nahrung</span><span>${v.foodPerHead} Rationen je Kopf · reicht ≈ ${v.reserveDays} Tage</span>` +
    (h ? `<span class="k">Ernte ${h.year}</span><span>${h.korn} Korn · ${h.gemuese} Gemüse${h.lost ? ` · ${h.lost} verdorben` : ""}${v.weather ? ` · Wetter ${Math.round(v.weather * 100)} %` : ""}</span>` : "") +
    `</div>` + groups +
    `<div class="erow"><span class="k">Äcker</span><span><span class="ebar">${bar}</span><span class="elegs">${legend}</span></span></div>` +
    `<div class="erow"><span class="k">Arbeit</span><span class="dproj">${jobs}</span></div>` +
    (v.workshops?.some((w) => w.state !== "–") ? `<div class="erow"><span class="k">Werkstätten</span><span>${v.workshops.filter((w) => w.state !== "–").map((w) => `${esc(w.name)}: ${esc(w.state)}`).join(" · ")}</span></div>` : "") +
    (v.short.length ? `<div class="erow"><span class="k">Mangel</span><span class="em">${v.short.map(esc).join(" · ")}</span></div>` : "");
}

/** minimap: round marks for the workshops (Ziegelei red with a brick, Kalkbrennerei white, Glashütte blue-green) */
export function drawWorkshopMarks(x: CanvasRenderingContext2D, sx: number, sy: number, buildings: { kind: string; x: number; y: number; w: number; h: number }[]) {
  for (const b of buildings) {
    const col = b.kind === "brickworks" ? "#a4553a" : b.kind === "limekiln" ? "#d8d4c8" : b.kind === "glassworks" ? "#3a7a8a" : "";
    if (!col) continue;
    const cx = (b.x + b.w / 2) * sx, cy = (b.y + b.h / 2) * sy;
    x.fillStyle = col; x.strokeStyle = "rgba(255,244,220,.95)"; x.lineWidth = 1.5;
    x.beginPath(); x.arc(cx, cy, 5.5, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = b.kind === "limekiln" ? "#5a5248" : "#fff4dc";
    if (b.kind === "brickworks") { x.fillRect(cx - 3, cy - 1, 2.6, 1.6); x.fillRect(cx + 0.4, cy - 1, 2.6, 1.6); x.fillRect(cx - 1.3, cy + 1, 2.6, 1.6); }
    else if (b.kind === "limekiln") { x.fillRect(cx - 2.5, cy - 2, 5, 4.5); }
    else { x.beginPath(); x.arc(cx, cy, 2.6, 0, Math.PI * 2); x.fill(); }
  }
}
