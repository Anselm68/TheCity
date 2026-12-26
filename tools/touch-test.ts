import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: false });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto("http://localhost:8480/?q=niedrig&cam=22,20,22,0&minute=720&season=summer");
await page.waitForTimeout(9000);
await page.screenshot({ path: process.argv[2] + "/t0.png" });
const gesture = async (steps: [number, number, number, number][]) => page.evaluate((steps) => {
  const c = document.querySelector("canvas")!;
  const ev = (type: string, id: number, x: number, y: number) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, button: 0 }));
  ev("pointerdown", 1, steps[0][0], steps[0][1]); ev("pointerdown", 2, steps[0][2], steps[0][3]);
  for (const s of steps.slice(1)) { ev("pointermove", 1, s[0], s[1]); ev("pointermove", 2, s[2], s[3]); }
  const l = steps[steps.length - 1]; ev("pointerup", 1, l[0], l[1]); ev("pointerup", 2, l[2], l[3]);
}, steps);
// pinch out (zoom in): fingers move apart
await gesture(Array.from({ length: 11 }, (_, i) => [590 - 50 - i * 20, 410, 590 + 50 + i * 20, 410] as [number, number, number, number]));
await page.waitForTimeout(2500);
await page.screenshot({ path: process.argv[2] + "/t1.png" });
// two-finger drag up: tilt flatter? (moving down = steeper)
await gesture(Array.from({ length: 11 }, (_, i) => [490, 500 - i * 20, 690, 500 - i * 20] as [number, number, number, number]));
// one-finger pan
await page.evaluate(() => {
  const c = document.querySelector("canvas")!;
  const ev = (type: string, x: number, y: number) => c.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: "touch", clientX: x, clientY: y, bubbles: true, isPrimary: true, button: 0 }));
  ev("pointerdown", 400, 400); for (let i = 1; i <= 10; i++) ev("pointermove", 400 + i * 15, 400); ev("pointerup", 550, 400);
});
await page.waitForTimeout(2500);
await page.screenshot({ path: process.argv[2] + "/t2.png" });
await browser.close();
