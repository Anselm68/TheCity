// [Entwicklung] client side of server/entwicklung.ts: god buttons, tab "Entwicklung" of the Übersicht
// (Zeitalter, Wissensbaum, Großprojekte, Lehrlinge, Fremde & Handel, Stadt) and the badge in the agent panel.
// [Optik2] project names carry data-entwgo=<project id>: a click flies the camera there (main3d.ts, initEntwNav)
import type { AgentDetail, EntwView, GodEvent } from "../shared/protocol.ts";

export const GOD_ENTW: { ev: GodEvent; label: string; tip: string }[] = [
  { ev: "entw_karawane", label: "Karawane schicken", tip: "Eine Händlerkarawane, ein Wandergelehrter oder Wandergesellen kommen sofort (oder die jetzigen Gäste ziehen weiter)" },
  { ev: "entw_entdeckung", label: "Nächste Entdeckung", tip: "Das nächste offene Gesetz des Wissensbaums wird sofort entdeckt" },
  { ev: "entw_projekt", label: "Großprojekt fertig", tip: "Das laufende Großprojekt wird sofort fertig – oder das nächste mögliche beginnt" },
  { ev: "entw_stadtrecht", label: "Stadtrecht / Wahl", tip: "Das Dorf erhält sofort das Stadtrecht (ohne Gebühr); in einer Stadt: Bürgermeisterwahl jetzt" },
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ST_COL: Record<string, string> = { bekannt: "#a8e08a", vergessen: "#c0a070", vermutet: "#e0c070", offen: "#9ab8d8", gesperrt: "#6a6258" };
const ST_DE: Record<string, string> = { bekannt: "bekannt", vergessen: "vergessen", vermutet: "vermutet", offen: "erreichbar", gesperrt: "gesperrt" };

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="entw"]) #dashEntw { display: none !important; }
#dashEntw { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashEntw .ehead { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
#dashEntw .era { font: 600 17px/1.3 var(--serif); color: #f0d890; }
#dashEntw .ecols { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; margin-top: 8px; }
#dashEntw .ecard { border-radius: 8px; padding: 8px 10px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); font-size: 12px; }
#dashEntw .ecard h5 { margin: 0 0 4px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
#dashEntw .ebar { height: 6px; border-radius: 3px; background: rgba(0,0,0,.35); overflow: hidden; margin: 2px 0 5px; }
#dashEntw .ebar span { display: block; height: 100%; background: #e0b860; }
#dashEntw .tiers { display: grid; grid-template-columns: repeat(6, minmax(120px, 1fr)); gap: 6px; margin-top: 8px; }
#dashEntw .tier h6 { margin: 0 0 3px; font: 600 11px var(--sans); color: var(--dim); }
#dashEntw .law { display: block; margin: 0 0 3px; padding: 2px 6px; border-radius: 6px; font-size: 11px; line-height: 1.3; border-left: 3px solid; background: rgba(255,255,255,.04); }
#dashEntw .law.gesperrt { opacity: .45; }
#dashEntw .law .h { color: #f0d890; }
#dashEntw ul { list-style: none; margin: 0; padding: 0; }
#dashEntw li { margin: 1px 0; }
#dashEntw a { cursor: pointer; text-decoration: underline dotted; }
#dashEntw .lev span { display: inline-block; margin: 2px 6px 2px 0; padding: 1px 7px; border-radius: 8px; background: rgba(255,255,255,.06); }
#pEntw { margin: 4px 0 2px; }
#pEntw:empty { display: none; }
#pEntw .eb { display: inline-block; margin: 2px 4px 0 0; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #1a1410; background: #d8c080; }
#pEntw .eb.amt { background: #e0b050; } #pEntw .eb.gast { background: #a0c0e0; } #pEntw .eb.lehr { background: #b8d890; }
`;
  document.head.appendChild(st);
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
let lastHtml = "", lastDash = 0;

/** tab "Entwicklung" in the Übersicht */
export function drawEntw(dash: HTMLElement, v: EntwView | undefined, onAgent?: (id: string) => void) {
  let box = dash.querySelector<HTMLElement>("#dashEntw");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashEntw";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
    box.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null; if (a?.dataset.agent) onAgent?.(a.dataset.agent); });
  }
  box.style.display = "";
  if (box.matches(":hover") && performance.now() - lastDash < 4000) return;
  const tiers: string[] = [];
  for (let t = 1; t <= 6; t++) {
    const laws = v.tree.filter((h) => h.tier === t);
    if (!laws.length) continue;
    tiers.push(`<div class="tier"><h6>Stufe ${t}</h6>${laws.map((h) => `<span class="law ${h.state}" style="border-color:${ST_COL[h.state]}" title="${esc(`${ST_DE[h.state]}${h.req.length ? ` · braucht: ${h.req.join(", ")}` : ""}${h.unlock ? ` · eröffnet: ${h.unlock}` : ""}`)}">${h.hint ? `<span class="h" title="Ein Reisender hat davon erzählt">✦ </span>` : ""}${esc(h.short)}</span>`).join("")}</div>`);
  }
  const nx = v.next;
  const vis = v.visit;
  const st = v.stadt;
  const html =
    `<div class="ehead"><span class="era">${esc(v.eraName)}</span><span class="dim">${esc(v.eraDesc)}</span></div>` +
    `<div class="dim">${v.laws} von ${v.lawsTotal} Naturgesetzen entdeckt · dieses Jahr ${v.thisYear}, letztes Jahr ${v.lastYear}${nx ? ` · nächstes Zeitalter: <b>${esc(nx.name)}</b> (ab ${nx.laws} Gesetzen${nx.key.length ? `, braucht ${esc(nx.key.join(", "))}` : ""}${nx.stadt ? ", und das Stadtrecht" : ""})` : ""}</div>` +
    (v.levers.length ? `<div class="lev">${v.levers.map((l) => `<span>${esc(l.name)} ${l.pct > 0 ? "+" : ""}${l.pct} %</span>`).join("")}</div>` : "") +
    `<div class="ecols">` +
    `<div class="ecard"><h5>Großprojekte des Dorfrats</h5>` +
    (v.projects.length ? v.projects.map((p) => `<div><a data-entwgo="${p.id}" title="Kamera hinfliegen"><b>${esc(p.name)}</b></a> ${pct(p.progress)}</div><div class="ebar"><span style="width:${pct(p.progress)}"></span></div>${p.missing.length ? `<div class="dim">es fehlt: ${esc(p.missing.join(", "))}</div>` : ""}`).join("") : `<div class="dim">nichts im Bau</div>`) +
    (v.built.length ? `<div style="margin-top:4px">Fertig: ${v.built.map((b) => `<a data-entwgo="${b.id}" title="Kamera hinfliegen">${esc(b.name)}</a>` + (b.n > 1 ? ` ×${b.n}` : "")).join(" · ")}</div>` : "") +
    (v.possible.length ? `<div class="dim" style="margin-top:4px">Möglich: ${v.possible.map((p) => `${esc(p.name)} (${p.taler} T)`).join(" · ")}</div>` : "") + `</div>` +
    `<div class="ecard"><h5>Fremde & Handel</h5>` +
    (vis ? `<div><b>${esc(vis.name)}</b> ${esc(vis.from)} – noch ${vis.daysLeft} Tag${vis.daysLeft === 1 ? "" : "e"}</div>` +
      `<div>Gäste: ${vis.ids.map((id) => `<a data-agent="${id}">●</a>`).join(" ")}${vis.wagons ? ` · ${vis.wagons} Planwagen` : ""}</div>` +
      (vis.sold.length ? `<div>Verkauft: ${esc(vis.sold.join(", "))} – ${vis.taler} Taler, Zoll ${vis.zoll} Taler</div>` : "") +
      (vis.ideas.length ? `<div class="dim">bringen Ideen mit: ${esc(vis.ideas.join(", "))}</div>` : "") : `<div class="dim">keine Gäste im Dorf</div>`) +
    `<div style="margin-top:4px">Marktzoll <b>${Math.round(v.trade.zoll * 100)} %</b> · dieses Jahr: ${v.trade.year.verkauf} Taler Verkäufe, <b>${v.trade.year.zoll} Taler Zoll</b> in die Kasse${v.trade.year.schmuggel ? ` · ${v.trade.year.schmuggel}× Schmuggel` : ""}${v.trade.year.erwischt ? ` (${v.trade.year.erwischt} erwischt)` : ""}${v.trade.year.betrug ? ` · ${v.trade.year.betrug}× Betrug bemerkt` : ""}</div>` +
    `<div class="dim">letztes Jahr: ${v.trade.lastYear.verkauf} Taler, Zoll ${v.trade.lastYear.zoll} · zugezogen bisher: ${v.migrants}</div>` +
    (v.visits.length ? `<ul style="margin-top:4px">${v.visits.map((x) => `<li class="dim">${esc(x.name)}: ${x.taler} T (Zoll ${x.zoll})${x.stayed ? ` – ${esc(x.stayed)} blieb` : ""}</li>`).join("")}</ul>` : "") + `</div>` +
    `<div class="ecard"><h5>${st ? "Stadt" : "Stadtrecht"}</h5>` +
    (st ? `<div>${st.mayorId ? `Bürgermeister: <a data-agent="${st.mayorId}">${esc(st.mayor ?? "–")}</a>` : "Bürgermeister: –"}</div>${st.offices.map((o) => `<div>${esc(o.amt)}: <a data-agent="${o.id}">${esc(o.name)}</a></div>`).join("")}<div class="dim">Stadt seit Jahr ${Math.floor(st.since / 360) + 1} · nächste Wahl: Jahr ${Math.floor(st.nextElection / 360) + 1}, Tag ${(st.nextElection % 360) + 1}</div>`
      : v.stadtNeed ? `<div>${v.stadtNeed.pop} von ${v.stadtNeed.need} Einwohnern</div><div class="ebar"><span style="width:${pct(Math.min(1, v.stadtNeed.pop / v.stadtNeed.need))}"></span></div><div class="dim">außerdem nötig: Zeitalter ${v.stadtNeed.era} (jetzt ${v.era}) und die Gebühr an den Landesherrn</div>` : "") + `</div>` +
    `<div class="ecard"><h5>Lehrlinge (${v.lehrlinge.length})</h5>` +
    (v.lehrlinge.length ? `<ul>${v.lehrlinge.slice(0, 14).map((l) => `<li><a data-agent="${l.id}">${esc(l.name.split(" ")[0]!)}</a> (${l.age}) ${esc(l.job)}${l.master ? ` <span class="dim">bei ${esc(l.master)}</span>` : ""}</li>`).join("")}</ul>` : `<div class="dim">keine</div>`) + `</div>` +
    `</div>` +
    `<div class="ecard" style="margin-top:10px"><h5>Wissensbaum</h5><div class="dim">grün: bekannt · gelb: vermutet · blau: erreichbar · grau: gesperrt · ✦ Hinweis von Reisenden</div><div class="tiers">${tiers.join("")}</div></div>`;
  if (html === lastHtml) return;
  lastHtml = html; lastDash = performance.now();
  box.innerHTML = html;
}

/** badge in the agent panel */
export function renderEntw(d: AgentDetail) {
  style();
  let el = document.getElementById("pEntw");
  if (!el) {
    const fig = document.getElementById("pGilde") ?? document.getElementById("pFigur") ?? document.getElementById("pNow");
    if (!fig) return;
    el = document.createElement("section");
    el.id = "pEntw";
    fig.insertAdjacentElement("afterend", el);
  }
  const e = d.entw;
  el.innerHTML = e ? [
    e.amt ? `<span class="eb amt">⚑ ${esc(e.amt)}</span>` : "",
    e.lehrling ? `<span class="eb lehr">✎ ${esc(e.lehrling)}</span>` : "",
    e.besuch ? `<span class="eb gast">⇄ Gast: ${esc(e.besuch)}</span>` : "",
    e.zugezogen ? `<span class="eb gast">Zugezogen</span>` : "",
  ].join("") : "";
}
