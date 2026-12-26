// offline: load a world copy, run until the next year boundary (+2 days), print the yearly report
import { Sim } from "../server/sim.ts";
import { readFileSync } from "node:fs";
const s = new Sim();
s.load(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
const M: any = (s as any).monatsbericht ?? (s as any).bericht;
const y0 = s.time().year;
let n = 0;
while (s.time().year === y0 || n < 2) { s.advance(1440, Date.now()); s.outbox.length = 0; if (s.time().year !== y0) n++; }
const reps = M.produced;
console.log("produced", reps.length, reps.map((r: any) => `${r.id} ${r.kind} ${r.title} | ${r.dateLabel}`));
const r = reps[reps.length - 1];
if (r) { console.log(r.intro); for (const sec of r.sections) console.log("##", sec.title, sec.items.length); console.log("acc after:", M.state.acc?.length); }
