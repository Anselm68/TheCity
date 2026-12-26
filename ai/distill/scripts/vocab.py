# Language-quality proxy: share of words in dialogue text never seen anywhere in train.jsonl.
# usage: python vocab.py eval/<tag>-rows.json [...]   (prints gemma + student rate per file, and samples)
import os as _os
ROOT = _os.environ.get("THECITY_ROOT") or _os.path.abspath(_os.path.join(_os.path.dirname(__file__), "../../.."))
import json, re, sys, random
W = re.compile(r"[A-Za-zÄÖÜäöüß]+")
voc = set()
for l in open(ROOT + "/ai/distill/data/train.jsonl", encoding="utf8"):
    for m in json.loads(l)["messages"]: voc.update(w.lower() for w in W.findall(m["content"]))
dic = {w.strip().lower() for w in open("/usr/share/dict/ngerman", encoding="utf8", errors="ignore")}
def texts(out):
    s = re.sub(r"^```(json)?|```$", "", (out or "").strip()).strip()
    try: return [str(z.get("text", "")) for z in json.loads(s)["zeilen"]]
    except Exception: return re.findall(r'"text"\s*:\s*"((?:[^"\\]|\\.)*)"', s)
for f in sys.argv[1:]:
    rows = json.load(open(f))
    for k in ("gemma", "student"):
        ws = [w for r in rows for t in texts(r[k]) for w in W.findall(t)]
        unk = [w for w in ws if w.lower() not in voc]
        random.seed(1); ex = random.sample(sorted(set(unk)), min(12, len(set(unk))))
        bad = [w for w in unk if w.lower() not in dic]  # also not in the system German word list -> likely invented/misspelt
        random.seed(1); exb = random.sample(sorted(set(bad)), min(12, len(set(bad))))
        print(f"{f} {k}: unknown-vs-train {len(unk)}/{len(ws)} = {100*len(unk)/max(1,len(ws)):.2f}%  e.g. {', '.join(ex)}")
        print(f"    ...and not in ngerman dict: {len(bad)} = {100*len(bad)/max(1,len(ws)):.2f}%  e.g. {', '.join(exb)}")
