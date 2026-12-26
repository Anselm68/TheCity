// Cron: meldet in #thecity, sobald genug Dialog-Trainingspaare für die Destillation erfasst sind (einmalig).
// Liest den Bot-Token aus ~/.claude/channels/discord/.env, ohne ihn auszugeben.
import { readFileSync, existsSync, writeFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ZIEL = 10000;
// Kanal/Nutzer-IDs aus data/discord.json ({"channel": "...", "mention": "..."}) oder DISCORD_CHANNEL_ID / DISCORD_MENTION_ID
const CFG: { channel?: string; mention?: string } = (() => { try { return JSON.parse(readFileSync(join(import.meta.dir, "../data/discord.json"), "utf8")); } catch { return {}; } })();
const CHANNEL = process.env.DISCORD_CHANNEL_ID ?? CFG.channel ?? "", HAUNIX = process.env.DISCORD_MENTION_ID ?? CFG.mention ?? "";
if (!CHANNEL || !HAUNIX) { console.error("keine Kanal-/Nutzer-ID (data/discord.json)"); process.exit(1); }
const FILE = join(import.meta.dir, "../data/llm-capture.jsonl"), FLAG = join(import.meta.dir, "../data/llm-capture.done");
if (existsSync(FLAG) || !existsSync(FILE)) process.exit(0);

let dlg = 0, all = 0, t0 = Infinity, t1 = 0, ms: number[] = [];
for (const l of readFileSync(FILE, "utf8").split("\n")) {
  if (!l) continue;
  let r: any; try { r = JSON.parse(l); } catch { continue; }
  all++; t0 = Math.min(t0, r.ts); t1 = Math.max(t1, r.ts);
  if (r.status === "ok" && String(r.tag).startsWith("brain") && r.out) { dlg++; ms.push(r.ms); }
}
const mb = statSync(FILE).size / 1e6, voll = mb >= 1000;
console.log(new Date().toISOString(), `dialoge ${dlg}/${ZIEL}, anfragen ${all}, ${mb.toFixed(0)} MB`);
if (dlg < ZIEL && !voll) process.exit(0);

ms.sort((a, b) => a - b);
const h = ((t1 - t0) / 3.6e6).toFixed(1);
const text = `<@${HAUNIX}> Das Datensammeln für die LLM-Destillation ist abgeschlossen ✅
• **${dlg}** Dialog-Trainingspaare (Prompt + Antwort), insgesamt ${all} erfasste Anfragen in ${h} Stunden
• Dateigröße ${mb.toFixed(0)} MB (\`data/llm-capture.jsonl\`)${voll ? " – die 1-GB-Grenze ist erreicht, die Erfassung hat gestoppt" : ""}
• Nemotron-Antwortzeit für Dialoge: Median ${(ms[ms.length >> 1]! / 1000).toFixed(1)} s, 95 % ${(ms[Math.floor(ms.length * 0.95)]! / 1000).toFixed(1)} s
Als Nächstes kommt der Trainingsplan mit Modellwahl und Speicherbedarf. Sag Bescheid, dann lege ich los.`;

const env = readFileSync(join(homedir(), ".claude/channels/discord/.env"), "utf8");
const token = env.match(/^DISCORD_BOT_TOKEN=(.+)$/m)?.[1]?.trim();
if (!token) { console.log("kein Token"); process.exit(1); }
const res = await fetch(`https://discord.com/api/v10/channels/${CHANNEL}/messages`, {
  method: "POST", headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ content: text, allowed_mentions: { users: [HAUNIX] } }),
});
console.log("discord", res.status);
if (res.ok) writeFileSync(FLAG, new Date().toISOString() + "\n");
