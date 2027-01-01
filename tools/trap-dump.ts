// Debug helper: load the Blood client, snapshot the inputs of every frame, click at x,y and, if a
// frame traps, write the inputs of that frame to a JSON file for replay (tools/trap-replay.ts).
// Usage: bun tools/trap-dump.ts <url> <x> <y> <out.json>
import { chromium } from "playwright";
const [url, x, y, out] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-angle=vulkan", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-features=Vulkan", "--disable-vulkan-surface"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text()); });
await page.goto(url!);
await page.waitForTimeout(9000);
await page.evaluate(() => {
  // patch the shared prototype: covers the main renderer and the portrait renderer
  const C = (window as any).__city; const proto = Object.getPrototypeOf(C.W);
  const orig = proto.frame;
  proto.frame = function (this: any, n: number) {
    const W = this;
    if (W.dead) return orig.call(W, n);
    const snap = { n, cam: W.cam.f32().slice(), input: W.input.f32().slice(), agents: W.agents.f32().slice(0, n * 16), ast: W.ast.f32().slice(), fx: W.fx.f32().slice(), cache: W.cache.f32().slice(), dead: false };
    const r = orig.call(W, n);
    if (W.dead) { snap.dead = true; (window as any).__snap = snap; }
    return r;
  };
});
if (x === "portrait") {
  await page.evaluate(() => { const S = (window as any).__city.S; for (const info of S.infos.values()) (window as any).__portrait(info, S.time?.season ?? "winter", S.time?.year ?? 26); });
} else await page.mouse.click(+x!, +y!);
await page.waitForTimeout(3000);
const snap = await page.evaluate(() => {
  const s = (window as any).__snap; if (!s) return null;
  const b64 = (a: Float32Array) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); };
  return { n: s.n, dead: s.dead, cam: b64(s.cam), input: b64(s.input), agents: b64(s.agents), ast: b64(s.ast), fx: b64(s.fx), cache: b64(s.cache) };
});
console.log("dead", snap?.dead);
await Bun.write(out!, JSON.stringify(snap));
await browser.close();
