// [Schmiede] client side of server/smithy.ts: "Schmiede & Waren" box in the Übersicht, tool quality in the agent panel.
import type { AgentDetail, SmithyView } from "../shared/protocol.ts";
import { siteButtons } from "./sites.ts"; // [Transport] camera jumps to Grube / Meiler / Schmelzofen

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const PHASE: Record<string, string> = { schichten: "Holz wird aufgeschichtet", brennt: "schwelt", kuehlt: "kühlt aus" };

export function drawGoods(dash: HTMLElement, v: SmithyView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashSmithy");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashSmithy";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const g = v.goods;
  const goods: [string, number][] = [["Holzkohle", g.holzkohle], ["Erz", g.erz], ["Eisen", g.eisen], ["Werkzeug", g.werkzeug], ["Nägel", g.naegel], ["Spieße", g.spiesse]];
  const m = v.meiler;
  const rows: [string, string][] = [
    ["Kohlenmeiler", m ? `${PHASE[m.phase] ?? m.phase}${m.phase === "brennt" && m.days !== undefined ? ` (noch ${m.days} T.)` : ""}${m.phase === "schichten" ? ` · ${m.wood} Holz` : ""}${m.fire ? " · durchgebrannt!" : ""}` : "keiner"],
    ["Erzgrube", v.pit ? v.pit.name : "geschlossen"],
    ["Arbeiter", `${v.charcoalers} Köhler · ${v.miners} Bergleute · ${v.smiths} Schmiede`],
    ["Werkzeug", `${Math.round(v.avgTool * 100)} % im Schnitt${v.worn ? ` · ${v.worn} verschlissen` : ""}${v.orders ? ` · ${v.orders} bestellt` : ""}${v.hardened ? " · gehärtet (Eichenrinde)" : ""}`],
  ];
  box.innerHTML = `<div class="dd">Schmiede &amp; Waren <span class="dim">(Köhler, Erzgrube, Esse)</span></div>` +
    `<div class="dproj">${goods.map(([k, n]) => `<span class="tag"><b>${n}</b> ${k}</span>`).join(" ")}</div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    siteButtons(); // [Transport]
}

/** one line with the tool quality bar (agent panel, above the life goals) */
export function toolHtml(d: AgentDetail): string {
  const w = d.werkzeug;
  if (!w) return "";
  const pct = Math.round(Math.min(1, w.q) * 100);
  const col = w.q >= 0.6 ? "#a8e08a" : w.q >= 0.3 ? "#f0d890" : "#e08a7a";
  return `<li class="lnote" title="Werkzeugzustand: beeinflusst die Arbeitsleistung">⚒ ${esc(w.text)} <span class="gb" style="display:inline-block;width:60px;vertical-align:middle"><span style="width:${pct}%;background:${col}"></span></span></li>`;
}
