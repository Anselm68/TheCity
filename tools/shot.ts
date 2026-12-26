// Usage: bun run tools/shot.ts <url> <out.png> [waitMs] [w] [h]
// Takes a screenshot with headless Chromium and prints console messages/errors.
import { chromium } from "playwright";
const [url = "http://localhost:8420", out = "/tmp/shot.png", wait = "3000", w = "1400", h = "900"] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on("console", (m) => console.log(`[console.${m.type()}]`, m.text()));
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url);
await page.waitForTimeout(+wait);
await page.screenshot({ path: out });
await browser.close();
console.log("saved", out);
