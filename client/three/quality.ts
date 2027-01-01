// [Welt] Global graphics quality: "niedrig" | "mittel" | "hoch".
// Read anywhere via `import { quality, Q } from "./quality.ts"`. Changing it reloads the page.
// Override for tests: URL param `?q=niedrig|mittel|hoch` (not saved).
export type Quality = "niedrig" | "mittel" | "hoch";
const KEY = "thecity.grafik";
const VALID: Quality[] = ["niedrig", "mittel", "hoch"];

function detect(): Quality {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") as WebGL2RenderingContext | null;
    if (!gl) return "niedrig";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const dpr = window.devicePixelRatio || 1;
    if (/swiftshader|llvmpipe|software|mali|adreno|powervr|apple gpu/.test(r)) return "niedrig";
    if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|apple m[2-9]/.test(r)) return dpr > 2 ? "mittel" : "hoch";
    return "mittel";
  } catch {
    return "mittel";
  }
}

function read(): Quality {
  if (typeof window === "undefined") return "mittel";
  const p = new URLSearchParams(location.search).get("q");
  if (p && (VALID as string[]).includes(p)) return p as Quality;
  try {
    const s = localStorage.getItem(KEY);
    if (s && (VALID as string[]).includes(s)) return s as Quality;
  } catch {}
  return detect();
}

export let quality: Quality = read();
/** Was the quality explicitly chosen (vs. auto-detected)? */
export const qualityAuto = (() => { try { return !localStorage.getItem(KEY); } catch { return true; } })();

/** Numeric helpers: pick a value per level. */
export function Q<T>(niedrig: T, mittel: T, hoch: T): T {
  return quality === "hoch" ? hoch : quality === "mittel" ? mittel : niedrig;
}

export function setQuality(q: Quality) {
  try { localStorage.setItem(KEY, q); } catch {}
  quality = q;
  const u = new URL(location.href);
  u.searchParams.delete("q");
  location.replace(u.toString());
}

// [Sparen] frame-rate limit: 30 | 60 | 0 (= unlimited). Default by quality; idle (no input) caps at 30.
const FPS_KEY = "thecity.fps";
const FPS_VALID = [30, 60, 0];
export let fpsLimit: number = (() => {
  try { const v = Number(localStorage.getItem(FPS_KEY)); if (localStorage.getItem(FPS_KEY) !== null && FPS_VALID.includes(v)) return v; } catch {}
  return quality === "niedrig" ? 30 : 60;
})();

/** Small "Grafik: niedrig/mittel/hoch" selector, inserted into the top bar before `before`. */
export function mountQualitySelector(parent: HTMLElement, before?: Element | null) {
  const wrap = document.createElement("label");
  wrap.id = "gfxQ";
  wrap.title = "Grafikqualität (lädt die Seite neu)";
  wrap.style.cssText = "display:flex;align-items:center;gap:6px;font-size:12px;opacity:.85;white-space:nowrap";
  wrap.textContent = "Grafik:";
  const sel = document.createElement("select");
  sel.style.cssText = "font:inherit;background:rgba(255,255,255,.08);color:inherit;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:2px 4px";
  for (const q of VALID) {
    const o = document.createElement("option");
    o.value = q; o.textContent = q; o.style.color = "#222";
    if (q === quality) o.selected = true;
    sel.appendChild(o);
  }
  sel.onchange = () => setQuality(sel.value as Quality);
  wrap.appendChild(sel);
  // [Sparen] frame-rate selector, applies immediately (no reload)
  const fs = document.createElement("select");
  fs.title = "Bilder pro Sekunde (weniger = weniger Strom)";
  fs.style.cssText = sel.style.cssText;
  for (const v of FPS_VALID) {
    const o = document.createElement("option");
    o.value = String(v); o.textContent = v ? `${v} B/s` : "max B/s"; o.style.color = "#222";
    if (v === fpsLimit) o.selected = true;
    fs.appendChild(o);
  }
  fs.onchange = () => { fpsLimit = Number(fs.value); try { localStorage.setItem(FPS_KEY, fs.value); } catch {} };
  wrap.appendChild(fs);
  parent.insertBefore(wrap, before ?? null);
}
