// [Romance] client side of server/naehe.ts: the "Liebe" chip in the top bar (marriages · dating couples · affairs)
// and, on click, a panel listing the pairs; a name selects the person.
import type { RomancePair, RomancePairs, Stats } from "../shared/protocol.ts";
import { ico } from "./icons.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
let panel: HTMLDivElement | undefined;
let last: RomancePairs | undefined;

export function romanceChip(r: Stats["romance"]): string {
  if (!r) return "";
  const tip = `Liebe: ${r.married} Ehen · ${r.dating} Paare, die miteinander gehen · ${r.affairs} heimliche Affären (Klick: die Paare)`;
  return `<span class="chip" data-k="liebe" title="${esc(tip)}" style="cursor:pointer">${ico("heart")}<span class="k">Liebe</span><span class="v">${r.married} · ${r.dating} · ${r.affairs}</span></span>`;
}

const pairsHTML = (p?: RomancePairs) => {
  const person = (x: RomancePair[number]) => `<a class="rn" data-agent="${x.id}">${esc(x.name)}</a> <span class="ra">(${x.age})</span>`;
  const sec = (title: string, list: RomancePair[] = []) => `<h4>${title}<span class="rc">${list.length}</span></h4>` + (list.length
    ? `<ul class="list romList">${list.map(([a, b], i) => `<li><span class="ri">${i + 1}.</span><span>${person(a)}, ${person(b)}</span></li>`).join("")}</ul>`
    : `<div class="romNone">keine</div>`);
  return sec("Verheiratet", p?.married) + sec("Gehen miteinander", p?.dating) + sec("Heimliche Affären", p?.affairs);
};

/** the panel and the click handling (once, from initUI); `pick` selects a villager */
export function initRomancePanel(pick: (id: string) => void) {
  panel = document.createElement("div");
  panel.id = "romPanel";
  panel.className = "card";
  document.body.appendChild(panel);
  document.addEventListener("pointerdown", (e) => {
    const target = e.target as HTMLElement;
    if (panel!.contains(target)) { // pointerdown: the panel re-renders with every stats update
      const a = target.closest<HTMLElement>("[data-agent]");
      if (a?.dataset.agent) pick(a.dataset.agent);
      return;
    }
    const chip = target.closest<HTMLElement>('#stats .chip[data-k="liebe"]');
    if (!chip) { panel!.classList.remove("show"); return; }
    const open = !panel!.classList.contains("show");
    panel!.classList.toggle("show", open);
    if (open) {
      const r = chip.getBoundingClientRect();
      panel!.style.left = `${Math.max(10, Math.min(r.left, window.innerWidth - 350))}px`;
      panel!.style.top = `${r.bottom + 6}px`;
      panel!.innerHTML = pairsHTML(last);
    }
  });
}

/** new stats: keep the pairs, re-render if the panel is open */
export function refreshRomancePanel(p?: RomancePairs) {
  last = p;
  if (panel?.classList.contains("show")) panel.innerHTML = pairsHTML(p);
}
