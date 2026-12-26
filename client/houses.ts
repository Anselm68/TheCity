// [Häuser] building panel: short "Hausgeschichte" (built year, owner family, condition, last changes, decorations).
import type { Building } from "../shared/protocol.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const TIER = ["bescheiden (Strohdach)", "einfach", "stattlich", "wohlhabend"];
const DECO: Record<string, string> = { trauer: "Trauerflor", kranz: "Hochzeitskranz", taufe: "Taufkranz", girlande: "Festgirlanden" };
const SIGN: Record<string, string> = {
  schmied: "Hufeisen (Schmied)", baecker: "Brezel (Bäcker)", wirt: "Wirtshausschild", heiler: "Kräuterbund (Heilkunde)", weber: "Spindel (Weber)",
  jaeger: "Hirschgeweih (Jäger)", mueller: "Mühlrad (Müller)", haendler: "Waage (Händler)", holz: "Gekreuzte Äxte (Holzfäller)", gelehrt: "Buch (Gelehrte)",
};
function condWord(c: number) { return c > 0.85 ? "sehr gut" : c > 0.65 ? "ordentlich" : c > 0.45 ? "etwas heruntergekommen" : c > 0.25 ? "schlecht" : "baufällig"; }

/** inner HTML of the "Hausgeschichte" section ("" for non-houses) */
export function houseHtml(b: Building): string {
  const L = b.look;
  if (b.kind !== "house" || !L) return "";
  const pct = Math.round(Math.max(0, Math.min(1, L.condition)) * 100);
  const col = L.condition > 0.65 ? "#8fd08a" : L.condition > 0.4 ? "#e8d48a" : "#e07a6a";
  const facts: string[] = [];
  facts.push(`<span class="k">Familie</span><span>${esc(L.family ?? "–")}</span>`);
  facts.push(`<span class="k">Erbaut</span><span>${L.built ? `im Jahr ${L.built}` : "vor Beginn der Chronik"}</span>`);
  facts.push(`<span class="k">Art</span><span>${TIER[L.tier] ?? "einfach"}${L.floors === 2 ? ", zweistöckig" : ""}</span>`);
  if (L.sign) facts.push(`<span class="k">Zeichen</span><span>${esc(SIGN[L.sign] ?? L.sign)}</span>`);
  const deco = (L.deco ?? []).map((d) => DECO[d.kind] ?? d.kind);
  if (deco.length) facts.push(`<span class="k">Schmuck</span><span>${esc(deco.join(", "))}</span>`);
  if (L.work) facts.push(`<span class="k">In Arbeit</span><span>${esc(L.work)}</span>`);
  const log = (L.log ?? []).slice(0, 5).map((e) => `<li><span class="dim">J${e.y} T${e.d}</span> ${esc(e.t)}</li>`).join("");
  return `<h4>Hausgeschichte</h4>
    <div class="hgrid">${facts.join("")}
      <span class="k">Zustand</span><span class="hcond"><span class="pmood"><span style="width:${pct}%;background:${col}"></span></span> ${condWord(L.condition)}</span>
    </div>
    <ul class="list hlog">${log || `<li class="dim">Noch keine Veränderungen.</li>`}</ul>`;
}
