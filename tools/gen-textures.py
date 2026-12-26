#!/usr/bin/env python3
"""TheCity – generates seamless albedo textures with FLUX.2 klein via the local ComfyUI.

Usage:
  python3 -I tools/gen-textures.py                 # generate all missing textures
  python3 -I tools/gen-textures.py grass cobble    # (re)generate only these
  python3 -I tools/gen-textures.py --post-only     # redo post-processing from data/tex-raw
  python3 -I tools/gen-textures.py --seed grass=123 grass

One prompt at a time (shared machine). Raw images go to data/tex-raw/<name>.png,
final textures to client/assets/tex/<name>.jpg (+ manifest.json).
"""
import json, sys, time, urllib.request, urllib.parse, random
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "tex-raw"
OUT = ROOT / "client" / "assets" / "tex"
COMFY = "http://localhost:8188"
SIZE = 1024

STYLE = ("seamless tileable texture, flat top-down orthographic view, even soft diffuse lighting, "
         "no shadows, no perspective, no horizon, fills the entire frame edge to edge, "
         "hand-painted miniature diorama style, painterly, soft warm natural colours, high detail")

# name: (subject prompt, target mean luminance, structured pattern?)
TEX = {
    "grass":        ("lush short green lawn grass, small blades, subtle colour variation", 0.42, False),
    "meadow":       ("green meadow grass with tiny scattered white and yellow wildflowers and clover", 0.45, False),
    "forest_floor": ("forest floor with moss, pine needles, small fallen leaves and twigs", 0.33, False),
    "dirt_road":    ("uniform patch of bare packed brown earth with fine gravel and small pebbles, dry soil, random isotropic pattern without stripes", 0.45, False),
    "cobble":       ("top view of a cobblestone pavement made of small round domed grey and beige river stones, like a medieval street, densely packed, sand in the joints, uniform everywhere", 0.45, False),
    "field_soil":   ("dark brown ploughed farmland soil with straight evenly spaced parallel furrows running vertically across the whole image, uniform", 0.36, True),
    "field_wheat":  ("dense uniform ripe golden wheat ears and stalks seen from directly above, evenly distributed, random isotropic", 0.55, False),
    "sand":         ("fine light river sand with tiny pebbles", 0.62, False),
    "rock":         ("weathered grey granite rock surface with cracks and lichen", 0.45, False),
    "snow":         ("fresh soft snow surface, gentle bumps, slightly blue-white", 0.82, False),
    "riverbed":     ("smooth river pebbles and stones of brown and grey colours", 0.40, False),
    "roof_tiles":   ("uniform red-brown clay beaver-tail roof tiles in neat overlapping horizontal rows, slightly weathered, evenly lit", 0.38, True),
    "roof_slate":   ("uniform grey-blue natural slate roof shingles in neat overlapping horizontal rows, evenly lit, same tone everywhere", 0.38, True),
    "roof_thatch":  ("thatched straw roof, dense golden straw bundles", 0.50, False),
    "plaster":      ("uniform warm off-white lime plaster wall surface, fine grain, very subtle trowel marks, evenly lit", 0.78, False),
    "timber_frame": ("dark oak wood beam surface, straight horizontal wood grain", 0.28, False),
    "wood_planks":  ("weathered brown wooden planks, vertical boards with thin gaps", 0.40, True),
    "stone_wall":   ("rough fieldstone masonry wall, irregular stones with mortar", 0.45, True),
    "bark":         ("oak tree bark with vertical furrows", 0.33, False),
    "foliage":      ("dense green tree leaves cluster, many small overlapping leaves", 0.38, False),
}


def post_json(path, data):
    req = urllib.request.Request(COMFY + path, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))


def get_json(path):
    return json.load(urllib.request.urlopen(COMFY + path, timeout=30))


def workflow(prompt, seed, size, steps=4):
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "flux-2-klein-9b-fp8.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_8b_fp8mixed.safetensors", "type": "flux2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae.safetensors"}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": size, "height": size, "batch_size": 1}},
        "6": {"class_type": "Flux2Scheduler", "inputs": {"steps": steps, "width": size, "height": size}},
        "7": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "8": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "9": {"class_type": "BasicGuider", "inputs": {"model": ["1", 0], "conditioning": ["4", 0]}},
        "10": {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["8", 0], "guider": ["9", 0], "sampler": ["7", 0], "sigmas": ["6", 0], "latent_image": ["5", 0]}},
        "11": {"class_type": "VAEDecode", "inputs": {"samples": ["10", 0], "vae": ["3", 0]}},
        "12": {"class_type": "SaveImage", "inputs": {"images": ["11", 0], "filename_prefix": "thecity_tex"}},
    }


def generate(name, prompt, seed, size=SIZE):
    """Queue one prompt, wait, download the image. Returns PIL image."""
    pid = post_json("/prompt", {"prompt": workflow(prompt, seed, size)})["prompt_id"]
    t0 = time.time()
    while True:
        time.sleep(1.5)
        h = get_json(f"/history/{pid}")
        if pid in h:
            entry = h[pid]
            st = entry.get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI error for {name}: {json.dumps(st)[:600]}")
            outs = entry.get("outputs", {})
            for o in outs.values():
                for img in o.get("images", []):
                    q = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img["subfolder"], "type": img["type"]})
                    data = urllib.request.urlopen(f"{COMFY}/view?{q}", timeout=60).read()
                    from io import BytesIO
                    print(f"  {name}: {time.time() - t0:.1f}s")
                    return Image.open(BytesIO(data)).convert("RGB")
            if st.get("completed"):
                raise RuntimeError(f"no image for {name}")
        if time.time() - t0 > 600:
            raise TimeoutError(name)


# ---------- post-processing ----------

def blur(a, r):
    img = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))
    return np.asarray(img.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255


def wrap_blur(a, r):
    """Gaussian blur with wrap-around (pad by tiling)."""
    h, w = a.shape[:2]
    p = int(r * 3)
    big = np.pad(a, ((p, p), (p, p), (0, 0)), mode="wrap")
    return blur(big, r)[p:p + h, p:p + w]


def make_seamless(a, band=0.22):
    """Offset by half and feather-blend with the original. Weight of the original is 1 in the middle and
    falls to 0 at the edges (where its seams are); the shifted copy fills in. Uses a narrow band so
    structured patterns ghost as little as possible."""
    h, w = a.shape[:2]
    sh = np.roll(np.roll(a, h // 2, 0), w // 2, 1)

    def ramp(n):
        x = np.arange(n) / (n - 1)
        d = np.minimum(x, 1 - x)  # 0 at edges, 0.5 in centre
        t = np.clip(d / band, 0, 1)
        return t * t * (3 - 2 * t)

    wy, wx = ramp(h)[:, None], ramp(w)[None, :]
    m = np.minimum(wy, wx)[..., None]
    # histogram-preserving-ish: blend in a way that keeps local contrast (variance-correct)
    mean = a.mean(axis=(0, 1), keepdims=True)
    out = m * (a - mean) + (1 - m) * (sh - mean)
    norm = np.sqrt(m ** 2 + (1 - m) ** 2)  # restore contrast lost by averaging
    return out / norm + mean


def _cut_path(err, lo, hi):
    """Min-error vertical path (one column per row) through err[:, lo:hi] (dynamic programming)."""
    e = err[:, lo:hi]
    h, w = e.shape
    cost = e.copy()
    back = np.zeros((h, w), dtype=np.int64)
    for y in range(1, h):
        prev = cost[y - 1]
        left = np.r_[np.inf, prev[:-1]]
        right = np.r_[prev[1:], np.inf]
        stack = np.stack([left, prev, right])
        idx = stack.argmin(0)
        cost[y] += stack[idx, np.arange(w)]
        back[y] = np.arange(w) + idx - 1
    path = np.zeros(h, dtype=np.int64)
    path[-1] = cost[-1].argmin()
    for y in range(h - 1, 0, -1):
        path[y - 1] = back[y, path[y]]
    return path + lo


def make_seamless_cut(a, band=0.14, feather=3):
    """Graph-cut style seamless: shift by half (seams now form a cross in the middle), then put the
    (continuous) original back in a cross-shaped region around the middle whose borders follow
    minimum-error paths, so the transitions are hidden in places where both images agree."""
    h, w = a.shape[:2]
    sh = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    err = ((a - sh) ** 2).sum(2)
    cx, cy, bw, bh = w // 2, h // 2, int(w * band), int(h * band)
    # vertical strip around cx
    lp = _cut_path(err, cx - bw, cx - bw // 4)
    rp = _cut_path(err, cx + bw // 4, cx + bw)
    xs = np.arange(w)[None, :]
    mv = (xs >= lp[:, None]) & (xs <= rp[:, None])
    # horizontal strip around cy (transpose)
    tp = _cut_path(err.T, cy - bh, cy - bh // 4)
    bp = _cut_path(err.T, cy + bh // 4, cy + bh)
    ys = np.arange(h)[:, None]
    mh = (ys >= tp[None, :]) & (ys <= bp[None, :])
    m = (mv | mh).astype(np.float32)[..., None]
    if feather:
        m = blur(np.repeat(m, 3, 2), feather)[..., :1]
    return m * a + (1 - m) * sh


def make_seamless_rows(a, feather=3):
    """For textures made of horizontal rows (roof tiles, slate, thatch): make it tile vertically by
    cropping to the height whose last rows best match the first rows (a whole number of rows),
    then stretch back; horizontally use a single min-error vertical cut so rows stay aligned."""
    h, w = a.shape[:2]
    lum = a.mean(2)
    band = 24
    top = lum[:band]
    best, bh = 1e9, h
    for hh in range(int(h * 0.75), h - band):
        d = ((lum[hh:hh + band] - top) ** 2).mean()
        if d < best:
            best, bh = d, hh
    a = np.asarray(Image.fromarray((np.clip(a[:bh], 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS), dtype=np.float32) / 255
    sh = np.roll(a, w // 2, 1)
    err = ((a - sh) ** 2).sum(2)
    cx, bw = w // 2, int(w * 0.14)
    lp = _cut_path(err, cx - bw, cx - bw // 4)
    rp = _cut_path(err, cx + bw // 4, cx + bw)
    xs = np.arange(w)[None, :]
    m = ((xs >= lp[:, None]) & (xs <= rp[:, None])).astype(np.float32)[..., None]
    if feather:
        m = blur(np.repeat(m, 3, 2), feather)[..., :1]
    out = m * a + (1 - m) * sh
    # vertical tiling: roll by half and put the continuous image back in a horizontal strip whose
    # borders follow min-error paths (these tend to run along the gaps between rows)
    sv = np.roll(out, h // 2, 0)
    err = ((out - sv) ** 2).sum(2)
    cy, bh = h // 2, int(h * 0.2)
    tp = _cut_path(err.T, cy - bh, cy - bh // 4)
    bp = _cut_path(err.T, cy + bh // 4, cy + bh)
    ys = np.arange(h)[:, None]
    m = ((ys >= tp[None, :]) & (ys <= bp[None, :])).astype(np.float32)[..., None]
    if feather:
        m = blur(np.repeat(m, 3, 2), feather)[..., :1]
    return m * out + (1 - m) * sv


ROWS = {"roof_tiles", "roof_slate", "roof_thatch"}
COLS = {"field_soil", "wood_planks"}


def flatten_lowfreq(a, strength=0.75, r=96):
    """Remove large-scale brightness blotches (keep colour), wrap-aware."""
    lum = a.mean(axis=2, keepdims=True)
    low = wrap_blur(np.repeat(lum, 3, 2), r)[..., :1]
    return a - strength * (low - lum.mean())


CONTRAST = {"snow": 0.045, "plaster": 0.035, "sand": 0.07}


def normalize(a, target, sat=1.0, contrast=0.11):
    lum = (a * [0.2126, 0.7152, 0.0722]).sum(2, keepdims=True)
    # gentle contrast normalization: std of luminance ~0.11
    std = lum.std() + 1e-6
    k = np.clip(contrast / std, 0.3, 1.4)
    a = (a - lum.mean()) * k + lum.mean()
    lum = (a * [0.2126, 0.7152, 0.0722]).sum(2, keepdims=True)
    a = a * (target / (lum.mean() + 1e-6))
    # saturation adjust
    lum = (a * [0.2126, 0.7152, 0.0722]).sum(2, keepdims=True)
    a = lum + (a - lum) * sat
    return np.clip(a, 0, 1)


def process(name):
    prompt, target, structured = TEX[name]
    img = Image.open(RAW / f"{name}.png").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    a = np.asarray(img, dtype=np.float32) / 255
    # remove large blotches first (non-wrapped is fine here), so the two halves match in brightness
    lum = a.mean(2, keepdims=True)
    low = blur(np.repeat(lum, 3, 2), 80)[..., :1]
    a = a - (0.7 if structured else 0.9) * (low - lum.mean())
    if name in ROWS:
        a = make_seamless_rows(a)
    elif name in COLS:
        a = make_seamless_rows(a.transpose(1, 0, 2)).transpose(1, 0, 2)
    else:
        a = make_seamless_cut(a)
    a = flatten_lowfreq(a, 0.5)
    a = normalize(a, target, sat=0.92, contrast=CONTRAST.get(name, 0.11))
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(OUT / f"{name}.jpg", quality=88, subsampling=0)


def previews(names):
    sp = Path("/tmp/claude-1001/s/436387090875/scratchpad")
    sp.mkdir(parents=True, exist_ok=True)
    tiles = []
    for n in names:
        t = Image.open(OUT / f"{n}.jpg").resize((256, 256), Image.LANCZOS)
        big = Image.new("RGB", (768, 768))
        for i in range(3):
            for j in range(3):
                big.paste(t, (i * 256, j * 256))
        tiles.append((n, big.resize((384, 384), Image.LANCZOS)))
    cols = 5
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 392, rows * 410), (30, 30, 30))
    from PIL import ImageDraw
    d = ImageDraw.Draw(sheet)
    for k, (n, t) in enumerate(tiles):
        x, y = (k % cols) * 392 + 4, (k // cols) * 410 + 22
        sheet.paste(t, (x, y))
        d.text((x, y - 16), n, fill=(255, 255, 255))
    sheet.save(sp / "tex-sheet.jpg", quality=85)
    print("sheet:", sp / "tex-sheet.jpg")


def main():
    args = sys.argv[1:]
    post_only = "--post-only" in args
    seeds = {}
    names = []
    i = 0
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
    OUT.mkdir(parents=True, exist_ok=True)
    man_path = OUT / "manifest.json"
    manifest = json.loads(man_path.read_text()) if man_path.exists() else {}
    todo = names or [n for n in TEX if post_only or not (RAW / f"{n}.png").exists()]
    for n in todo:
        prompt = f"{TEX[n][0]}, {STYLE}"
        if not post_only:
            seed = seeds.get(n, random.randint(1, 2**31))
            for size in (SIZE, 768):
                try:
                    generate(n, prompt, seed, size).save(RAW / f"{n}.png")
                    break
                except Exception as e:  # noqa
                    print("  retry smaller:", e)
                    time.sleep(20)
            manifest[n] = {"size": SIZE, "source_prompt": prompt, "seed": seed}
        if (RAW / f"{n}.png").exists():
            process(n)
    man_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
    previews([n for n in TEX if (OUT / f"{n}.jpg").exists()])


if __name__ == "__main__":
    main()
