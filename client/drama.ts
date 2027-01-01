// [Drama] client side of server/drama.ts: god buttons for the new events, "Ruf & Fehden" in the agent panel,
// "Dorfordnung" (treasury, Abgabe, rules, projects) in the dashboard. Pure DOM helpers; ui3d.ts calls them.
import type { AgentDetail, GodEvent, VillageView } from "../shared/protocol.ts";

export const GOD_DRAMA: { ev: GodEvent; label: string; tip: string }[] = [
  { ev: "comet", label: "Komet", tip: "Ein Komet am Himmel – Zeichen Gottes, Unheil oder ein Stein?" },
  { ev: "fire", label: "Brand", tip: "Ein Haus brennt nieder – wer nimmt die Familie auf?" },
  { ev: "flood", label: "Hochwasser", tip: "Der Fluss tritt über die Ufer: Felder und Mühle beschädigt" },
  { ev: "wolves", label: "Wölfe", tip: "Ein Wolfsrudel streift am Waldrand umher" },
  { ev: "missing_child", label: "Kind vermisst", tip: "Ein Kind kommt nicht nach Hause – Suchtrupp" },
  { ev: "traders", label: "Händlerzug", tip: "Fremde Händler: seltene Waren und Neuigkeiten von draußen" },
  { ev: "tax_collector", label: "Steuereintreiber", tip: "Der Grundherr treibt Abgaben ein" },
  { ev: "preacher", label: "Wanderprediger", tip: "Ein Prediger stellt die Lehre des Pfarrers in Frage" },
  { ev: "inheritance", label: "Erbstreit", tip: "Geschwister streiten ums Erbe" },
  { ev: "theft", label: "Diebstahl", tip: "Ein armer Dorfbewohner gerät in Versuchung" },
  { ev: "council", label: "Dorfrat", tip: "Der Dorfrat tritt zusammen und stimmt ab" },
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STAGE_COL: Record<string, string> = { "Kränkung": "#e0c070", "Fehde": "#e09050", "Handgreiflichkeit": "#e06a5a", "Dorfgericht": "#c05050" };

/** "Ruf im Dorf" bar + open feuds + notes (appended to the beliefs section of the agent panel) */
export function rufHtml(d: AgentDetail): string {
  if (d.ruf === undefined) return "";
  const v = d.ruf, p = Math.round(Math.abs(v) * 50), left = v < 0 ? 50 - p : 50;
  const word = v > 0.5 ? "sehr angesehen" : v > 0.15 ? "angesehen" : v < -0.5 ? "verrufen" : v < -0.15 ? "zweifelhaft" : "unauffällig";
  let h = `<div class="dramaRuf"><div class="bar" title="Ruf ${v.toFixed(2)} – ${word}"><span class="bl">Ruf</span><span class="bt bi"><span class="bf" style="left:${left}%;width:${p}%;background:${v >= 0 ? "#f0c838" : "#b06060"}"></span></span></div>`;
  const notes = [word !== "unauffällig" ? word : "", ...(d.standing ?? [])].filter(Boolean);
  if (notes.length) h += `<div class="dramaNotes">${notes.map((n) => `<span class="tag">${esc(n)}</span>`).join("")}</div>`;
  if (d.feuds?.length) h += `<ul class="list dramaFeuds">${d.feuds.map((f) => `<li><span class="dot" style="background:${STAGE_COL[f.stage] ?? "#e09050"}"></span><a data-agent="${f.id}">${esc(f.name)}</a> <span class="dim">${esc(f.stage)}</span></li>`).join("")}</ul>`;
  return h + "</div>";
}

/** "Dorfordnung" box in the dashboard (created on demand before #dashFoot) */
export function drawDorfordnung(dash: HTMLElement, v: VillageView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashDorf");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashDorf";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const pct = (x: number) => `${(x * 100).toLocaleString("de-DE")} %`;
  const tension = v.tension > 0.66 ? "brodelt" : v.tension > 0.4 ? "angespannt" : "ruhig";
  const rows: [string, string][] = [
    ["Gemeinschaftskasse", `${v.treasury} Taler`],
    ["Wochenabgabe", v.tax ? `${pct(v.tax)} auf Vermögen über 30 Taler` : "keine"],
    ["Fremde", v.strangers ? "dürfen sich niederlassen" : "werden abgewiesen"],
    ["Armenhilfe", v.poorRelief ? "wöchentlich aus der Kasse" : "keine"],
    ["Grundherr", v.refuseTax ? "Abgabe wird verweigert" : "Abgabe wird gezahlt"],
    ["Pfarrer", v.priest ?? "– (Stelle frei)"],
    ["Offene Fehden", String(v.feuds)],
    ["Schicksal", `Stimmung im Dorf ${tension} (${Math.round(v.tension * 100)} %)`],
  ];
  const proj = v.projects.map((p) => `<span class="tag">${esc(p.name)} ${Math.round(p.progress * 100)} %</span>`).join("") + v.built.map((b) => `<span class="tag done">${esc(b)} ✓</span>`).join("");
  box.innerHTML = `<div class="dd">Dorfordnung <span class="dim">(Beschlüsse des Dorfrats)</span></div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (proj ? `<div class="dproj"><span class="k">Bauvorhaben</span> ${proj}</div>` : "");
}
