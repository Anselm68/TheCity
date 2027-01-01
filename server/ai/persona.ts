// Compact German description of an agent for the decision model and the dialogue LLM.
// "Gewissen als Werte": temperament, conscience and beliefs go in as numbers + words;
// the nonlinear conscience curve itself stays in code (brain.ts → conscienceCurve).
import type { Agent, Sim } from "../sim.ts";
import { EMO_DE, JOB_DE, SEASON_DE, jobDe } from "../speech.ts";
import { MEMORY_PREFIX_RE, memoriesForPrompt } from "../memory.ts"; // [Memory]

const lvl = (v: number) => (v < 0.2 ? "sehr gering" : v < 0.4 ? "gering" : v < 0.6 ? "mittel" : v < 0.8 ? "hoch" : "sehr hoch");
const pole = (v: number, neg: string, pos: string) =>
  v < -0.6 ? `stark ${neg}` : v < -0.2 ? neg : v <= 0.2 ? "unentschieden" : v <= 0.6 ? pos : `stark ${pos}`;
const f2 = (v: number) => v.toFixed(2);

export const BELIEF_POLES: Record<string, [string, string]> = {
  Glaube: ["zweifelt an Gott und Kirche", "gläubig"],
  Teilen: ["jeder sorgt für sich", "man muss teilen"],
  Fremde: ["misstraut Fremden", "offen für Fremde"],
  Neues: ["hält am Alten fest", "neugierig auf Neues"],
  Obrigkeit: ["aufmüpfig gegen Obrigkeit", "achtet die Obrigkeit"],
  Sitte: ["locker in Liebesdingen und Sitte", "streng in Sitte und Anstand"], // [Romance]
};

export function relLabel(v: number) {
  return v > 0.7 ? "eng verbunden" : v > 0.4 ? "befreundet" : v > 0.15 ? "mag" : v > -0.15 ? "kennt" : v > -0.4 ? "kann nicht gut mit" : "verfeindet mit";
}

/** Persona text. `present`: other agents relevant to the situation (relationship lines for them).
 *  `opts.memories` [Memory]: which memories (memoriesForPrompt); default 1 for compact, "full" otherwise; dialogues use 3. */
export function persona(sim: Sim, a: Agent, present: Agent[] = [], compact = false, opts: { memories?: "full" | 1 | 3 } = {}): string {
  const i = a.info, t = i.temperament, n = a.needs;
  const age = Math.floor(sim.age(a));
  const tm = sim.time();
  const hh = String(Math.floor(tm.minute / 60)).padStart(2, "0"), mm = String(tm.minute % 60).padStart(2, "0");
  const job = jobDe(i.job, i.sex);
  const lines: string[] = [];
  lines.push(`${i.name}, ${age} Jahre, ${i.sex === "f" ? "Frau" : "Mann"}, ${job}${a.spouse ? `, verheiratet mit ${sim.agents.get(a.spouse)?.info.name ?? "?"}` : ""}.`);
  // compact (routine decisions): words only, no numbers — about half the input tokens for Jeff
  const num = (v: number) => (compact ? "" : ` (${f2(v)})`);
  lines.push(`Temperament: Neugier ${lvl(t.curiosity)}${num(t.curiosity)}, Ängstlichkeit ${lvl(t.anxiety)}${num(t.anxiety)}, ` +
    `Geselligkeit ${lvl(t.sociability)}${num(t.sociability)}, Sturheit ${lvl(t.stubbornness)}${num(t.stubbornness)}.`);
  lines.push(`Gewissen: ${lvl(i.conscience)}${num(i.conscience)}${a.numbness > 0.15 ? `, abgestumpft${num(a.numbness)}` : ""}.`);
  lines.push("Überzeugungen: " + Object.entries(BELIEF_POLES).map(([k, [neg, pos]]) => `${k} ${pole(a.beliefs[k] ?? 0, neg, pos)}${num(a.beliefs[k] ?? 0)}`).join("; ") + ".");
  const shown = a.shown !== a.emotion ? `, zeigt sich aber ${EMO_DE[a.shown]}` : "";
  lines.push(`Gefühl: ${EMO_DE[a.emotion]}${compact ? "" : ` (Stärke ${f2(a.intensity)})`}${shown}. Stimmung ${a.mood > 0.3 ? "gut" : a.mood < -0.3 ? "schlecht" : "mittel"}${num(a.mood)}.`);
  if (compact) {
    const needs = ([["hungrig", n.hunger], ["erschöpft", 1 - n.energy], ["einsam", n.social], ["gelangweilt", n.curiosity], ["Gewissensunruhe", n.faith]] as [string, number][])
      .filter(([, v]) => v > 0.6).map(([k]) => k);
    lines.push(`${needs.length ? "Gerade " + needs.join(", ") + ". " : ""}Geld: ${Math.round(a.coins)} Taler.`);
  } else
    lines.push(`Bedürfnisse: Hunger ${f2(n.hunger)}, Erschöpfung ${f2(1 - n.energy)}, Einsamkeit ${f2(n.social)}, Langeweile ${f2(n.curiosity)}, Gewissensunruhe ${f2(n.faith)}. Geld: ${Math.round(a.coins)} Taler.`);
  if (a.mournUntil > sim.T) lines.push(`Trauert um ${sim.firstById(a.mournFor)}.`);
  for (const p of present) {
    const v = a.rel[p.info.id] ?? 0;
    lines.push(`Beziehung zu ${p.info.name} (${Math.floor(sim.age(p))}, ${jobDe(p.info.job, p.info.sex)}): ${relLabel(v)}${compact ? "" : ` (${f2(v)})`}.`);
  }
  const ideas = compact ? "" : sim.know.personaLine(a);
  if (ideas) lines.push(ideas);
  const goals = sim.life?.personaLine(a); // [Leben] life goals
  if (goals) lines.push(goals);
  const drama = sim.drama?.personaLine(a); // drama.ts: Ruf, Fehden, Verletzung
  if (drama) lines.push(drama);
  const fig = sim.figures?.personaLine(a); // [Figuren] special figure's character / camp
  if (fig) lines.push(fig);
  const wesen = sim.wesen?.personaLine(a); // [Wesen] belief in the higher being at the altar
  if (wesen) lines.push(wesen);
  const gilde = sim.gilden?.personaLine(a); // [Gilden] guild memberships (secret ones too: the person knows)
  if (gilde) lines.push(gilde);
  const entw = sim.entw?.personaLine(a); // [Entwicklung] Amt, Lehre, Durchreise
  if (entw) lines.push(entw);
  const geld = sim.geld?.personaLine(a); // [Geld] Gewohnheiten, Schmuck, Einquartierung, Vogt
  if (geld) lines.push(geld);
  const love = sim.naehe?.personaLine(a); // [Romance] a courtship or a secret affair
  if (love) lines.push(love);
  const mem = memoriesForPrompt(a.memories, sim.rng, sim.T, opts.memories ?? (compact ? 1 : "full")).map((m) => m.text)
    .map((m) => (compact && m.length > 160 ? m.slice(0, 157) + "…" : m)).map((m) => m.replace(MEMORY_PREFIX_RE, ""));
  if (mem.length) lines.push("Zuletzt erlebt: " + mem.join(" | "));
  lines.push(`Zeit: Jahr ${tm.year}, Tag ${tm.day}, ${SEASON_DE[tm.season]}, ${hh}:${mm} Uhr${sim.isSunday() ? ", Sonntag" : ""}. Ort: ${sim.placeOf(a)}.`);
  return lines.join("\n");
}
