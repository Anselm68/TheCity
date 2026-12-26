// offline (AI off): how often the Witwenmacher acts over N village days. Usage: bun tools/witwen-test.ts <world.json> [days=720]
import { Sim } from "../server/sim.ts";
import { readFileSync } from "node:fs";
const s = new Sim();
s.load(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
s.speed = 1;
const days = Number(process.argv[3] ?? 720), end = s.T + days * 1440, y0 = s.year();
let minPop = 1e9;
while (s.T < end) { s.advance(20, Date.now()); s.outbox.length = 0; minPop = Math.min(minPop, s.living().length); }
const g: any = s.gilden;
const c = g.cnt ?? {};
const pick = (k: string) => c[k] ?? 0;
const byYear: Record<number, number> = {};
for (const m of g.murders ?? []) byYear[m.year] = (byYear[m.year] ?? 0) + 1;
console.log(JSON.stringify({ startYear: y0, endYear: s.year(), witwenGegruendetTag: c["foundDay:witwen"] ?? null, angeboten: pick("auftrag_angeboten"), abgelehnt: pick("auftrag_abgelehnt"), auftraege: pick("auftrag"), zurueckgezogen: pick("auftrag_zurueck"), misslungen: pick("anschlag_misslungen"), morde: pick("mord"), mordeProJahr: byYear, aufgeflogen: (g.murders ?? []).filter((m: any) => m.solved).length, minPop, pop: s.living().length }));
