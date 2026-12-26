// [Geld] client side of server/geld.ts: tab "Kasse" of the Übersicht (Einnahmen/Ausgaben, Unterhalt & Zustand der Bauten,
// Lehnsherr & Zins, Feste & Stiftungen, Verbrauchsgüter), the goods line in the agent panel and in the house panel, god buttons.
import type { AgentDetail, Building, GeldView, GodEvent } from "../shared/protocol.ts";

export const GOD_GELD: { ev: GodEvent; label: string; tip: string }[] = [
  { ev: "geld_zins", label: "Vogt des Lehnsherrn", tip: "Der Vogt fordert sofort den Zins – oder die nächste Stufe (Einquartierung, Pfändung) tritt ein" },
  { ev: "geld_fest", label: "Fest aus der Kasse", tip: "Ein Fest der Jahreszeit beginnt sofort (Kosten nach Kasse; fehlt Geld, legt der Himmel es dazu)" },
  { ev: "geld_schaden", label: "Sturmschaden", tip: "Ein Sturm beschädigt einen Bau des Rats schwer" },
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmt = (n: number) => Math.round(n).toLocaleString("de-DE");
const HOW: Record<string, string> = { puenktlich: "pünktlich", aufschub: "nach Aufschub", strafe: "Strafzins", nachlass: "mit Nachlass", gefeilscht: "nach Feilschen", pfaendung: "gepfändet" };

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="kasse"]) #dashGeld { display: none !important; }
#dashGeld { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashGeld .ghead { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; }
#dashGeld .big { font: 600 18px/1.3 var(--serif); color: #f0d890; }
#dashGeld .gcols { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; margin-top: 8px; }
#dashGeld .gcard { border-radius: 8px; padding: 8px 10px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); font-size: 12px; }
#dashGeld .gcard h5 { margin: 0 0 4px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
#dashGeld table { width: 100%; border-collapse: collapse; }
#dashGeld td { padding: 1px 0; } #dashGeld td.n { text-align: right; font-variant-numeric: tabular-nums; }
#dashGeld tr.sum td { border-top: 1px solid rgba(236,200,120,.25); font-weight: 600; }
#dashGeld .bar { height: 6px; border-radius: 3px; background: rgba(0,0,0,.35); overflow: hidden; margin: 1px 0 4px; }
#dashGeld .bar span { display: block; height: 100%; }
#dashGeld .warn { color: #e8907a; } #dashGeld .ok { color: #a8e08a; }
#dashGeld a { cursor: pointer; text-decoration: underline dotted; }
#pGeld { margin: 4px 0 2px; font-size: 12px; line-height: 1.4; }
#pGeld:empty, #bGeld:empty { display: none; }
#pGeld .gb, #bGeld .gb { display: inline-block; margin: 2px 4px 0 0; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #1a1410; background: #d8b8e0; }
#bGeld { margin: 6px 0; font-size: 12px; }
`;
  document.head.appendChild(st);
}

function book(rows: { k: string; v: number }[], sign: string) {
  const sum = rows.reduce((n, r) => n + r.v, 0);
  return `<table>${rows.map((r) => `<tr><td>${esc(r.k)}</td><td class="n">${sign}${fmt(r.v)}</td></tr>`).join("")}<tr class="sum"><td>Summe</td><td class="n">${sign}${fmt(sum)}</td></tr></table>`;
}
const condCol = (c: number) => (c >= 0.7 ? "#8fd08a" : c >= 0.4 ? "#e8c860" : "#e07a6a");
const dayTxt = (d: number) => `Jahr ${Math.floor(d / 360) + 1}, Tag ${(d % 360) + 1}`;
let lastHtml = "", lastDash = 0;

/** tab "Kasse" in the Übersicht */
export function drawGeld(dash: HTMLElement, v: GeldView | undefined, onAgent?: (id: string) => void) {
  let box = dash.querySelector<HTMLElement>("#dashGeld");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashGeld";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
    box.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null; if (a?.dataset.agent) onAgent?.(a.dataset.agent); });
  }
  box.style.display = "";
  if (box.matches(":hover") && performance.now() - lastDash < 4000) return;
  const L = v.lord;
  const rich = v.kasse / Math.max(1, v.ruecklage);
  const html =
    `<div class="ghead"><span class="big">Gemeinschaftskasse: ${fmt(v.kasse)} Taler</span><span class="dim">Rücklage ${fmt(v.ruecklage)} Taler · ${rich >= 2.2 ? "reich – Feste und Stiftungen möglich" : rich >= 1.3 ? "gut gefüllt – Feste möglich" : rich >= 0.6 ? "ausreichend" : "knapp"} · Unterhalt ${fmt(v.unterhaltJahr)} Taler im Jahr</span></div>` +
    `<div class="gcols">` +
    `<div class="gcard"><h5>Einnahmen dieses Jahr</h5>${book(v.year.ein, "+")}<div class="dim" style="margin-top:3px">letztes Jahr: +${fmt(v.lastYear.ein.reduce((n, r) => n + r.v, 0))}</div></div>` +
    `<div class="gcard"><h5>Ausgaben dieses Jahr</h5>${book(v.year.aus, "−")}<div class="dim" style="margin-top:3px">letztes Jahr: −${fmt(v.lastYear.aus.reduce((n, r) => n + r.v, 0))}</div></div>` +
    `<div class="gcard"><h5>Lehnsherr: ${esc(L.name)}</h5>` +
    `<div>Gunst <b class="${L.favour >= 0 ? "ok" : "warn"}">${L.favour >= 0.4 ? "wohlgesonnen" : L.favour >= 0 ? "neutral" : L.favour > -0.4 ? "verstimmt" : "zornig"}</b> (${L.favour.toFixed(2)}) · ${L.streak} Jahr${L.streak === 1 ? "" : "e"} pünktlich · ${L.refusals}× verweigert</div>` +
    (L.due ? `<div class="warn">Offen: <b>${fmt(L.due.amount)} Taler</b> (${esc(L.due.reason)}) – ${L.due.stage >= 2 ? "Strafzins" : L.due.stage === 1 ? "Aufschub" : "Frist"} bis ${dayTxt(L.due.deadline)}</div>` : `<div>Nächster Zins: ${dayTxt(L.nextDay)}</div>`) +
    (L.soldiers ? `<div class="warn">${L.soldiers} Knechte einquartiert – sie essen mit</div>` : "") +
    (L.envoy ? `<div>Der Vogt ist im Dorf: <a data-agent="${L.envoy}">●</a></div>` : "") +
    (L.privileges.length ? `<div class="ok">Privilegien: ${esc(L.privileges.join(", "))}</div>` : "") +
    (L.history.length ? `<table style="margin-top:3px">${L.history.map((h) => `<tr><td class="dim">Jahr ${h.y}</td><td class="n">${fmt(h.paid)} T</td><td class="dim">&nbsp;${esc(HOW[h.how] ?? h.how)}</td></tr>`).join("")}</table>` : "") + `</div>` +
    `<div class="gcard"><h5>Unterhalt & Zustand der Bauten</h5>` +
    (v.anlagen.length ? v.anlagen.slice(0, 9).map((a) => `<div>${esc(a.name)} <span class="dim">${fmt(a.jahr)} T/Jahr${a.rep ? ` · Reparatur ${fmt(a.rep)} T` : ""}</span></div><div class="bar"><span style="width:${Math.round(a.cond * 100)}%;background:${condCol(a.cond)}"></span></div>`).join("") + (v.anlagen.length > 9 ? `<div class="dim">… und ${v.anlagen.length - 9} weitere in gutem Zustand</div>` : "") : `<div class="dim">noch keine Bauten des Rats</div>`) + `</div>` +
    `<div class="gcard"><h5>Feste & Stiftungen</h5>` +
    (v.plan ? `<div><b>Geplant:</b> ${esc(v.plan.name)} (${dayTxt(v.plan.day)})</div>` : "") +
    (v.feste.length ? `<table>${v.feste.map((f) => `<tr><td>${esc(f.name)}</td><td class="dim">${dayTxt(f.day)}</td><td class="n">${fmt(f.cost)} T</td></tr>`).join("")}</table>` : `<div class="dim">noch keine Feste aus der Kasse</div>`) +
    (v.stiftungen.length ? `<div style="margin-top:4px">Gestiftet: ${v.stiftungen.map((s) => esc(s.name)).join(" · ")}</div>` : "") +
    (v.armenFonds > 0 ? `<div class="dim">Armenstiftung: noch ${fmt(v.armenFonds)} Taler</div>` : "") + `</div>` +
    `<div class="gcard"><h5>Verbrauchsgüter der Haushalte</h5>` +
    `<div>Dieses Jahr gekauft: <b>${fmt(v.konsumJahr)} Taler</b> · an Fremde abgeflossen: ${fmt(v.abfluss)} Taler · knapp: ${Math.round(v.knapp * 100)} % der Vorräte</div>` +
    `<table style="margin-top:3px">${v.konsum.map((k) => `<tr><td>${esc(k.name)}</td><td class="n">${fmt(k.year)} T</td><td class="n dim">letztes J. ${fmt(k.last)}</td><td class="n dim">${k.preis.toFixed(2)} T</td></tr>`).join("")}</table>` +
    (v.kraemer ? `<div style="margin-top:3px">Krämer: <a data-agent="${v.kraemer.id}">${esc(v.kraemer.name)}</a> <span class="dim">(${fmt(v.kraemer.stock)} Stück im Laden)</span></div>` : `<div class="dim">kein Krämer im Dorf – Waren gibt es nur, wenn Händler kommen</div>`) +
    (v.gewohnheiten.length ? `<div class="dim">Starke Gewohnheiten: ${v.gewohnheiten.map((g) => `${esc(g.name)} ${g.n}`).join(", ")}</div>` : "") + `</div>` +
    `</div>`;
  if (html === lastHtml) return;
  lastHtml = html; lastDash = performance.now();
  box.innerHTML = html;
}

/** goods, likings and habits in the agent panel */
export function renderGeld(d: AgentDetail) {
  style();
  let el = document.getElementById("pGeld");
  if (!el) {
    const anchor = document.getElementById("pEntw") ?? document.getElementById("pGilde") ?? document.getElementById("pNow");
    if (!anchor) return;
    el = document.createElement("section");
    el.id = "pGeld";
    anchor.insertAdjacentElement("afterend", el);
  }
  const g = d.geld;
  el.innerHTML = g ? [
    g.gast ? `<span class="gb">⚜ ${esc(g.gast)}</span>` : "",
    g.haus ? `<div><span class="dim">Im Haus:</span> ${esc(g.haus)}</div>` : "",
    g.vorlieben ? `<div><span class="dim">Mag:</span> ${esc(g.vorlieben)}</div>` : "",
    g.gewohnheit ? `<div><span class="dim">Gewohnheit:</span> ${esc(g.gewohnheit)}</div>` : "",
    g.besitz ? `<div><span class="dim">Besitzt:</span> ${esc(g.besitz)}</div>` : "",
  ].join("") : "";
}

/** household goods in the building panel of a house */
export function updateGeldPanel(b: Building, v: GeldView | undefined) {
  style();
  let el = document.getElementById("bGeld");
  if (!el) {
    const anchor = document.getElementById("bHouse");
    if (!anchor) return;
    el = document.createElement("div");
    el.id = "bGeld";
    anchor.insertAdjacentElement("afterend", el);
  }
  const t = v?.haus[b.id];
  const an = v?.anlagen.find((a) => b.id === `bEntw_${a.id}`);
  el.innerHTML = t ? `<span class="dim">Vorräte im Haushalt:</span> ${esc(t)}` : an ? `<span class="dim">Zustand:</span> <b style="color:${condCol(an.cond)}">${Math.round(an.cond * 100)} %</b> <span class="dim">· Unterhalt ${fmt(an.jahr)} Taler im Jahr${an.rep ? ` · Reparatur ${fmt(an.rep)} Taler` : ""}</span>` : "";
}
