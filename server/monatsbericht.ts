// [Monatsbericht] Monthly report of innovations ("Neuerungen") for the user (observer/god view).
//
// Every village month (30 days, month = floor(dayAbs / 30)) a compact snapshot of the village is taken
// (population, jobs and who holds them, offices, rules, buildings/sites, places, knowledge, smithy,
// houses, Seelenwaage, economy, mood). The diff against the previous snapshot becomes a structured
// list of Neuerungen in categories. A second part, "Im Gerede", lists roles/institutions/customs that
// exist ONLY in the Nemotron-generated dialogues (data/dialogues.jsonl), not in the simulation:
// one modest LLM call per month (skipped gracefully without AI) plus a simple keyword frequency count.
//
// Output: data/reports/<Jahr>-<MM>.md (German markdown, readable in Discord) + .json (for the UI panel,
// served read-only by main.ts at GET /reports and /reports/<id>). On first start (no snapshot in the save)
// a "Rückblick" baseline report describes what exists now.
// Persistence: only the last snapshot + a few "ever seen" sets live in world.json (SaveState.monatsbericht).

import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Bericht, type BerichtGerede, type BerichtIndexEntry, type BerichtItem, type BerichtSection } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { HYP, HYPS, convinced } from "./knowledge.ts";
import { JOB_DE, jobDe } from "./speech.ts";
import { MASTER_DE } from "./life.ts";
import { looseJson } from "./ai/llm.ts";

export const MONTH_DAYS = 30;
/** ask Nemotron to rewrite the template intro in the same call? Off: in tests it copied the template nearly verbatim
 *  (or only swapped the month for the season), so it only cost tokens. The code path stays for a stronger model. */
const POLISH_INTRO = false;
/** old German month names, aligned with the village calendar (the year starts in spring) */
export const MONTHS = ["Lenzing", "Ostermond", "Wonnemond", "Brachet", "Heuert", "Ernting", "Scheiding", "Gilbhart", "Nebelung", "Julmond", "Hartung", "Hornung"];
const SEASON_OF = ["Frühling", "Frühling", "Frühling", "Sommer", "Sommer", "Sommer", "Herbst", "Herbst", "Herbst", "Winter", "Winter", "Winter"];

/** jobs that are offices / unique roles: the report names their holders */
const OFFICE_JOBS = ["priest", "teacher", "watchman", "healer", "innkeeper", "miller", "juggler", "philosopher", "mathematician", "mystic", "pilgrim", "peddler", "charcoaler", "miner", "weaver", "hunter"];
const PROJECT_DE: Record<string, string> = { brunnen: "neuer Brunnen", kornspeicher: "Kornspeicher", bruecke: "neue Brücke", palisade: "Palisade am Waldrand" };
const PLACE_KIND_DE: Record<string, string> = { fertile: "fruchtbares Land", berries: "Beerenplatz", mushrooms: "Pilzplatz", hunting: "Jagdgrund", fishing: "Fischgrund", clay: "Lehmvorkommen", stone: "Steinbruch", ore: "Erzvorkommen" };
const HOUSE_WORK_DE: Record<string, string> = { anbau: "Anbauten", streichen: "Anstriche", reparieren: "Ausbesserungen", hof: "Hof-Ausbauten", zeichen: "Zunftzeichen", blumen: "Blumenkästen", stockwerk: "zweite Stockwerke", dach: "neue Ziegeldächer" };
const GOOD_DE: Record<string, string> = { holzkohle: "Holzkohle", erz: "Erz", eisen: "Eisen", werkzeug: "Werkzeug", naegel: "Nägel", spiesse: "Spieße" };

/**
 * What exists in the SIMULATION (for the "Im Gerede" prompt and the post-filter):
 * anything the LLM reports that matches one of these stems is dropped as "real".
 */
const REAL_LIST = "Pfarrer (leitet auch das Dorfgericht), Lehrer, Nachtwächter, Heilerin, Jäger, Weber, Köhler, Bergmann, Schmied, Müller, Bäcker, Wirt, Händler, Bauer, Holzfäller, Gelehrte, Altenteiler, Chronist (schreibt die Dorfzeitung „Der Dorfbote“), " +
  "Meistertitel (Großbauer, Schmiedemeister …), Lehre/Lehrling/Geselle, Gaukler, Philosoph, Rechenmeister, Sterndeuterin, Pilger, Wanderhändler, " +
  "Dorfrat (Versammlung aller Erwachsenen, stimmt über Anträge ab), Dorfgericht (Sühne, Pranger, Verbannung), Fehden, Gemeinschaftskasse mit Abgabe, Armenhilfe, Almosen und Spenden, Fremde aufnehmen oder abweisen, " +
  "Feste (Frühlingsfest, Sommerfest, Erntedank, Kirchweih, Lichterfest, Hochzeiten, Richtfest), Gottesdienst und Predigt, Wallfahrt zur Bergkapelle, " +
  "Brunnen, Kornspeicher, Brücke, Palisade, Kirche, Schule, Gasthaus, Markt, Mühle, Bäckerei, Schmiede, Friedhof, Köhlerei/Meiler, Erzgrube, Schmelzofen, Rodung neuer Felder, Rationierung, Kornkauf, Händlerzüge, Grundherr mit Steuereintreiber, " +
  "Versuche vor Zeugen, Aberglaube und Kräuterwissen, Amulette, Sterndeutung, Wetterprognosen";
const REAL_STEMS = ["pfarrer", "priester", "lehrer", "nachtwäch", "nachtwache", "heiler", "jäger", "weber", "köhler", "bergm", "schmied", "müller", "bäcker", "wirt", "händler", "bauer", "bäuerin", "holzfäll", "gelehrt",
  "altenteil", "chronist", "dorfbote", "zeitung", "meister", "lehrling", "lehre", "geselle", "gaukler", "philosoph", "rechenmeister", "sterndeut", "pilger", "dorfrat", "rat der", "ratsversammlung", "dorfversammlung", "versammlung",
  "dorfgericht", "gericht", "richter", "sühne", "pranger", "verbann", "fehde", "gemeinschaftskasse", "dorfkasse", "kasse", "abgabe", "steuer", "armenhilfe", "almosen", "spende", "fremde", "fest", "hochzeit", "richtfest",
  "gottesdienst", "predigt", "wallfahrt", "kapelle", "brunnen", "kornspeicher", "speicher", "brücke", "palisade", "kirche", "schule", "gasthaus", "krug", "markt", "mühle", "bäckerei", "friedhof", "meiler", "erzgrube",
  "rennofen", "seelenwaage", "handgreif", "prügel", "händlerzug", "handelszug", "grundherr", "landesherr", "rodung", "ration", "kornkauf", "händlerzug", "versuch", "aberglaube", "amulett", "kräuter", "prognose"];

/** generic words that are no invention (only dropped on an exact match: "Gemeinderat" stays) */
const REAL_EXACT = ["gemeinde", "obrigkeit", "dorf", "waage", "herr", "herren", "ordnung", "regeln", "recht", "pflicht", "arbeit", "last", "lasten", "geld", "taler"];
/** talk-only terms watched every month (no AI needed): none of these exists in the simulation */
const WATCH: { term: string; re: RegExp }[] = [
  ["Bürgermeister", "bürgermeister"], ["Schultheiß", "schulthei(ß|ss)"], ["Vorsteher (Orts-/Dorfvorsteher)", "(orts|dorf|gemeinde)?vorsteher"], ["Ältestenrat", "ältestenrat|rat der ältesten"],
  ["Gemeinderat", "gemeinderat"], ["Zunft / Gilde", "zunft|zünfte|gilde"], ["Bürgerwehr", "bürgerwehr|dorfwache"], ["Zins", "zins"], ["Zoll", "zoll(?!stock)"], ["Zehnt", "zehnt"], ["Markttag", "markttag"],
  ["Hebamme", "hebamme"], ["Bader", "bader(?!e)"], ["Apotheke", "apothek"], ["Bibliothek", "bibliothek"], ["Kloster", "kloster|klöster"], ["Spital / Armenhaus", "spital|armenhaus"], ["Brauerei", "brauerei"],
  ["Schreiber", "schreiber"], ["Schöffe", "schöffe"], ["Kerker", "kerker"], ["Frondienst", "fron(dienst|arbeit)?\\b"], ["Dorfordnung", "dorfordnung"], ["Allmende", "allmende"],
["Meisterbrief", "meisterbrief"], ["Arbeitspflicht", "arbeitspflicht|pflichtarbeit|zur arbeit verpflicht"],
].map(([term, re]) => ({ term: term!, re: new RegExp(`(?<![a-zäöüß])(${re})`, "i") }));

/** compact monthly snapshot */
export interface Snap {
  T: number; day: number; chron: number;
  ids: string[];                         // living agent ids
  job: Record<string, string>;           // id → job
  appr: Record<string, string>;          // id → apprenticeship job
  masters: Record<string, string>;       // job → master id
  chronist?: string;
  births: number; deaths: number;
  rules: Record<string, number | boolean | string>;
  projects: string[]; built: string[];
  bld: Record<string, string>;           // building id → "kind:name"
  places: string[]; cleared: string[]; fields: number; known: number;
  laws: string[]; conv: Record<string, number>; hyps: string[];
  skeptiker: number; hueter: number;
  goods: Record<string, number>; tool: number; hardened: boolean; pit: boolean;
  houseWork: Record<string, number>;
  seele?: { balance: number; licht: number; mitte: number; schatten: number };
  treasury: number; wealth: number; food: number; mood: number; faith: number; tension: number; feuds: number;
  counters: Record<string, number>;
}
type AccEntry = { id: number; kind: string; text: string; day: number; year: number };
export interface BerichtSave { snap?: Snap; everJobs: string[]; everPlaces: string[]; n: number; last?: string; acc?: AccEntry[]; seen?: number } // [Jahresbericht] acc: chronicle collected over the year (the live chronicle keeps only 600)

interface Item extends BerichtItem { prio?: number; short?: string; crisis?: boolean; council?: boolean }

const pad2 = (n: number) => String(n).padStart(2, "0");
const sgn = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const r2 = (n: number) => Math.round(n * 100) / 100;
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export class Monatsbericht {
  /** set by main.ts: directory for the report files (undefined: reports stay in memory, e.g. offline tests) */
  dir?: string;
  /** set by main.ts: dialogue log of the AI layer */
  dialogLog?: string;
  state: BerichtSave = { everJobs: [], everPlaces: [], n: 0 };
  /** reports produced in this process (also kept when no dir is set) */
  produced: Bericht[] = [];
  /** raw text of the last LLM answer (debugging) */
  lastRaw?: string;

  constructor(private s: Sim) {}

  save(): BerichtSave { return this.state; }
  load(d?: Partial<BerichtSave>) {
    this.state = { everJobs: d?.everJobs ?? [], everPlaces: d?.everPlaces ?? [], n: d?.n ?? 0, ...(d?.snap ? { snap: d.snap } : {}), ...(d?.last ? { last: d.last } : {}), acc: d?.acc ?? [], ...(d?.seen !== undefined ? { seen: d.seen } : {}) };
  }

  private monthAbs(day = this.s.dayAbs()) { return Math.floor(day / MONTH_DAYS); }
  private yearAbs(day = this.s.dayAbs()) { return Math.floor(day / DAYS_PER_YEAR); } // [Jahresbericht]
  /** [Jahresbericht] copy new chronicle entries into the yearly buffer */
  private collect() {
    const from = this.state.seen ?? this.state.snap?.chron ?? 0;
    const acc = (this.state.acc ??= []);
    for (const e of this.s.chronicle) if (e.id >= from && !acc.some((x) => x.id === e.id)) acc.push({ id: e.id, kind: e.kind, text: e.text, day: e.day, year: e.year });
    if (acc.length > 5000) acc.splice(0, acc.length - 5000);
    this.state.seen = this.s.nextChron;
  }

  /** first start (no snapshot yet): baseline "Rückblick" report + snapshot. Called from main.ts after load and from daily(). */
  start() {
    if (this.state.snap) return;
    const snap = this.snapshot();
    const rep = this.rueckblick(snap);
    this.state.snap = snap;
    for (const j of Object.values(snap.job)) if (!this.state.everJobs.includes(j)) this.state.everJobs.push(j);
    for (const p of snap.places) if (!this.state.everPlaces.includes(p)) this.state.everPlaces.push(p);
    this.publish(rep);
  }

  /** once per village day (sim.daily): at a month boundary write the report of the month that just ended */
  daily() {
    if (!this.state.snap) { this.start(); return; }
    this.collect(); // [Jahresbericht]
    const prev = this.state.snap;
    if (this.yearAbs() === this.yearAbs(prev.day)) return; // owner's wish 2026-12-21: only yearly reports
    const snap = this.snapshot();
    const rep = this.monthReport(prev, snap);
    this.state.snap = snap;
    this.state.acc = [];
    this.publish(rep);
  }

  // ------------------------------------------------------------ snapshot
  snapshot(): Snap {
    const s = this.s, S = s as any;
    const living = s.living();
    const st = s.stats();
    const job: Record<string, string> = {}, appr: Record<string, string> = {};
    for (const a of living) { job[a.info.id] = a.info.job; const ap = a.life?.apprentice; if (ap) appr[a.info.id] = ap.job; }
    const conv: Record<string, number> = {};
    for (const h of HYPS) { const n = living.filter((a) => convinced(a.ideas[h.id])).length; if (n) conv[h.id] = n; }
    const dr = S.drama, land = S.land, sm = S.smithy, fig = S.figures;
    const houseWork: Record<string, number> = {};
    for (const [k, v] of Object.entries(S.houses?.cnt ?? {})) if (k.startsWith("done:")) houseWork[k.slice(5)] = Math.round(v as number);
    const sv = st.seelen;
    const lc = S.life?.counters ?? {}, dc = dr?.stats ?? {}, fc = fig?.counters ?? {}, ls = land?.stats ?? {}, ss = sm?.stats ?? {};
    const pick = (o: Record<string, number>, pre: string, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [pre + k, Math.round(o[k]!)]));
    return {
      T: Math.floor(s.T), day: s.dayAbs(), chron: s.nextChron,
      ids: living.map((a) => a.info.id), job, appr,
      masters: { ...(S.life?.masters ?? {}) },
      ...(S.chronik?.chronistId ? { chronist: S.chronik.chronistId as string } : {}),
      births: s.births, deaths: s.deaths,
      rules: {
        tax: dr?.rules?.tax ?? 0, strangers: dr?.rules?.strangers ?? true, poorRelief: dr?.rules?.poorRelief ?? false, refuseTax: dr?.rules?.refuseTax ?? false,
        gewissensfreiheit: fig?.gewissensfreiheit ?? false, ration: land?.ration ?? 0,
      },
      projects: (dr?.rules?.projects ?? []).map((p: { id: string }) => p.id), built: [...(dr?.rules?.built ?? [])],
      bld: Object.fromEntries(s.buildings.map((b) => [b.id, `${b.kind}:${b.name}`])),
      places: (land?.places ?? []).filter((p: any) => p.found !== undefined).map((p: any) => p.name as string),
      cleared: (land?.places ?? []).filter((p: any) => p.cleared).map((p: any) => p.name as string),
      fields: st.land?.fields ?? 0, known: st.land?.known ?? 0,
      laws: [...s.know.knownLaws()], conv, hyps: (fig?.hyps ?? []).map((h: { id: string }) => h.id),
      skeptiker: st.skeptiker ?? 0, hueter: st.hueter ?? 0,
      goods: { ...(st.smithy?.goods ?? {}) }, tool: st.smithy?.avgTool ?? 0, hardened: !!st.smithy?.hardened, pit: !!sm?.pitOpen,
      houseWork,
      ...(sv ? { seele: { balance: sv.balance, licht: sv.counts.licht, mitte: sv.counts.mitte, schatten: sv.counts.schatten } } : {}),
      treasury: Math.round(s.treasury), wealth: st.wealth, food: Math.round(s.food), mood: st.avgMood, faith: st.avgFaith,
      tension: st.village?.tension ?? 0, feuds: st.village?.feuds ?? 0,
      counters: {
        ...pick(dc, "d.", ["councils", "courts", "fights", "thefts", "thefts_caught", "reconciliations", "banished", "fires", "floods", "wolf_attacks", "new_priests", "projects", "departs"]),
        ...pick(lc, "l.", ["festivals", "weddingFeasts", "houseBuilt", "houseBought", "apprenticeships", "goalsDone", "arrivedPeople", "departedPeople", "spenden", "almosen"]),
        ...pick(fc, "f.", ["disputationen", "widerlegt", "amulette", "erfunden_falsch", "erfunden_wahr", "prognosen", "kornkauf_ja", "versuche_mitgezaehlt"]),
        ...pick(ls, "x.", ["grainOrders", "clearings", "fieldsCleared", "trips"]),
        ...pick(ss, "s.", ["tools", "spears", "repairs", "burns", "nails", "accidents", "meilerFires"]),
      },
    };
  }

  // ------------------------------------------------------------ helpers
  private ag(id?: string): Agent | undefined { return id ? this.s.agents.get(id) : undefined; }
  private nm(id?: string) { return this.ag(id)?.info.name ?? "jemand"; }
  private jn(job: string, a?: Agent) { return a ? jobDe(job, a.info.sex) : (JOB_DE[job] ?? job); }
  private hypText(id: string) { const h = HYP.get(id) as any; return h?.short ?? h?.text ?? id; }
  private chronSince(from: number) { // [Jahresbericht] yearly buffer + live chronicle, by id
    const m = new Map<number, { id: number; kind: string; text: string; day: number; year: number }>();
    for (const e of this.state.acc ?? []) if (e.id >= from) m.set(e.id, e);
    for (const e of this.s.chronicle) if (e.id >= from) m.set(e.id, e);
    return [...m.values()].sort((a, b) => a.id - b.id) as any[];
  }
  private dateLabel(d0: number, d1: number) {
    const y0 = Math.floor(d0 / DAYS_PER_YEAR) + 1, y1 = Math.floor(d1 / DAYS_PER_YEAR) + 1;
    const dd = (d: number) => (d % DAYS_PER_YEAR) + 1;
    return y0 === y1 ? `Jahr ${y0}, Tag ${dd(d0)}–${dd(d1)}` : `Jahr ${y0} Tag ${dd(d0)} – Jahr ${y1} Tag ${dd(d1)}`;
  }
  private moodDe(m: number) { return m > 0.6 ? "ausgelassen" : m > 0.45 ? "zufrieden" : m > 0.3 ? "durchwachsen" : m > 0.15 ? "gedrückt" : "düster"; }

  // ------------------------------------------------------------ monthly diff
  monthReport(p0: Snap, c0: Snap): Bericht {
    let p = p0, c = c0;
    const s = this.s;
    const year = this.yearAbs(p.day) + 1, month = 0; // [Jahresbericht]
    const partial = p.day % DAYS_PER_YEAR !== 0;
    const sec: Record<string, Item[]> = { aemter: [], rat: [], bauten: [], wissen: [], wirtschaft: [], volk: [], seelen: [], besonderes: [] };
    const chron = this.chronSince(p.chron);
    // Raffael (Pilger) and Bartimäus (Wanderhändler) come and go: reported under "Seelen", not as jobs/population
    const SEELE_JOBS = ["pilgrim", "peddler"];
    const seeleIds = new Set([...Object.entries(p.job), ...Object.entries(c.job)].filter(([, j]) => SEELE_JOBS.includes(j)).map(([id]) => id));
    const travel: string[] = [];
    for (const id of seeleIds) {
      const was = p.ids.includes(id), is = c.ids.includes(id);
      if (was !== is) travel.push(`${this.nm(id)} (${this.jn(p.job[id] ?? c.job[id] ?? "", this.ag(id))}) ${is ? "ist zurückgekehrt" : "ist fortgezogen"}`);
    }
    p = { ...p, ids: p.ids.filter((id) => !seeleIds.has(id)), job: Object.fromEntries(Object.entries(p.job).filter(([id]) => !seeleIds.has(id))) };
    c = { ...c, ids: c.ids.filter((id) => !seeleIds.has(id)), job: Object.fromEntries(Object.entries(c.job).filter(([id]) => !seeleIds.has(id))) };

    // --- Bevölkerung
    const prevIds = new Set(p.ids), curIds = new Set(c.ids);
    const born: Agent[] = [], came: Agent[] = [], died: Agent[] = [], left: Agent[] = [];
    for (const id of c.ids) if (!prevIds.has(id)) { const a = this.ag(id)!; (a.birthAbs >= p.T - 1 ? born : came).push(a); }
    for (const id of p.ids) if (!curIds.has(id)) { const a = this.ag(id); if (!a) continue; (/weggezogen|verbannt|weitergezogen|fort/.test(a.cause ?? "") ? left : died).push(a); }
    const names = (l: Agent[], n = 6) => l.slice(0, n).map((a) => a.info.name).join(", ") + (l.length > n ? ` und ${l.length - n} weitere` : "");
    sec.volk!.push({ text: `Einwohner: ${c0.ids.length} (${sgn(c.ids.length - p.ids.length)})`, tag: "info" });
    if (born.length) sec.volk!.push({ text: `${born.length === 1 ? "Geboren" : `${born.length} Geburten`}: ${names(born)}`, tag: "plus" });
    if (came.length) sec.volk!.push({ text: `Zugezogen: ${came.map((a) => `${a.info.name} (${this.jn(a.info.job, a)})`).slice(0, 6).join(", ")}${came.length > 6 ? " …" : ""}`, tag: "plus", prio: 2, short: came.length === 1 ? `${came[0]!.info.name} zog zu` : `${came.length} Neue zogen zu` });
    if (died.length) sec.volk!.push({ text: `Gestorben: ${died.slice(0, 8).map((a) => `${a.info.name} (${Math.floor(s.age(a))} J., ${a.cause ?? "?"})`).join(", ")}`, tag: "minus" });
    if (left.length) sec.volk!.push({ text: `Fortgegangen: ${left.map((a) => `${a.info.name} (${a.cause})`).join(", ")}`, tag: "minus", prio: 2, short: left.length === 1 ? `${left[0]!.info.name} verließ das Dorf` : `${left.length} verließen das Dorf` });
    const marriages = chron.filter((e) => e.text.startsWith("Hochzeit!")).length;
    if (marriages) sec.volk!.push({ text: `${marriages === 1 ? "Eine Hochzeit" : `${marriages} Hochzeiten`}`, tag: "plus" });

    // --- Berufe & Ämter
    const cnt = (m: Record<string, string>) => { const o: Record<string, number> = {}; for (const j of Object.values(m)) o[j] = (o[j] ?? 0) + 1; return o; };
    const pj = cnt(p.job), cj = cnt(c.job);
    for (const j of Object.keys(cj)) {
      if (pj[j]) continue;
      const holders = Object.entries(c.job).filter(([, x]) => x === j).map(([id]) => this.ag(id)!);
      const first = !this.state.everJobs.includes(j);
      sec.aemter!.push({ text: `${first ? "Neuer Beruf im Dorf" : "Wieder besetzt"}: **${this.jn(j)}** – ${holders.map((a) => a.info.name).join(", ")}${first ? " (zum ersten Mal überhaupt)" : ""}`, tag: "neu", prio: first ? 5 : 3, short: `${first ? "erstmals" : "wieder"} ${this.jn(j)} im Dorf (${holders.map((a) => a.info.name).join(", ")})` });
      if (!this.state.everJobs.includes(j)) this.state.everJobs.push(j);
    }
    for (const j of Object.keys(pj)) if (!cj[j] && j !== "child") sec.aemter!.push({ text: `Kein ${this.jn(j)} mehr im Dorf (zuletzt ${Object.entries(p.job).filter(([, x]) => x === j).map(([id]) => this.nm(id)).join(", ")})`, tag: "weg", prio: 3, short: `das Dorf hat keinen ${this.jn(j)} mehr` });
    // office holders changed
    for (const j of OFFICE_JOBS) {
      if (!pj[j] || !cj[j]) continue;
      const ph = Object.entries(p.job).filter(([, x]) => x === j).map(([id]) => id), ch = Object.entries(c.job).filter(([, x]) => x === j).map(([id]) => id);
      const nw = ch.filter((id) => !ph.includes(id));
      if (nw.length && ph.length === 1 && ch.length === 1) sec.aemter!.push({ text: `Neu im Amt: ${this.nm(nw[0])} ist ${this.jn(j, this.ag(nw[0]))} (vorher ${this.nm(ph[0])})`, tag: "neu", prio: 3, short: `${this.nm(nw[0])} ist neu ${this.jn(j, this.ag(nw[0]))}` });
    }
    // job changes of adults (not child→job, not → elder)
    const changes: string[] = [], grown: string[] = [];
    for (const [id, j] of Object.entries(c.job)) {
      const o = p.job[id];
      if (!o || o === j || j === "elder" || j === "child") continue;
      const a = this.ag(id)!;
      if (o === "child") grown.push(`${a.info.name} (${this.jn(j, a)})`);
      else changes.push(`${a.info.name}: ${this.jn(o, a)} → ${this.jn(j, a)}`);
    }
    if (changes.length) sec.aemter!.push({ text: `Berufswechsel: ${changes.slice(0, 8).join("; ")}${changes.length > 8 ? " …" : ""}`, tag: "info", prio: 1 });
    if (grown.length) sec.aemter!.push({ text: `Ins Berufsleben gestartet: ${grown.slice(0, 8).join(", ")}${grown.length > 8 ? " …" : ""}`, tag: "info" });
    const retired = Object.entries(c.job).filter(([id, j]) => j === "elder" && p.job[id] && p.job[id] !== "elder").map(([id]) => this.nm(id));
    if (retired.length) sec.aemter!.push({ text: `Aufs Altenteil: ${retired.join(", ")}`, tag: "info" });
    const newAppr = Object.entries(c.appr).filter(([id, j]) => p.appr[id] !== j).map(([id, j]) => `${this.nm(id)} (${this.jn(j, this.ag(id))})`);
    if (newAppr.length) sec.aemter!.push({ text: `Neue Lehre begonnen: ${newAppr.join(", ")}`, tag: "neu", prio: 2, short: `${newAppr.length === 1 ? "eine neue Lehre" : `${newAppr.length} neue Lehren`} begann${newAppr.length === 1 ? "" : "en"}` });
    const doneAppr = Object.entries(p.appr).filter(([id, j]) => !c.appr[id] && c.job[id] === j).map(([id, j]) => `${this.nm(id)} (${this.jn(j, this.ag(id))})`);
    if (doneAppr.length) sec.aemter!.push({ text: `Lehre abgeschlossen: ${doneAppr.join(", ")}`, tag: "plus" });
    for (const [j, id] of Object.entries(c.masters)) if (p.masters[j] !== id) {
      const a = this.ag(id); const t = MASTER_DE[j as keyof typeof MASTER_DE]?.[a?.info.sex === "f" ? 1 : 0] ?? "Meister";
      sec.aemter!.push({ text: `Meistertitel: ${this.nm(id)} ist jetzt ${t}${p.masters[j] ? ` (vorher ${this.nm(p.masters[j])})` : ""}`, tag: "neu", prio: 2, short: `${this.nm(id)} wurde ${t}` });
    }
    if (c.chronist && c.chronist !== p.chronist) sec.aemter!.push({ text: `Neuer Chronist der Dorfzeitung: ${this.nm(c.chronist)}`, tag: "neu", prio: 2 });
    // council spokespeople of the month (from the Dorfrat chronicle entries)
    const spk = new Map<string, number>();
    for (const e of chron) { const m = e.text.match(/Dafür warb vor allem ([^,]+), dagegen ([^.]+)\.|Angeführt von ([^.]+)\./); if (m) for (const n of [m[1], m[2], m[3]]) if (n) spk.set(n.trim(), (spk.get(n.trim()) ?? 0) + 1); }
    const topSpk = [...spk.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (topSpk.length) sec.aemter!.push({ text: `Wortführer im Dorfrat: ${topSpk.map(([n, k]) => `${n} (${k}×)`).join(", ")}`, tag: "info" });

    // --- Beschlüsse & Regeln
    for (const e of chron) {
      const m = e.text.match(/^Dorfrat: „(.+?)“ – (angenommen|abgelehnt) mit (\d+):(\d+)\./);
      if (m) sec.rat!.push({ text: `Tag ${e.day}: „${m[1]}“ – **${m[2]}** (${m[3]}:${m[4]})`, tag: m[2] === "angenommen" ? "plus" : "minus", prio: m[2] === "angenommen" ? 2 : 1, short: `der Dorfrat stimmte zu: „${m[1]!.length > 90 ? m[1]!.slice(0, 88) + "…" : m[1]}“`, council: true });
    }
    const rr = (k: string) => c.rules[k] !== p.rules[k];
    if (rr("tax")) sec.rat!.push({ text: `Abgabe an die Gemeinschaftskasse: ${Math.round(Number(p.rules.tax) * 1000) / 10} % → **${Math.round(Number(c.rules.tax) * 1000) / 10} %**`, tag: "info", prio: 3 });
    if (rr("strangers")) sec.rat!.push({ text: c.rules.strangers ? "Regel: Fremde dürfen wieder ins Dorf." : "Regel: **Fremde werden abgewiesen.**", tag: "neu", prio: 4, short: c.rules.strangers ? "Fremde sind wieder willkommen" : "Fremde werden nun abgewiesen" });
    if (rr("poorRelief")) sec.rat!.push({ text: c.rules.poorRelief ? "Regel: **Armenhilfe** aus der Gemeinschaftskasse eingeführt." : "Regel: Armenhilfe abgeschafft.", tag: c.rules.poorRelief ? "neu" : "weg", prio: 4, short: c.rules.poorRelief ? "es gibt jetzt Armenhilfe" : "die Armenhilfe wurde abgeschafft" });
    if (rr("refuseTax")) sec.rat!.push({ text: c.rules.refuseTax ? "Regel: Das Dorf **verweigert dem Landesherrn die Steuer**." : "Regel: Das Dorf zahlt dem Landesherrn wieder Steuern.", tag: "neu", prio: 4 });
    if (rr("gewissensfreiheit")) sec.rat!.push({ text: c.rules.gewissensfreiheit ? "Regel: **Gewissensfreiheit** beschlossen." : "Regel: Gewissensfreiheit aufgehoben.", tag: c.rules.gewissensfreiheit ? "neu" : "weg", prio: 4, short: c.rules.gewissensfreiheit ? "die Gewissensfreiheit wurde beschlossen" : "die Gewissensfreiheit wurde aufgehoben" });
    if (rr("ration")) sec.rat!.push({ text: Number(c.rules.ration) > 0 ? `Essen wird **rationiert** (Stufe ${c.rules.ration}).` : "Die Rationierung ist aufgehoben.", tag: Number(c.rules.ration) > 0 ? "minus" : "plus", prio: 3 });
    const dCount = (k: string) => (c.counters[k] ?? 0) - (p.counters[k] ?? 0);
    const court = dCount("d.courts"), ban = dCount("d.banished");
    if (court || ban) sec.rat!.push({ text: `Dorfgericht: ${pl(court, "Verfahren", "Verfahren")}${ban ? `, ${pl(ban, "Verbannung", "Verbannungen")}` : ""}; ${pl(dCount("d.fights"), "Handgreiflichkeit", "Handgreiflichkeiten")}, ${pl(dCount("d.thefts"), "Diebstahl", "Diebstähle")} (${dCount("d.thefts_caught")} aufgeklärt), ${pl(dCount("d.reconciliations"), "Versöhnung", "Versöhnungen")}`, tag: "info" });

    // --- Bauten & Orte
    for (const [id, kn] of Object.entries(c.bld)) if (!p.bld[id]) {
      const [kind, name] = [kn.slice(0, kn.indexOf(":")), kn.slice(kn.indexOf(":") + 1)];
      sec.bauten!.push({ text: `Neu gebaut: **${name}**${kind === "house" ? "" : ` (${kind})`}`, tag: "neu", prio: kind === "house" ? 2 : 4, short: `${name} wurde gebaut` });
    }
    for (const [id, kn] of Object.entries(p.bld)) if (!c.bld[id]) sec.bauten!.push({ text: `Verschwunden: ${kn.slice(kn.indexOf(":") + 1)}`, tag: "weg", prio: 2 });
    for (const pr of c.projects) if (!p.projects.includes(pr)) sec.bauten!.push({ text: `Gemeinschaftsbau begonnen: ${PROJECT_DE[pr] ?? pr}`, tag: "neu", prio: 3, short: `der Bau ${PROJECT_DE[pr] ?? pr} begann` });
    for (const b of c.built) if (!p.built.includes(b)) sec.bauten!.push({ text: `Gemeinschaftsbau fertig: **${PROJECT_DE[b] ?? b}**`, tag: "neu", prio: 4, short: `${PROJECT_DE[b] ?? b} ist fertig` });
    if (c.pit && !p.pit) sec.bauten!.push({ text: "Die Erzgrube ist geöffnet.", tag: "neu", prio: 3 });
    const S = s as any;
    for (const name of c.places) if (!p.places.includes(name)) {
      const pl = (S.land?.places ?? []).find((x: any) => x.name === name);
      sec.bauten!.push({ text: `Entdeckt: **${name}** (${PLACE_KIND_DE[pl?.kind] ?? pl?.kind ?? "Ort"})${pl?.by ? `, gefunden von ${pl.by}` : ""}`, tag: "neu", prio: 3, short: `${pl?.by ?? "jemand"} entdeckte ${name}` });
      if (!this.state.everPlaces.includes(name)) this.state.everPlaces.push(name);
    }
    for (const name of c.cleared) if (!p.cleared.includes(name)) sec.bauten!.push({ text: `Gerodet und urbar gemacht: ${name}`, tag: "neu", prio: 3, short: `${name} wurde gerodet` });
    if (c.fields !== p.fields) sec.bauten!.push({ text: `Ackerfläche: ${p.fields} → ${c.fields} Felder`, tag: c.fields > p.fields ? "plus" : "minus" });
    if (c.known - p.known >= 0.005) sec.bauten!.push({ text: `Erkundetes Land: ${Math.round(p.known * 100)} % → ${Math.round(c.known * 100)} %`, tag: "plus" });
    const hw = Object.keys(c.houseWork).map((k) => [k, (c.houseWork[k] ?? 0) - (p.houseWork[k] ?? 0)] as const).filter(([, n]) => n > 0);
    if (hw.length) sec.bauten!.push({ text: `An den Häusern: ${hw.map(([k, n]) => `${n} ${HOUSE_WORK_DE[k] ?? k}`).join(", ")}`, tag: "info" });

    // --- Wissen & Aberglaube
    for (const id of c.laws) if (!p.laws.includes(id)) sec.wissen!.push({ text: `Neu erkannt (wahr): **${this.hypText(id)}**`, tag: "neu", prio: 4, short: `man weiß jetzt: ${this.hypText(id)}` });
    for (const id of p.laws) if (!c.laws.includes(id)) sec.wissen!.push({ text: `Vergessen: ${this.hypText(id)} – niemand ist mehr überzeugt`, tag: "weg", prio: 2 });
    for (const id of c.hyps) if (!p.hyps.includes(id)) sec.wissen!.push({ text: `Neue Lehre der Sterndeuterin: „${this.hypText(id)}“ (${HYP.get(id)?.truth ? "stimmt tatsächlich" : "stimmt nicht"})`, tag: "neu", prio: 3 });
    for (const h of HYPS) {
      if (h.truth) continue;
      const a = p.conv[h.id] ?? 0, b = c.conv[h.id] ?? 0;
      if (a < 3 && b >= 3) sec.wissen!.push({ text: `Aberglaube breitet sich aus: „${this.hypText(h.id)}“ (${b} überzeugt)`, tag: "minus", prio: 2, short: `neuer Aberglaube: ${this.hypText(h.id)}` });
      else if (a >= 3 && b < 2) sec.wissen!.push({ text: `Aberglaube aufgegeben: „${this.hypText(h.id)}“ (${a} → ${b})`, tag: "plus", prio: 2, short: `man glaubt nicht mehr, ${this.hypText(h.id)}` });
    }
    const ver = chron.filter((e) => e.kind === "discovery" && /zeigen, ob|Versuch/.test(e.text)).length;
    if (ver) sec.wissen!.push({ text: `${ver} Versuch${ver > 1 ? "e" : ""} vor Zeugen`, tag: "info" });
    if (c.skeptiker !== p.skeptiker || c.hueter !== p.hueter) sec.wissen!.push({ text: `Lager: ${c.skeptiker} Skeptiker (${sgn(c.skeptiker - p.skeptiker)}), ${c.hueter} Hüter des alten Wissens (${sgn(c.hueter - p.hueter)})`, tag: "info" });

    // --- Wirtschaft
    const w = sec.wirtschaft!;
    w.push({ text: `Gemeinschaftskasse: ${c.treasury} Taler (${sgn(c.treasury - p.treasury)}); Taler der Leute: ${c.wealth} (${sgn(c.wealth - p.wealth)})`, tag: "info" });
    const days = Math.round(c.food / Math.max(1, c.ids.length * 1.8));
    w.push({ text: `Vorräte: ${c.food} (${sgn(c.food - p.food)}), reichen etwa ${days} Tage`, tag: c.food >= p.food ? "plus" : "minus" });
    const tools = dCount("s.tools"), spears = dCount("s.spears");
    if (tools || spears || dCount("s.repairs")) w.push({ text: `Schmiede: ${tools} neue Werkzeuge, ${spears} Spieße, ${dCount("s.repairs")} Reparaturen; Werkzeuggüte im Schnitt ${Math.round(c.tool * 100)} % (${sgn(Math.round((c.tool - p.tool) * 100))})${c.hardened && !p.hardened ? "; **erstmals gehärteter Stahl**" : ""}`, tag: "info" });
    const gch = Object.keys(c.goods).filter((k) => Math.abs((c.goods[k] ?? 0) - (p.goods[k] ?? 0)) >= 5);
    if (gch.length) w.push({ text: `Lager der Schmiede: ${gch.map((k) => `${GOOD_DE[k] ?? k} ${c.goods[k]} (${sgn((c.goods[k] ?? 0) - (p.goods[k] ?? 0))})`).join(", ")}`, tag: "info" });
    const grain = dCount("x.grainOrders");
    if (grain) w.push({ text: `${grain}× Korn von auswärts gekauft`, tag: "minus", prio: 2 });
    const fest = dCount("l.festivals");
    if (fest) w.push({ text: `${fest} Dorffest${fest > 1 ? "e" : ""} gefeiert`, tag: "plus" });

    // --- Seelen
    if (travel.length) sec.seelen!.push({ text: `Unterwegs: ${travel.join("; ")}`, tag: "info" });
    try { sec.seelen!.push(...(s.wesen?.berichtItems(p.day, c.day - 1) ?? [])); } catch (e) { console.error("[bericht] wesen", e); } // [Wesen] altar, miracles, oracle words
    try { sec.volk!.push(...(s.gilden?.berichtItems(p.day, c.day - 1) ?? [])); } catch (e) { console.error("[bericht] gilden", e); } // [Gilden] guilds, Kollegium, thefts
    try { for (const [k, items] of Object.entries(s.entw?.berichtItems(p.day, c.day - 1) ?? {})) (sec[k] ??= []).push(...items); } catch (e) { console.error("[bericht] entw", e); }
    try { for (const [k, items] of Object.entries(s.geld?.berichtItems(p.day, c.day - 1) ?? {})) (sec[k] ??= []).push(...items); } catch (e) { console.error("[bericht] geld", e); } // [Geld] Kasse, Zins, Feste, Unterhalt, Verbrauchsgüter // [Entwicklung] Zeitalter, Großprojekte, Handel & Zoll, Lehrlinge, Stadt
    if (c.seele) {
      const b0 = p.seele?.balance ?? 0, b1 = c.seele.balance;
      const dir = b1 - b0 > 0.03 ? "neigt sich zum Licht" : b1 - b0 < -0.03 ? "neigt sich zum Schatten" : "bleibt beinahe ruhig";
      sec.seelen!.push({ text: `Seelenwaage: ${r2(b0)} → **${r2(b1)}** – die Waage ${dir}`, tag: b1 >= b0 ? "plus" : "minus", prio: Math.abs(b1 - b0) > 0.08 ? 3 : 0, short: `die Seelenwaage ${dir}` });
      sec.seelen!.push({ text: `Licht ${c.seele.licht} (${sgn(c.seele.licht - (p.seele?.licht ?? 0))}), Mitte ${c.seele.mitte}, Schatten ${c.seele.schatten} (${sgn(c.seele.schatten - (p.seele?.schatten ?? 0))})`, tag: "info" });
    }
    sec.seelen!.push({ text: `Stimmung: ${this.moodDe(c.mood)} (${r2(c.mood)}, ${sgn(r2(c.mood - p.mood))}); Spannung im Dorf ${r2(c.tension)}; offene Fehden ${c.feuds}`, tag: "info" });

    // --- Besonderes (notable chronicle entries)
    const CRISIS = /^(Missernte|Feuer|Wölfe im Wald|Seuche|Hochwasser|Ein Wolf hat)|verbannt/;
    sec.besonderes = this.notable(chron).map((t): Item => {
      const body = t.replace(/^Tag \d+: /, "");
      return CRISIS.test(body) ? { text: t, tag: "minus", prio: 3, short: body.replace(/^(\p{L}+)! /u, "$1: ").split(/[!.]/)[0]!, crisis: true } : { text: t, tag: "info" };
    });

    const sections = this.sections(sec);
    const toDay = c.day - 1;
    const pop = c0.ids.length;
    const all = Object.values(sec).flat().filter((i) => (i.prio ?? 0) >= 2 && i.short).sort((a, b) => (b.prio ?? 0) - (a.prio ?? 0));
    const highlights = all.filter((i, k) => !i.crisis && !(i.council && all.slice(0, k).some((x) => x.council || (x.prio ?? 0) >= 4 && sec.rat!.includes(x)))).slice(0, 5).map((i) => i.short!), crises = all.filter((i) => i.crisis).slice(0, 2).map((i) => i.short!);
    const intro = [
      `Am Ende des ${year}. Jahres${partial ? ` (berichtet ab Tag ${(p.day % DAYS_PER_YEAR) + 1})` : ""} zählte das Dorf ${pop} Menschen (${sgn(c.ids.length - p.ids.length)}).`,
      highlights.length ? `Neu in diesem Jahr: ${highlights.join("; ")}.` : "Große Neuerungen gab es in diesem Jahr nicht.",
      crises.length ? `Schwere Stunden: ${crises.join("; ")}.` : "",
      `Die Vorräte reichen für etwa ${days} Tage, die Stimmung ist ${this.moodDe(c.mood)}.`,
    ].filter(Boolean).join(" ");
    return {
      id: `${year}-jahr`, kind: "jahr", title: `Jahresbericht, Jahr ${year}`,
      year, month: 12, monthName: "", fromDay: p.day, toDay, dateLabel: this.dateLabel(p.day, toDay),
      intro, introAi: false, sections,
      facts: [
        { label: "Einwohner", value: `${pop} (${sgn(c.ids.length - p.ids.length)})` },
        { label: "Geburten / Todesfälle", value: `${c.births - p.births} / ${c.deaths - p.deaths}` },
        { label: "Zuzüge / Wegzüge", value: `${came.length} / ${left.length}` },
        { label: "Vorräte", value: `${c.food} (≈ ${days} Tage)` },
        { label: "Gemeinschaftskasse", value: `${c.treasury} Taler` },
        { label: "Stimmung", value: this.moodDe(c.mood) },
        ...(c.seele ? [{ label: "Seelenwaage", value: `${r2(c.seele.balance)}` }] : []),
      ],
      gerede: { status: "aus", items: [], counts: [], dialogues: 0 },
      created: Date.now(),
    };
  }

  /** "Besonderes": a few notable chronicle entries of the period, by importance of kind/keywords, no near-duplicates */
  notable(chron: { kind: string; text: string; day: number; year: number }[], n = 6): string[] {
    const ROUTINE = /^(Volles Haus|Sonntagsgottesdienst|Dorfrat:|Dorfgericht unter|Es spricht sich herum|Es hat sich herumgesprochen)|ist dieser Tage|sucht in der Kirche|ertränkt im Gasthaus|ist schon im Dorf|erkundet die Gegend|sind gute Freunde|wirkt seit Tagen/;
    const BIG = /Feuer|brennt|Wölfe|Wolf|Seuche|Hochwasser|Flut|Missernte|verbannt|Richtfest|neuer Pfarrer|neue Pfarrer|Steuereintreiber|vermisst|gefunden|Händlerzug|Wanderprediger|Pilger|Sterndeuterin|Gaukler|Philosoph|Rechenmeister|zum ersten Mal|erstmals|Meister|Lehre|gegründet|Brücke|Brunnen|Kornspeicher|Palisade|Rodung|Erzgrube|Meiler|Unfall|Diebstahl|gestohlen|Handgreiflichkeit|erschlagen|Wesen|Altar|Wunder|Mitternacht am|Kollegium|Witwenmacher|Diebesgilde|Nachtwache|Zeitalter|Stadtrecht|Bürgermeister|Karawane|Wandergelehrte|Geschafft:|Neues Wissen eröffnet|Schmuggel|Zins|Vogt|Pfändung|einquartiert|Privileg|Jahrmarkt|Kirmes|Erntefest|Schützenfest|Lichtermarkt|Gestiftet|verfällt|Krämerladen/; // [Geld] // [Entwicklung] // [Wesen] keywords; [Gilden] guild words
    const W: Record<string, number> = { event: 3, discovery: 2, festival: 2, arrival: 2, death: 2, birth: 0.5, conflict: 1, misc: 0.3, wesen: 3 /* [Wesen] */ };
    const scored = chron.filter((e) => !ROUTINE.test(e.text) && !/^(Der Frühling|Der Sommer|Der Herbst|Der Winter)/.test(e.text))
      .map((e, i) => ({ e, i, sc: (W[e.kind] ?? 0.5) + (BIG.test(e.text) ? 2 : 0) + Math.min(1, e.text.length / 200) }));
    scored.sort((a, b) => b.sc - a.sc);
    const seen = new Set<string>(), out: { i: number; t: string }[] = [];
    for (const x of scored) {
      const sig = x.e.text.replace(/[A-ZÄÖÜ][a-zäöüß]+ [A-ZÄÖÜ][a-zäöüß]+/g, "X").split(/\s+/).slice(0, 3).join(" ");
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push({ i: x.i, t: `Tag ${x.e.day}: ${x.e.text.length > 260 ? x.e.text.slice(0, 257) + "…" : x.e.text}` });
      if (out.length >= n) break;
    }
    return out.sort((a, b) => a.i - b.i).map((x) => x.t);
  }

  private sections(sec: Record<string, Item[]>): BerichtSection[] {
    const T: [string, string][] = [["aemter", "Neue Berufe & Ämter"], ["rat", "Beschlüsse & Regeln"], ["bauten", "Bauten & Orte"], ["wissen", "Wissen & Aberglaube"],
      ["wirtschaft", "Wirtschaft"], ["volk", "Bevölkerung"], ["seelen", "Seelen & Stimmung"], ["besonderes", "Besonderes"]];
    return T.map(([key, title]) => ({ key, title, items: (sec[key] ?? []).map(({ text, tag }) => ({ text, ...(tag ? { tag } : {}) })) }));
  }

  // ------------------------------------------------------------ baseline (first deploy)
  rueckblick(c: Snap): Bericht {
    const s = this.s, S = s as any;
    const day = c.day, year = Math.floor(day / DAYS_PER_YEAR) + 1, month = Math.floor(day / MONTH_DAYS) % 12;
    const sec: Record<string, Item[]> = { aemter: [], rat: [], bauten: [], wissen: [], wirtschaft: [], volk: [], seelen: [], besonderes: [] };
    const living = s.living();
    // jobs and offices
    const byJob = new Map<string, Agent[]>();
    for (const a of living) { const l = byJob.get(a.info.job) ?? []; l.push(a); byJob.set(a.info.job, l); }
    const jobs = [...byJob.entries()].filter(([j]) => j !== "child").sort((a, b) => b[1].length - a[1].length);
    sec.aemter!.push({ text: `Berufe: ${jobs.map(([j, l]) => `${this.jn(j)} ${l.length}`).join(", ")}; dazu ${byJob.get("child")?.length ?? 0} Kinder`, tag: "info" });
    const off = OFFICE_JOBS.filter((j) => byJob.has(j)).map((j) => `${byJob.get(j)!.map((a) => `${a.info.name}`).join(", ")} (${this.jn(j, byJob.get(j)![0])})`);
    if (off.length) sec.aemter!.push({ text: `Ämter und besondere Rollen: ${off.join("; ")}`, tag: "info" });
    sec.aemter!.push({ text: "Woher die Rollen kommen: Nachtwächter, Heilerin, Jäger und Weber stehen als Berufe in der Simulation bereit – besetzt haben sie die Bewohner selbst, wenn das Dorf sie brauchte (Lehre beim Meister). Köhler und Bergleute kamen mit der Schmiede-Kette, Gaukler, Philosoph, Rechenmeister und Sterndeuterin als zugezogene Sonderfiguren.", tag: "info" });
    if (c.chronist) sec.aemter!.push({ text: `Chronist der Dorfzeitung „Der Dorfbote“: ${this.nm(c.chronist)}`, tag: "info" });
    const ms = Object.entries(c.masters).map(([j, id]) => `${this.nm(id)} (${MASTER_DE[j as keyof typeof MASTER_DE]?.[this.ag(id)?.info.sex === "f" ? 1 : 0] ?? "Meister"})`);
    if (ms.length) sec.aemter!.push({ text: `Meistertitel: ${ms.join(", ")}`, tag: "info" });
    const ap = Object.entries(c.appr).map(([id, j]) => `${this.nm(id)} (${this.jn(j, this.ag(id))})`);
    if (ap.length) sec.aemter!.push({ text: `In der Lehre: ${ap.join(", ")}`, tag: "info" });
    const pr = S.drama?.priest?.();
    if (pr) sec.aemter!.push({ text: `Den Vorsitz im Dorfgericht führt Pfarrer ${pr.info.name}. Ein Bürgermeister, Schultheiß oder Ortsvorsteher existiert in der Simulation **nicht** – der Dorfrat ist die Versammlung aller Erwachsenen.`, tag: "info" });
    // rules
    const R = c.rules;
    sec.rat!.push({ text: `Abgabe an die Gemeinschaftskasse: ${Math.round(Number(R.tax) * 1000) / 10} %; Fremde ${R.strangers ? "willkommen" : "werden abgewiesen"}; Armenhilfe ${R.poorRelief ? "ja" : "nein"}; Steuerverweigerung ${R.refuseTax ? "ja" : "nein"}; Gewissensfreiheit ${R.gewissensfreiheit ? "ja" : "nein"}; Rationierung ${Number(R.ration) > 0 ? `Stufe ${R.ration}` : "keine"}`, tag: "info" });
    const council = s.chronicle.filter((e) => e.text.startsWith("Dorfrat: „")).slice(-8);
    for (const e of council) { const m = e.text.match(/^Dorfrat: „(.+?)“ – (angenommen|abgelehnt) mit (\d+):(\d+)\./); if (m) sec.rat!.push({ text: `J${e.year} T${e.day}: „${m[1]}“ – ${m[2]} (${m[3]}:${m[4]})`, tag: m[2] === "angenommen" ? "plus" : "minus" }); }
    const cc = c.counters;
    sec.rat!.push({ text: `Bisher: ${cc["d.councils"] ?? 0} Ratssitzungen, ${cc["d.courts"] ?? 0} Gerichtsverfahren, ${cc["d.banished"] ?? 0} Verbannungen, ${cc["d.reconciliations"] ?? 0} Versöhnungen`, tag: "info" });
    // buildings & places
    const kinds = new Map<string, string[]>();
    for (const b of s.buildings) { const l = kinds.get(b.kind) ?? []; l.push(b.name); kinds.set(b.kind, l); }
    const houses = kinds.get("house")?.length ?? 0;
    sec.bauten!.push({ text: `Gebäude: ${s.buildings.filter((b) => b.kind !== "house").map((b) => b.name).join(", ")}; dazu ${houses} Wohnhäuser`, tag: "info" });
    if (c.built.length) sec.bauten!.push({ text: `Gemeinschaftsbauten: ${c.built.map((b) => PROJECT_DE[b] ?? b).join(", ")}`, tag: "info" });
    if (c.projects.length) sec.bauten!.push({ text: `Im Bau: ${c.projects.map((b) => PROJECT_DE[b] ?? b).join(", ")}`, tag: "info" });
    const places = (S.land?.places ?? []).filter((p: any) => p.found !== undefined);
    if (places.length) sec.bauten!.push({ text: `Entdeckte Orte: ${places.map((p: any) => `${p.name} (${PLACE_KIND_DE[p.kind] ?? p.kind}${p.cleared ? ", gerodet" : ""})`).join(", ")}`, tag: "info" });
    sec.bauten!.push({ text: `Erkundet: ${Math.round(c.known * 100)} % des Landes; ${c.fields} Felder`, tag: "info" });
    const hw = Object.entries(c.houseWork).filter(([, n]) => n > 0);
    if (hw.length) sec.bauten!.push({ text: `Bisher an den Häusern: ${hw.map(([k, n]) => `${n} ${HOUSE_WORK_DE[k] ?? k}`).join(", ")}`, tag: "info" });
    // knowledge
    if (c.laws.length) sec.wissen!.push({ text: `Bekanntes Wissen (wahr): ${c.laws.map((id) => this.hypText(id)).join("; ")}`, tag: "info" });
    const sup = HYPS.filter((h) => !h.truth && (c.conv[h.id] ?? 0) >= 2).sort((a, b) => (c.conv[b.id] ?? 0) - (c.conv[a.id] ?? 0));
    if (sup.length) sec.wissen!.push({ text: `Verbreiteter Aberglaube: ${sup.map((h) => `${this.hypText(h.id)} (${c.conv[h.id]})`).join("; ")}`, tag: "info" });
    if (c.hyps.length) sec.wissen!.push({ text: `Von der Sterndeuterin aufgebracht: ${c.hyps.map((id) => `${this.hypText(id)}${HYP.get(id)?.truth ? " (stimmt)" : ""}`).join("; ")}`, tag: "info" });
    sec.wissen!.push({ text: `Lager: ${c.skeptiker} Skeptiker, ${c.hueter} Hüter des alten Wissens`, tag: "info" });
    // economy
    const days = Math.round(c.food / Math.max(1, c.ids.length * 1.8));
    sec.wirtschaft!.push({ text: `Gemeinschaftskasse ${c.treasury} Taler; Taler der Leute ${c.wealth}; Vorräte ${c.food} (≈ ${days} Tage)`, tag: "info" });
    sec.wirtschaft!.push({ text: `Schmiede: ${Object.entries(c.goods).map(([k, v]) => `${GOOD_DE[k] ?? k} ${v}`).join(", ")}; Werkzeuggüte ${Math.round(c.tool * 100)} %${c.hardened ? ", gehärteter Stahl bekannt" : ""}`, tag: "info" });
    // population
    sec.volk!.push({ text: `${c.ids.length} Einwohner; bisher ${c.births} Geburten, ${c.deaths} Todesfälle; ${cc["l.arrivedPeople"] ?? 0} Zugezogene, ${cc["l.departedPeople"] ?? 0} Fortgezogene`, tag: "info" });
    // souls
    const sf = ["pilgrim", "peddler"].map((j) => Object.entries(c.job).find(([, x]) => x === j)?.[0]).filter((x): x is string => !!x);
    if (sf.length) sec.seelen!.push({ text: `Göttliche Sicht: ${sf.map((id) => `${this.nm(id)} (${this.jn(c.job[id]!, this.ag(id))})`).join(" und ")} sind in Wahrheit Engel und Dämon in Verkleidung; die Seelenwaage misst, wem das Dorf zuneigt.`, tag: "info" });
    if (c.seele) sec.seelen!.push({ text: `Seelenwaage ${r2(c.seele.balance)} (Licht ${c.seele.licht}, Mitte ${c.seele.mitte}, Schatten ${c.seele.schatten})`, tag: "info" });
    sec.seelen!.push({ text: `Stimmung ${this.moodDe(c.mood)} (${r2(c.mood)}); Spannung ${r2(c.tension)}; offene Fehden ${c.feuds}`, tag: "info" });
    sec.besonderes = this.notable(this.chronSince(this.s.nextChron - 120), 6).map((t) => ({ text: t, tag: "info" as const }));
    const intro = `Dies ist der erste Bericht und darum ein Rückblick: Er hält fest, was es im Dorf zum ${(day % DAYS_PER_YEAR) + 1}. Tag des ${year}. Jahres gibt. ` +
      `${c.ids.length} Menschen leben hier, ${jobs.length} Berufe werden ausgeübt, ${c.built.length} Gemeinschaftsbauten stehen. Ab jetzt folgt jedes Jahr ein Bericht über die Neuerungen.`;
    return {
      id: `${year}-${pad2(month + 1)}-rueckblick`, kind: "rueckblick", title: `Rückblick: das Dorf im Jahr ${year}`,
      year, month: month + 1, monthName: MONTHS[month]!, fromDay: Math.max(0, day - MONTH_DAYS), toDay: day, dateLabel: `Stand: Jahr ${year}, Tag ${(day % DAYS_PER_YEAR) + 1}`,
      intro, introAi: false, sections: this.sections(sec),
      facts: [
        { label: "Einwohner", value: `${c.ids.length}` }, { label: "Berufe", value: `${jobs.length}` }, { label: "Vorräte", value: `${c.food} (≈ ${days} Tage)` },
        { label: "Gemeinschaftskasse", value: `${c.treasury} Taler` }, { label: "Stimmung", value: this.moodDe(c.mood) },
      ],
      gerede: { status: "aus", items: [], counts: [], dialogues: 0 },
      created: Date.now(),
    };
  }

  // ------------------------------------------------------------ "Im Gerede"
  /** dialogues of the AI log within absolute days [d0, d1] (reads only the tail of the file) */
  dialogues(d0: number, d1: number): { a: string; b: string; day: number; lines: string[] }[] {
    const f = this.dialogLog;
    if (!f || !existsSync(f)) return [];
    let fd = -1;
    try {
      fd = openSync(f, "r");
      const size = fstatSync(fd).size;
      const want = Math.min(size, 12 * 1024 * 1024);
      const buf = Buffer.alloc(want);
      readSync(fd, buf, 0, want, size - want);
      const out: { a: string; b: string; day: number; lines: string[] }[] = [];
      for (const ln of buf.toString("utf8").split("\n")) {
        if (!ln.startsWith("{")) continue;
        const m = ln.match(/^\{"year":(\d+),"day":(\d+)/);
        if (!m) continue;
        const d = (Number(m[1]) - 1) * DAYS_PER_YEAR + Number(m[2]) - 1;
        if (d < d0 || d > d1) continue;
        try { const j = JSON.parse(ln); out.push({ a: j.a, b: j.b, day: d, lines: j.lines ?? [] }); } catch { /* partial line */ }
      }
      return out;
    } catch { return []; } finally { if (fd >= 0) closeSync(fd); }
  }

  /** keyword counts (dialogues mentioning a talk-only term) + one example line each */
  private countTerms(dl: { lines: string[] }[], terms: { term: string; re: RegExp }[]) {
    const res: { term: string; n: number; example?: string }[] = [];
    for (const t of terms) {
      let n = 0, ex: string | undefined;
      for (const d of dl) {
        const hit = d.lines.find((l) => t.re.test(l));
        if (!hit) continue;
        n++;
        if (!ex || (hit.length < ex.length && hit.length > 40)) ex = hit;
      }
      if (n) res.push({ term: t.term, n, ...(ex ? { example: ex.length > 200 ? ex.slice(0, 197) + "…" : ex } : {}) });
    }
    return res.sort((a, b) => b.n - a.n);
  }

  private isReal(term: string) { const t = term.toLowerCase(); return REAL_EXACT.includes(t) || REAL_STEMS.some((r) => t === r || t.startsWith(r) || t.endsWith(r)); }

  /** fill the Gerede section (sync keyword counts; async one LLM call, then rewrite the files) */
  private gerede(rep: Bericht) {
    const d0 = rep.fromDay, d1 = rep.toDay;
    const dl = this.dialogues(d0, d1);
    rep.gerede.dialogues = dl.length;
    rep.gerede.counts = this.countTerms(dl, WATCH).slice(0, 12);
    const llm = this.s.ai?.llm;
    if (dl.length < 10) { rep.gerede.status = "keine"; return; } // too few to be worth an LLM call
    if (!llm || !llm.available) { rep.gerede.status = "aus"; return; }
    rep.gerede.status = "ausstehend";
    // sample: dialogues that touch institutions/rules (watch-list hits first), then random others; each shortened
    const INST = /(?<![a-zäöüß])(rat\b|räte|ordnung|gesetz|pflicht|amt\b|ämter|brauch|versammlung|wahl|wählen|zins|zehnt|zoll|bürgermeister|vorsteher|ältest|zunft|gilde|obrigkeit|gemeinde|regel|vorschrift|eid|recht auf)/i;
    const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k]!, a[i]!]; } return a; }; // not the sim rng
    const watch = shuffle(dl.filter((d) => d.lines.some((l) => WATCH.some((w) => w.re.test(l))))).slice(0, 14);
    const inst = shuffle(dl.filter((d) => !watch.includes(d) && d.lines.some((l) => INST.test(l)))).slice(0, 30 - watch.length);
    const rest = shuffle(dl.filter((d) => !inst.includes(d) && !watch.includes(d))).slice(0, Math.max(6, 40 - inst.length - watch.length));
    const sample = shuffle([...watch, ...inst, ...rest]).slice(0, 40).map((d) => d.lines.map((l) => l.slice(0, 170)).join(" / ").slice(0, 560));
    const polish = POLISH_INTRO && rep.kind === "monat";
    const system = "Du hilfst dem Spielleiter einer Dorfsimulation (ein Dorf im Mittelalter). Die Gespräche der Dorfbewohner schreibt ein Sprachmodell, und dabei erfinden die Bewohner oft Ämter, Gremien, Abgaben, Regeln oder Bräuche, die es in der Simulation gar nicht gibt (zum Beispiel einen Bürgermeister, einen Ältestenrat, eine Zunft, einen Zins oder eine Arbeitspflicht). Genau diese Erfindungen sollst du finden. Antworte nur mit JSON, auf Deutsch.";
    const user = `Diese Dinge GIBT ES in der Simulation, sie zählen NICHT: ${REAL_LIST}.\n\n` +
      `GESPRÄCHE (Auszug, ${sample.length} von ${dl.length} aus diesem Zeitraum):\n${sample.map((x, i) => `${i + 1}) ${x}`).join("\n")}\n\n` +
      `AUFGABE: Nenne bis zu 6 erfundene Ämter, Gremien, Einrichtungen, Abgaben, Regeln, Bräuche oder Ideen, von denen die Bewohner in diesen Gesprächen reden und die NICHT in der Liste oben stehen. ` +
      `Keine Personen, keine Gefühle, keine Streitereien, keinen Aberglauben. Lieber weniger, aber nur echte Erfindungen, die in den Gesprächen wörtlich vorkommen.\n` +
      (polish ? `ZUSATZ "einleitung": Schreibe aus diesen Stichpunkten 2–4 lebendige, sachliche Sätze im Ton eines Dorfchronisten (eigene Formulierung – beginne NICHT mit „Im ${MONTHS[rep.month - 1]}“ und übernimm keinen Stichpunkt wörtlich; keine weiteren Tatsachen; Zahlen und Namen genau übernehmen):\n${rep.intro.split(/(?<=[.:;])\s+(?=\p{L})/u).map((x) => "- " + x).join("\n")}\n` : "") +
      `\nAntwort als JSON: {${polish ? `"einleitung":"...",` : ""}"gerede":[{"begriff":"Name","art":"Amt|Gremium|Einrichtung|Abgabe|Regel|Brauch|Idee","was":"ein kurzer Satz: was die Leute darüber sagen","stichwort":"ein Wort genau so, wie es in den Gesprächen steht"}]}`;
    const t0 = Date.now();
    llm.chat(system, user, 1100, 90_000, 0.4).then((txt) => {
      this.lastRaw = txt;
      const j = looseJson(txt);
      const items: BerichtGerede[] = [];
      for (const g of (Array.isArray(j?.gerede) ? j.gerede : []).slice(0, 8)) {
        const begriff = String(g?.begriff ?? "").trim().slice(0, 60), stw = String(g?.stichwort ?? begriff).trim().split(/\s+/)[0]!.replace(/[^\p{L}-]/gu, "");
        if (!begriff || stw.length < 3 || this.isReal(begriff) || this.isReal(stw)) continue;
        if (!/^\p{Lu}/u.test(stw) || /\s\p{Ll}+en$/u.test(begriff)) continue; // a noun, not "Zinsen berechnen"
        if (this.s.living().some((a) => a.info.name.split(" ").includes(stw))) continue; // a person's name
        const stem = stw.length > 6 ? stw.slice(0, stw.length - 2) : stw;
        const [cnt] = this.countTerms(dl, [{ term: begriff, re: new RegExp(`(?<![a-zäöüß])${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") }]);
        if (!cnt) continue; // not found in the dialogues: the model made it up
        if (items.some((x) => x.term.toLowerCase() === begriff.toLowerCase())) continue;
        items.push({ term: begriff, art: String(g?.art ?? "").slice(0, 20) || undefined, was: String(g?.was ?? "").replace(/,? obwohl .*$/, "").replace(/\s*\((?:nicht )?in der Liste[^)]*\)/g, "").slice(0, 300), n: cnt.n, ...(cnt.example ? { example: cnt.example } : {}) });
      }
      rep.gerede.items = items.sort((a, b) => b.n - a.n);
      rep.gerede.status = "ki";
      const intro = typeof j?.einleitung === "string" ? j.einleitung.trim() : "";
      if (polish && intro.length > 80 && intro.length < 900 && intro !== rep.intro) { rep.introTemplate = rep.intro; rep.intro = intro; rep.introAi = true; }
      console.log(`[bericht] KI-Auswertung ${rep.id}: ${items.length} Begriffe im Gerede (${Date.now() - t0} ms)`);
      this.write(rep);
      this.s.outbox.push({ type: "bericht", id: rep.id, title: rep.title });
    }).catch((e) => {
      rep.gerede.status = "fehler";
      console.error("[bericht] KI-Auswertung fehlgeschlagen:", String(e).slice(0, 160));
      this.write(rep);
    });
  }

  // ------------------------------------------------------------ output
  private publish(rep: Bericht) {
    this.state.n++;
    this.state.last = rep.id;
    this.gerede(rep);
    this.produced.push(rep);
    if (this.produced.length > 24) this.produced.shift();
    this.write(rep);
    this.s.outbox.push({ type: "bericht", id: rep.id, title: rep.title });
    console.log(`[bericht] ${rep.title} (${rep.dateLabel}) geschrieben`);
  }

  private write(rep: Bericht) {
    if (!this.dir) return;
    try {
      mkdirSync(this.dir, { recursive: true });
      const put = (name: string, data: string) => { const f = join(this.dir!, name); writeFileSync(f + ".tmp", data); renameSync(f + ".tmp", f); };
      put(`${rep.id}.json`, JSON.stringify(rep));
      put(`${rep.id}.md`, toMarkdown(rep));
    } catch (e) { console.error("[bericht] Schreiben fehlgeschlagen:", e); }
  }
}

// ---------------------------------------------------------------- markdown + file access (also used by main.ts)
const TAG_MD: Record<string, string> = { neu: "**Neu:** ", weg: "**Weg:** ", plus: "▲ ", minus: "▼ ", info: "" };
export function toMarkdown(r: Bericht): string {
  const L: string[] = [];
  L.push(`# ${r.title}`, `*${r.dateLabel}*`, "", r.intro, "");
  L.push(r.facts.map((f) => `**${f.label}:** ${f.value}`).join(" · "), "");
  for (const s of r.sections) {
    if (!s.items.length) continue;
    L.push(`## ${s.title}`);
    for (const i of s.items) L.push(`- ${TAG_MD[i.tag ?? "info"] ?? ""}${i.text}`);
    L.push("");
  }
  const g = r.gerede;
  L.push("## Worüber das Dorf spricht (nur im Gerede, nicht in der Simulation)");
  if (g.items.length) {
    for (const i of g.items) L.push(`- **${i.term}**${i.art ? ` (${i.art})` : ""} – ${i.was} *(in ${i.n} Gespräch${i.n === 1 ? "" : "en"})*${i.example ? `\n  > ${i.example}` : ""}`);
  } else L.push(g.status === "ausstehend" ? "*Die Auswertung der Gespräche läuft noch …*" : g.status === "aus" ? "*Ohne KI keine Auswertung der Gespräche – nur die Stichwortzählung unten.*" : g.status === "keine" ? "*Keine oder zu wenige Gesprächsprotokolle aus diesem Zeitraum.*" : g.status === "fehler" ? "*Die KI-Auswertung ist fehlgeschlagen.*" : "*Nichts Neues im Gerede.*");
  if (g.counts.length) L.push("", `**Stichworte** (Gespräche mit Erwähnung, von ${g.dialogues}): ${g.counts.map((c) => `${c.term} ${c.n}`).join(" · ")}`);
  L.push("", `-# Erstellt aus der Simulation${r.introAi ? "; Einleitung und Gerede-Auswertung mit Nemotron" : g.status === "ki" ? "; Gerede-Auswertung mit Nemotron" : ""}.`);
  return L.join("\n") + "\n";
}

const ID_RE = /^\d{1,3}-(\d{2}(-rueckblick)?|jahr)$/; // [Jahresbericht] "8-jahr" ids were missing from the list
export function listReports(dir: string): BerichtIndexEntry[] {
  if (!existsSync(dir)) return [];
  const out: BerichtIndexEntry[] = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json") || !ID_RE.test(f.slice(0, -5))) continue;
    try {
      const r = JSON.parse(readFileSync(join(dir, f), "utf8")) as Bericht;
      out.push({ id: r.id, kind: r.kind, title: r.title, year: r.year, month: r.month, dateLabel: r.dateLabel, toDay: r.toDay, ai: r.gerede.status === "ki" });
    } catch { /* skip broken file */ }
  }
  return out.sort((a, b) => b.toDay - a.toDay || (a.kind === "rueckblick" ? 1 : -1));
}
export function readReport(dir: string, id: string, md = false): string | null {
  if (!ID_RE.test(id)) return null;
  const f = join(dir, `${id}.${md ? "md" : "json"}`);
  return existsSync(f) ? readFileSync(f, "utf8") : null;
}
