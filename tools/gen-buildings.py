#!/usr/bin/env python3
"""TheCity – building textures (albedo + derived normal maps) with FLUX.2 klein via the local ComfyUI.

Usage:
  python3 -I tools/gen-buildings.py                  # generate all missing building textures
  python3 -I tools/gen-buildings.py brick ashlar     # (re)generate only these
  python3 -I tools/gen-buildings.py --post-only      # redo post-processing (albedo + normal) from data/tex-raw
  python3 -I tools/gen-buildings.py --seed brick=123 brick

Shares the ComfyUI workflow and the seamless post-processing with tools/gen-textures.py.
One prompt at a time; waits until the ComfyUI queue is empty and >= 4 GB RAM are available.
Raw images: data/tex-raw/<name>.png. Output: client/assets/tex/<name>.jpg (albedo, 1024²) and
client/assets/tex/<name>_n.jpg (tangent-space normal map from a luminance height field, 512²).
"""
import importlib.util, json, random, subprocess, sys, time, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("gentex", HERE / "gen-textures.py")
gt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gt)

ROOT, RAW, OUT, SIZE = gt.ROOT, gt.RAW, gt.OUT, gt.SIZE

STYLE = ("seamless tileable texture, flat frontal orthographic view of a wall or roof surface, even soft diffuse lighting, "
         "no cast shadows, no perspective, no horizon, fills the entire frame edge to edge, "
         "hand-painted miniature diorama style, painterly, soft warm natural colours, crisp detail")

# name: (prompt, target mean luminance, layout: rows | cols | free, normal strength, height blur, invert height)
TEX = {
    "plaster":      ("uniform pale off-white lime plaster wall, rough hand-trowelled texture, fine sand grain, faint patches", 0.80, "free", 1.2, 1.2, False),
    "loam":         ("smooth hand-applied clay daub wall surface, light ochre loam plaster with fine straw fibres and subtle hairline cracks, uniform, no holes", 0.58, "free", 2.2, 1.0, False),
    "timber_frame": ("extreme close-up of one continuous solid oak timber surface, long straight horizontal wood grain lines running across the whole image, small drying cracks, no boards, no gaps, no seams, medium brown", 0.40, "free", 2.0, 0.8, False),
    "wood_planks":  ("weathered vertical wooden boards of a barn wall, grey-brown planks with visible grain, knots and thin dark gaps between boards", 0.42, "cols", 2.5, 1.0, False),
    "roof_tiles":   ("old clay beaver-tail roof tiles with rounded ends in neat overlapping horizontal rows, warm light terracotta, each tile a little different, soft shading under each row", 0.45, "rows", 3.5, 1.2, False),
    "roof_slate":   ("natural slate roof, small rectangular grey-blue slates in neat overlapping horizontal rows with staggered joints, soft shading under each row", 0.42, "rows", 3.0, 1.0, False),
    "roof_thatch":  ("thick thatched reed roof, dense golden-brown straw bundles laid in rows, straw ends pointing down", 0.50, "rows", 3.0, 1.5, False),
    "roof_shingle": ("wooden shake shingle roof, small split oak shingles in neat overlapping horizontal rows, silver-brown weathered wood, soft shading under each row", 0.45, "rows", 3.0, 1.0, False),
    "stone_wall":   ("old rubble masonry wall of flat-faced irregular grey and beige quarry stones of varied sizes, roughly coursed, light lime mortar joints", 0.50, "free", 3.5, 1.5, False),
    "ashlar":       ("dressed sandstone block wall, neat rectangular light beige stone blocks in regular courses with thin mortar joints, slightly weathered edges", 0.62, "rows", 2.5, 1.0, False),
    "brick":        ("old hand-made red brick wall in running bond, warm red and orange bricks with slight colour variation, light grey mortar joints, neat horizontal courses", 0.42, "rows", 3.0, 0.8, False),
}

NORMAL_SIZE = 512


def comfy_idle():
    try:
        q = json.load(urllib.request.urlopen(gt.COMFY + "/queue", timeout=10))
        return not q.get("queue_running") and not q.get("queue_pending")
    except Exception:
        return False


def mem_ok():
    try:
        out = subprocess.run(["free", "-g"], capture_output=True, text=True).stdout.splitlines()[1].split()
        return int(out[-1]) >= 4
    except Exception:
        return True


def wait_turn():
    t0 = time.time()
    while not (comfy_idle() and mem_ok()):
        if time.time() - t0 > 1800:
            raise TimeoutError("ComfyUI busy for 30 min")
        time.sleep(10)


def process(name):
    prompt, target, layout, strength, hblur, inv = TEX[name]
    img = Image.open(RAW / f"{name}.png").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    a = np.asarray(img, dtype=np.float32) / 255
    lum = a.mean(2, keepdims=True)
    low = gt.blur(np.repeat(lum, 3, 2), 80)[..., :1]
    a = a - (0.7 if layout != "free" else 0.85) * (low - lum.mean())
    if layout == "rows":
        a = gt.make_seamless_rows(a)
    elif layout == "cols":
        a = gt.make_seamless_rows(a.transpose(1, 0, 2)).transpose(1, 0, 2)
    else:
        a = gt.make_seamless_cut(a)
    a = gt.flatten_lowfreq(a, 0.5)
    a = gt.normalize(a, target, sat=0.95, contrast={"plaster": 0.05}.get(name, 0.12))
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(OUT / f"{name}.jpg", quality=88, subsampling=0)
    normal_map(name, a, strength, hblur, inv)


def normal_map(name, a, strength, hblur, inv):
    """Height = luminance (dark joints/gaps are low), high-pass so only the relief remains; wrap-aware gradients."""
    small = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((NORMAL_SIZE, NORMAL_SIZE), Image.LANCZOS), dtype=np.float32) / 255
    h = (small * [0.3, 0.55, 0.15]).sum(2, keepdims=True)
    if inv:
        h = 1 - h
    h3 = np.repeat(h, 3, 2)
    h = gt.wrap_blur(h3, hblur)[..., 0]
    base = gt.wrap_blur(np.repeat(h[..., None], 3, 2), 24)[..., 0]
    h = h - base
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    s = strength * NORMAL_SIZE / 64
    nx, ny, nz = -dx * s, dy * s, np.ones_like(h)   # image rows run downwards, OpenGL normal maps have +Y up
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], 2) * 0.5 + 0.5
    Image.fromarray((n * 255 + 0.5).astype(np.uint8)).save(OUT / f"{name}_n.jpg", quality=90, subsampling=0)


def main():
    args = sys.argv[1:]
    post_only = "--post-only" in args
    seeds, names, i = {}, [], 0
    while i < len(args):
        a = args[i]
        if a == "--seed":
            k, v = args[i + 1].split("=")
            seeds[k] = int(v)
            i += 2
            continue
        if not a.startswith("--"):
            names.append(a)
        i += 1
    RAW.mkdir(parents=True, exist_ok=True)
    todo = names or [n for n in TEX if post_only or not (OUT / f"{n}_n.jpg").exists()]
    made = {}
    for n in todo:
        prompt = f"{TEX[n][0]}, {STYLE}"
        if not post_only:
            seed = seeds.get(n, random.randint(1, 2**31))
            wait_turn()
            gt.generate(n, prompt, seed, SIZE).save(RAW / f"{n}.png")
            made[n] = {"size": SIZE, "source_prompt": prompt, "seed": seed, "normal": f"{n}_n.jpg"}
        if (RAW / f"{n}.png").exists():
            process(n)
            print("  done", n)
    if made:  # read-modify-write right before saving (other generators share this file)
        man_path = OUT / "manifest.json"
        manifest = json.loads(man_path.read_text()) if man_path.exists() else {}
        manifest.update(made)
        man_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
    gt.previews([n for n in TEX if (OUT / f"{n}.jpg").exists()])


if __name__ == "__main__":
    main()
