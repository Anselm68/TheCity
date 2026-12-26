// [Wohnen] [Freizeit] client panels: housing tier, places, supply needs and construction progress in the building panel;
// housing line + leisure (now / recent / favourite) in the person panel.
import type { AgentDetail, Building } from "../shared/protocol.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const STUFE: Record<number, string> = { 1: "Hütte", 2: "Fachwerkhaus", 3: "Bürgerhaus", 4: "Stadthaus" };
const ART: Record<string, string> = { neubau: "Neubau", ausbau: "Ausbau", renovierung: "Instandsetzung" };

function progressBar(p: number, col = "#d8b060") {
  const pct = Math.round(Math.max(0, Math.min(1, p)) * 100);
  return `<div class="wbar"><span style="width:${pct}%;background:${col}"></span><em>${pct} %</em></div>`;
}

/** building panel block (houses and construction sites) */
export function wohnenHtml(b: Building, residents: number): string {
  if (b.kind !== "house" && b.kind !== "baustelle") return "";
  let h = "";
  if (b.kind === "house" && b.stufe) {
    const cap = b.capacity ?? 0;
    const over = cap && residents > cap;
    h += `<div class="wrow"><span class="wst s${b.stufe}">Stufe ${b.stufe} · ${STUFE[b.stufe]}</span>` +
      `<span class="wcap${over ? " over" : ""}" title="Bewohner / Plätze">${residents}/${cap} Plätze${over ? " – überfüllt" : ""}</span></div>`;
    if (b.unmet?.length) h += `<div class="wneed bad">Es fehlt: ${b.unmet.map(esc).join(", ")}</div>`;
    if (b.stufe < 4) h += b.nextNeeds?.length
      ? `<div class="wneed dim">Für ${STUFE[b.stufe + 1]} fehlt: ${b.nextNeeds.map(esc).join(", ")}</div>`
      : `<div class="wneed ok">Bereit für den Ausbau zum ${STUFE[b.stufe + 1]}</div>`;
  }
  const w = b.wohnen;
  if (w && b.construction !== undefined) {
    h += `<div class="wsite"><div class="wsh">🏗 ${ART[w.art] ?? w.art}: ${esc(w.name)} → ${esc(w.zielName)}${w.payer === "dorfrat" ? ` <span class="dim">(Dorfrat zahlt)</span>` : ""}</div>` +
      progressBar(b.construction) +
      (w.wait ? `<div class="wneed bad">${esc(w.wait)}</div>` : "") +
      `<div class="wmat">${w.mat.map((m) => `<span class="${m.got >= m.need ? "ok" : ""}">${esc(m.good)} ${m.got}/${m.need}</span>`).join("")}</div>` +
      `<div class="dim">${w.family && w.art === "neubau" ? `${w.family} ${w.family === 1 ? "Person zieht" : "Personen ziehen"} ein · ` : ""}${w.builders} am Bauen</div></div>`;
  }
  return h;
}

/** person panel: housing + leisure */
export function freizeitHtml(d: AgentDetail): string {
  let h = "";
  if (d.wohnen) h += `<li class="wli"><b>Wohnen:</b> ${esc(d.wohnen)}</li>`;
  const f = d.freizeit;
  if (f && (f.now || f.recent.length || f.liebste)) {
    h += `<li class="wli"><b>Freizeit:</b> ${f.now ? `gerade <i>${esc(f.now)}</i>` : "—"}` +
      (f.recent.length ? `<br><span class="dim">zuletzt: ${f.recent.map(esc).join(", ")}</span>` : "") +
      (f.liebste ? `<br><span class="dim">am liebsten: ${esc(f.liebste)}</span>` : "") + `</li>`;
  }
  return h;
}

/** container below the Häuser block (created on demand) */
export function updateWohnenPanel(b: Building, residents: number) {
  let el = document.getElementById("bWohnen");
  if (!el) {
    const anchor = document.getElementById("bHouse");
    if (!anchor?.parentElement) return;
    el = document.createElement("div");
    el.id = "bWohnen";
    anchor.parentElement.insertBefore(el, anchor);
  }
  el.innerHTML = wohnenHtml(b, residents);
}
