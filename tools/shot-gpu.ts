// Usage: bun run tools/shot-gpu.ts <url> <out.png|-> [waitMs] [w] [h] [measureMs] [--swiftshader] [--click=x,y] [--js=code]
// Like tools/shot.ts, but asks Chromium for the real GPU (ANGLE/Vulkan) and measures the frame rate of
// the Blood client (window.__city.frames()) over `measureMs` after the wait. Prints the WebGL renderer,
// fps, draw calls and console errors. out = "-" skips the screenshot.
import { chromium } from "playwright";
const argv = process.argv.slice(2);
const soft = argv.includes("--swiftshader");
const js = argv.find((a) => a.startsWith("--js="))?.slice(5);
const click = argv.find((a) => a.startsWith("--click="))?.slice(8).split(",").map(Number);
const [url = "http://localhost:8510/blood", out = "-", wait = "8000", w = "1400", h = "900", measure = "5000"] = argv.filter((a) => !a.startsWith("--"));
const args = soft
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : ["--use-angle=vulkan", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-features=Vulkan", "--disable-vulkan-surface"];
const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning" || /\[blood\]/.test(m.text())) console.log(`[console.${m.type()}]`, m.text()); });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url);
await page.waitForTimeout(+wait);
const info = await page.evaluate(async (ms: number) => {
  const c = document.createElement("canvas").getContext("webgl2");
  const ext = c?.getExtension("WEBGL_debug_renderer_info");
  const renderer = c ? String(ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER)) : "no webgl2";
  const C = (window as unknown as { __city?: { frames: () => number; gx: { drawCalls?: number }; quality?: number } }).__city;
  if (!C) return { renderer, fps: 0, frames: 0, quality: -1, drawCalls: -1 };
  const f0 = C.frames(), t0 = performance.now();
  await new Promise((r) => setTimeout(r, ms));
  const f1 = C.frames(), t1 = performance.now();
  return { renderer, fps: ((f1 - f0) * 1000) / (t1 - t0), frames: f1 - f0, quality: C.quality ?? -1, drawCalls: C.gx.drawCalls ?? -1 };
}, +measure);
console.log(`[gpu] renderer=${info.renderer} quality=${info.quality} fps=${info.fps.toFixed(2)} (${info.frames} frames) drawCalls(last frame)=${info.drawCalls}`);
if (js) { await page.evaluate(js); await page.waitForTimeout(3000); }
if (click) { await page.mouse.click(click[0]!, click[1]!); await page.waitForTimeout(3000); }
if (out !== "-") { await page.screenshot({ path: out, timeout: 120000 }); console.log("saved", out); }
await browser.close();
