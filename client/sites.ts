// [Transport] client UI for the work sites (server/transport.ts): building panel section, minimap marks + carts,
// "Zur Grube / Zum Meiler / Zum Schmelzofen" camera jumps from the "Schmiede & Waren" box.
import type { Building, SmithyView } from "../shared/protocol.ts";
import { S } from "./state.ts";
import { ico } from "./icons.ts"; // [Oberfläche]
import { CART_POS } from "./three/transport3d.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const SITE = new Set(["mine", "kiln", "smelter"]);
const JOB_DE: Record<string, [string, string]> = { miner: ["Bergmann", "Bergfrau"], charcoaler: ["Köhler", "Köhlerin"], smith: ["Schmied", "Schmiedin"], woodcutter: ["Holzfäller", "Holzfällerin"] };

/** which site kind the goto buttons mean */
export type SiteKey = "mine" | "kiln" | "smelter";
export const SITE_BTN: [SiteKey, string][] = [["mine", "Zur Grube"], ["kiln", "Zum Meiler"], ["smelter", "Zum Schmelzofen"]];

/** html of the goto buttons (client/smithy.ts puts them into the "Schmiede & Waren" box) */
export function siteButtons(): string {
  const have = (k: string) => S.buildings.some((b) => b.kind === k);
  return `<div class="trgo">${SITE_BTN.filter(([k]) => have(k)).map(([k, t]) => `<button class="trbtn" data-goto="${k}">${ico(k, "", 16)}${t}</button>`).join("")}</div>`;
}

/** delegated click handling for [data-goto] buttons anywhere in `root` */
export function initSiteNav(root: HTMLElement, go: (b: Building) => void) {
  root.addEventListener("pointerdown", (e) => {
    const el = (e.target as HTMLElement).closest("[data-goto]") as HTMLElement | null;
    if (!el) return;
    const b = S.buildings.find((x) => x.kind === el.dataset.goto);
    if (b) { e.preventDefault(); go(b); }
  });
}

function workers(jobs: string[], near?: Building, rad = 8) {
  const out: string[] = [];
  for (const [id, a] of S.agents) {
    if (!a.st || !jobs.includes(a.info.job)) continue;
    const at = near && !a.st.inside && Math.abs(a.x - near.x - near.w / 2) < rad && Math.abs(a.y - near.y - near.h / 2) < rad;
    const jd = JOB_DE[a.info.job]?.[a.info.sex === "f" ? 1 : 0] ?? a.info.job;
    const where = a.st.inside ? (S.buildingById.get(a.st.inside)?.name ?? "drinnen") : at ? "hier" : "unterwegs";
    out.push(`<div class="prow trw${at ? " here" : ""}" data-agent="${id}"><span class="pmain"><span class="pl1"><b>${esc(a.info.name)}</b> <span class="dim">${jd} · ${esc(where)}</span></span><span class="pl2"><i>${esc(a.st.intent || "—")}</i></span></span></div>`);
  }
  return out;
}

const PHASE: Record<string, string> = { schichten: "Holz wird zum Meiler aufgeschichtet", brennt: "Der Meiler schwelt unter der Erddecke", kuehlt: "Der Meiler kühlt aus" };

/** panel section for a site building ("" for every other building) */
export function siteHtml(b: Building): string {
  if (!SITE.has(b.kind)) return "";
  const v: SmithyView | undefined = S.stats?.smithy;
  const g = v?.goods;
  const rows: [string, string][] = [];
  let list: string[] = [];
  if (b.kind === "mine") {
    const here = workers(["miner"], b);
    const at = here.filter((x) => x.includes(" here")).length;
    const full = (g?.erz ?? 0) >= 30;
    rows.push(["Gerade", at ? (full ? `${at === 1 ? "Eine Person sichert" : `${at} Leute sichern`} den Stollen – das Erzlager ist voll` : `${at === 1 ? "Eine Person hackt" : `${at} Leute hacken`} im Stollen, die Haspel fördert Erz`) : "Die Grube ruht"]);
    rows.push(["Erz auf Lager", g ? `${g.erz}${g.erz >= 30 ? " – Lager voll, es wird nur gesichert" : ""}` : "–"]);
    rows.push(["Bergleute", String(v?.miners ?? 0)]);
    rows.push(["Weg", "Ochsenkarren bringen das Erz zum Schmelzofen an der Schmiede"]);
    list = here;
  } else if (b.kind === "kiln") {
    const m = v?.meiler;
    rows.push(["Gerade", m ? `${PHASE[m.phase] ?? m.phase}${m.phase === "brennt" && m.days !== undefined ? ` (noch etwa ${m.days} Tage)` : ""}${m.fire ? " – er ist durchgebrannt!" : ""}` : "Kein Meiler"]);
    if (m) rows.push(["Holz am Platz", `${m.wood}${m.phase === "schichten" ? " (ab 60 wird der Meiler entzündet)" : ""}`]);
    rows.push(["Holzkohle", g ? `${g.holzkohle} Körbe im Lager` : "–"]);
    rows.push(["Köhler", String(v?.charcoalers ?? 0)]);
    list = workers(["charcoaler"], b);
  } else {
    rows.push(["Gerade", v?.smelting ? "Der Schmelzofen glüht: Erz und Holzkohle werden zu einer Eisenluppe geschmolzen" : "Der Ofen ist kalt"]);
    rows.push(["Vorrat", g ? `${g.erz} Erz · ${g.holzkohle} Holzkohle · ${g.eisen} Eisen` : "–"]);
    rows.push(["Rezept", "2 Erz + 2 Holzkohle ergeben 1 Eisen"]);
    list = workers(["smith"], b, 3);
  }
  return `<div class="trsite"><div class="trgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (list.length ? `<h4>Arbeiter</h4>${list.join("")}` : `<div class="dim trnone">Niemand arbeitet hier.</div>`) + `</div>`;
}

/** one-line hook for ui3d.updateBuildingPanel */
export function updateSitePanel(b: Building) {
  let el = document.getElementById("bSite");
  if (!el) {
    const house = document.getElementById("bHouse");
    if (!house) return;
    el = document.createElement("div");
    el.id = "bSite";
    house.after(el);
  }
  el.innerHTML = siteHtml(b);
  // the generic header lines ("0 Bewohner · 0 drinnen") make no sense for a work site: adjust them after ui3d wrote them
  const site = SITE.has(b.kind);
  queueMicrotask(() => {
    const sum = document.getElementById("bSum"), sub = document.getElementById("bSub");
    if (sum) sum.style.display = site ? "none" : "";
    if (site && sub) {
      const n = el!.querySelectorAll(".trw.here").length;
      sub.textContent = `${b.kind === "mine" ? "Erzgrube mit Haspel" : b.kind === "kiln" ? "Köhlerei mit Kohlenmeiler" : "Schmelzofen der Schmiede"} · ${n} bei der Arbeit`;
    }
  });
}

/** minimap: icons for the sites and dots for carts on the way */
export function drawSiteMarks(x: CanvasRenderingContext2D, sx: number, sy: number) {
  for (const c of CART_POS) {
    x.fillStyle = c.ox ? "#ffd27a" : "#f0e6c8";
    x.strokeStyle = "rgba(30,20,10,.85)"; x.lineWidth = 1;
    const r = c.ox ? 2.2 : 1.6;
    x.fillRect(c.x * sx - r, c.y * sy - r, r * 2, r * 2); x.strokeRect(c.x * sx - r, c.y * sy - r, r * 2, r * 2);
  }
  const sm = S.stats?.smithy;
  for (const b of S.buildings) {
    if (!SITE.has(b.kind)) continue;
    const cx = (b.x + b.w / 2) * sx, cy = (b.y + b.h / 2) * sy, r = 5.5;
    const hot = (b.kind === "kiln" && sm?.meiler?.phase === "brennt") || (b.kind === "smelter" && sm?.smelting);
    x.fillStyle = b.kind === "mine" ? "#7a4a30" : b.kind === "kiln" ? "#2e2a26" : "#b0502a";
    x.strokeStyle = hot ? "#ffb040" : "rgba(255,244,220,.95)"; x.lineWidth = 1.5;
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.stroke();
    x.strokeStyle = "#fff4dc"; x.fillStyle = "#fff4dc"; x.lineWidth = 1.3; x.lineCap = "round";
    x.beginPath();
    if (b.kind === "mine") { // pick (Schlägel und Eisen)
      x.moveTo(cx - 3, cy + 3); x.lineTo(cx + 3, cy - 3); x.moveTo(cx - 3, cy - 3); x.lineTo(cx + 3, cy + 3); x.stroke();
    } else if (b.kind === "kiln") { // dome + smoke
      x.arc(cx, cy + 2, 3, Math.PI, 0); x.fill();
      if (hot) { x.beginPath(); x.moveTo(cx, cy - 1); x.quadraticCurveTo(cx + 2, cy - 3, cx, cy - 4.5); x.stroke(); }
    } else { // furnace with flame
      x.fillStyle = hot ? "#ffd060" : "#fff4dc";
      x.moveTo(cx, cy - 3.5); x.quadraticCurveTo(cx + 3, cy, cx, cy + 3); x.quadraticCurveTo(cx - 3, cy, cx, cy - 3.5); x.fill();
    }
  }
}
