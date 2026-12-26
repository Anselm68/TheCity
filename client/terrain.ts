// Terrain pre-rendering: base ground, seasonal crop overlay, snow overlay.
import type { Season, Terrain, WorldMap } from "../shared/protocol.ts";
import { T, clamp, fbm, hash2, hex, makeCanvas, mix, vnoise, type RGB } from "./util.ts";

const BASE: Record<Terrain, RGB> = {
  grass: hex("#6f9a3e"),
  meadow: hex("#8fae4c"),
  forest: hex("#4f7531"),
  water: hex("#3f6f98"),
  sand: hex("#d4bf86"),
  rock: hex("#8e877b"),
  field: hex("#86643c"),
  road: hex("#b39463"),
  plaza: hex("#b8a98a"),
};

export interface TerrainLayer {
  canvas: HTMLCanvasElement;
  waterTiles: number[]; // tile indices
  plaza: { x: number; y: number }; // world px centre
}

export function terrainAt(map: WorldMap, tx: number, ty: number): Terrain {
  tx = clamp(Math.floor(tx), 0, map.width - 1);
  ty = clamp(Math.floor(ty), 0, map.height - 1);
  return map.terrain[ty * map.width + tx]!;
}

function elevAt(map: WorldMap, x: number, y: number): number {
  // bilinear in tile space; sample at tile centres
  const fx = clamp(x - 0.5, 0, map.width - 1), fy = clamp(y - 0.5, 0, map.height - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const x1 = Math.min(x0 + 1, map.width - 1), y1 = Math.min(y0 + 1, map.height - 1);
  const tx = fx - x0, ty = fy - y0;
  const e = map.elevation, w = map.width;
  const a = e[y0 * w + x0]!, b = e[y0 * w + x1]!, c = e[y1 * w + x0]!, d = e[y1 * w + x1]!;
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

export function buildTerrain(map: WorldMap): TerrainLayer {
  const W = map.width * T, H = map.height * T;
  const [canvas, ctx] = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const isWater = (px: number, py: number) => terrainAt(map, px / T, py / T) === "water";

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      // organic tile borders: jitter sample position with low-frequency noise
      const jx = (vnoise(px / 5, py / 5, 3) - 0.5) * 7;
      const jy = (vnoise(px / 5, py / 5, 9) - 0.5) * 7;
      const kind = terrainAt(map, (px + jx) / T, (py + jy) / T);
      let c: RGB = [...BASE[kind]] as RGB;
      const fine = hash2(px, py, 1) - 0.5;
      const blot = fbm(px / 18, py / 18, 5, 2) - 0.5;
      let f = 1 + fine * 0.1 + blot * 0.16;

      switch (kind) {
        case "grass": {
          if (hash2(px, py, 7) > 0.93) c = mix(c, hex("#9cc35a"), 0.6); // light blades
          break;
        }
        case "meadow": {
          const r = hash2(px, py, 8);
          if (r > 0.985) c = hex("#f2e9a0");
          else if (r > 0.975) c = hex("#e8a0c0");
          else if (r > 0.965) c = hex("#ffffff");
          break;
        }
        case "forest": {
          if (hash2(px, py, 11) > 0.85) c = mix(c, hex("#3a5a24"), 0.7);
          if (hash2(px, py, 12) > 0.97) c = hex("#7a5a34");
          break;
        }
        case "field": {
          const row = (py + Math.floor(vnoise(px / 30, py / 30, 2) * 3)) % 4;
          if (row === 0) f *= 0.78;
          else if (row === 1) f *= 1.08;
          break;
        }
        case "road": {
          // lighter worn centre, pebbles
          const cx = Math.abs(((px + jx) % T) - T / 2) / (T / 2);
          const cy = Math.abs(((py + jy) % T) - T / 2) / (T / 2);
          f *= 1.06 - Math.min(cx, cy) * 0.04;
          if (hash2(px, py, 13) > 0.96) c = mix(c, hex("#8a7450"), 0.8);
          if (hash2(px, py, 14) > 0.985) c = hex("#d8c79c");
          break;
        }
        case "plaza": {
          const row = Math.floor(py / 4);
          const sx = (px + (row % 2) * 2) % 4, sy = py % 4;
          if (sx === 0 || sy === 0) f *= 0.8;
          else f *= 1 + (hash2(Math.floor((px + (row % 2) * 2) / 4), row, 15) - 0.5) * 0.15;
          break;
        }
        case "rock": {
          if (hash2(px, py, 16) > 0.9) f *= 0.82;
          if (hash2(px, py, 17) > 0.95) f *= 1.2;
          break;
        }
        case "sand": {
          f = 1 + fine * 0.08;
          break;
        }
        case "water": {
          // depth: distance to shore (cheap probe)
          let shore = 0;
          for (const [ox, oy, w] of [[4, 0, 1], [-4, 0, 1], [0, 4, 1], [0, -4, 1], [9, 0, 0.5], [-9, 0, 0.5], [0, 9, 0.5], [0, -9, 0.5]] as const) {
            if (!isWater(px + ox + jx, py + oy + jy)) shore = Math.max(shore, w);
          }
          if (shore >= 1) c = mix(c, hex("#86b8c8"), 0.55);
          else if (shore > 0) c = mix(c, hex("#5f93b0"), 0.5);
          else c = mix(c, hex("#2f5a84"), 0.35);
          const wave = Math.sin(px * 0.35 + vnoise(px / 9, py / 9, 4) * 6 + py * 0.1);
          f = 1 + (wave > 0.85 ? 0.08 : 0) + fine * 0.04;
          break;
        }
      }

      if (kind !== "water") {
        const tx = px / T, ty = py / T;
        // hill shading from north-west light
        const e = elevAt(map, tx, ty);
        const gx = elevAt(map, tx + 0.5, ty) - elevAt(map, tx - 0.5, ty);
        const gy = elevAt(map, tx, ty + 0.5) - elevAt(map, tx, ty - 0.5);
        f *= 1 + clamp((gx + gy) * 4.5, -0.35, 0.35) + (e - 0.5) * 0.18;
      }

      const i = (py * W + px) * 4;
      d[i] = clamp(c[0] * f, 0, 255);
      d[i + 1] = clamp(c[1] * f, 0, 255);
      d[i + 2] = clamp(c[2] * f, 0, 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const waterTiles: number[] = [];
  let sx = 0, sy = 0, n = 0;
  map.terrain.forEach((t, i) => {
    if (t === "water") waterTiles.push(i);
    if (t === "plaza") { sx += i % map.width; sy += Math.floor(i / map.width); n++; }
  });
  const plaza = n
    ? { x: (sx / n + 0.5) * T, y: (sy / n + 0.5) * T }
    : { x: (map.width / 2) * T, y: (map.height / 2) * T };
  return { canvas, waterTiles, plaza };
}

const CROP: Record<Season, { col: RGB; col2: RGB; h: number; dens: number } | null> = {
  spring: { col: hex("#7fb048"), col2: hex("#a5cf62"), h: 2, dens: 0.55 },
  summer: { col: hex("#a9b843"), col2: hex("#d2c65a"), h: 4, dens: 0.85 },
  autumn: { col: hex("#d9b04a"), col2: hex("#f0d070"), h: 4, dens: 0.9 },
  winter: null,
};

const cropCache = new Map<string, HTMLCanvasElement>();
/** Crops on field tiles, seasonal. */
export function cropOverlay(map: WorldMap, season: Season): HTMLCanvasElement | null {
  const spec = CROP[season];
  if (!spec) return null;
  const key = season;
  const hit = cropCache.get(key);
  if (hit) return hit;
  const [c, ctx] = makeCanvas(map.width * T, map.height * T);
  for (let ty = 0; ty < map.height; ty++)
    for (let tx = 0; tx < map.width; tx++) {
      if (map.terrain[ty * map.width + tx] !== "field") continue;
      for (let py = 2; py < T; py += 4)
        for (let px = 0; px < T; px += 1) {
          const X = tx * T + px, Y = ty * T + py;
          if (hash2(X, Y, 21) > spec.dens) continue;
          const hgt = spec.h + Math.floor(hash2(X, Y, 22) * 2);
          ctx.fillStyle = `rgb(${(hash2(X, Y, 23) > 0.5 ? spec.col : spec.col2).join(",")})`;
          ctx.fillRect(X, Y - hgt + 1, 1, hgt);
        }
    }
  cropCache.set(key, c);
  return c;
}

let snowCache: HTMLCanvasElement | null = null;
export function snowOverlay(map: WorldMap): HTMLCanvasElement {
  if (snowCache) return snowCache;
  const W = map.width * T, H = map.height * T;
  const [c, ctx] = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const kind = terrainAt(map, px / T, py / T);
      const i = (py * W + px) * 4;
      if (kind === "water") {
        // thin ice near shores
        d[i] = 200; d[i + 1] = 225; d[i + 2] = 240; d[i + 3] = 50;
        continue;
      }
      const n = fbm(px / 14, py / 14, 31, 2);
      const a = kind === "road" || kind === "plaza" ? 0.25 + n * 0.25 : kind === "forest" ? 0.45 + n * 0.25 : 0.55 + n * 0.3;
      const b = hash2(px, py, 33) * 12;
      d[i] = 236 + b; d[i + 1] = 242 + b / 2; d[i + 2] = 250; d[i + 3] = clamp(a, 0, 1) * 255;
    }
  ctx.putImageData(img, 0, 0);
  snowCache = c;
  return c;
}

export function resetTerrainCaches() {
  cropCache.clear();
  snowCache = null;
}
