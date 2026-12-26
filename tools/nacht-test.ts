// offline: how much of each night is fast-forwarded (world copy, speed 1)
import { Sim } from "../server/sim.ts";
import { readFileSync } from "node:fs";
const s = new Sim();
s.load(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
s.speed = 1;
const days = Number(process.argv[3] ?? 10);
const end = s.T + days * 1440;
let fastMin = 0, nightMin = 0; const perNight: string[] = []; let cur = 0, curN = 0;
while (s.T < end) {
  const m = s.T % 1440;
  const night = m >= 22 * 60 + 30 || m < 5 * 60;
  const v = s.nightSpeed();
  if (night) { nightMin += 2; curN += 2; if (v > 1) { fastMin += 2; cur += 2; } }
  else if (curN) { perNight.push(`${cur}/${curN}`); cur = 0; curN = 0; }
  s.advance(2, Date.now()); s.outbox.length = 0;
}
console.log("fast night minutes", fastMin, "of", nightMin, "per night:", perNight.join(" "));
