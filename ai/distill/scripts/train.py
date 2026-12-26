# LoRA SFT of Qwen3 on cleaned Gemma dialogues. Loss only on assistant tokens.
import os as _os
ROOT = _os.environ.get("THECITY_ROOT") or _os.path.abspath(_os.path.join(_os.path.dirname(__file__), "../../.."))
import json, math, os, random, sys, time, argparse, subprocess
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
import torch, torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import LoraConfig, get_peft_model
p = argparse.ArgumentParser()
p.add_argument("--model", default="Qwen/Qwen3-1.7B"); p.add_argument("--out", default=ROOT + "/ai/distill/ckpt-1.7b")
p.add_argument("--epochs", type=float, default=2); p.add_argument("--lr", type=float, default=2e-4)
p.add_argument("--tok_budget", type=int, default=12000)  # tokens per micro-batch (padded)
p.add_argument("--accum", type=int, default=2); p.add_argument("--maxlen", type=int, default=1536)
p.add_argument("--r", type=int, default=32); p.add_argument("--gc", type=int, default=1)
p.add_argument("--resume", type=int, default=1); p.add_argument("--min_avail", type=float, default=13); p.add_argument("--ck_every", type=int, default=100)
a = p.parse_args()
D = ROOT + "/ai/distill/data"
torch.manual_seed(0); random.seed(0)
tok = AutoTokenizer.from_pretrained(a.model)
def enc(ex):
    m = ex["messages"]
    prompt = tok.apply_chat_template(m[:2], tokenize=False, add_generation_prompt=True, enable_thinking=False)
    pi = tok(prompt, add_special_tokens=False)["input_ids"]; ti = tok(m[2]["content"] + "<|im_end|>\n", add_special_tokens=False)["input_ids"]
    return pi, ti
def load(f): 
    xs = [enc(json.loads(l)) for l in open(f, encoding="utf8")]
    n0 = len(xs); xs = [x for x in xs if len(x[0]) + len(x[1]) <= a.maxlen]
    print(f"{f}: {n0} -> {len(xs)} within maxlen", flush=True); return xs
tr, va = load(f"{D}/train.jsonl"), load(f"{D}/val.jsonl")
def batches(xs, shuffle):
    idx = sorted(range(len(xs)), key=lambda i: len(xs[i][0]) + len(xs[i][1]))
    bs, cur, mx = [], [], 0
    for i in idx:
        L = len(xs[i][0]) + len(xs[i][1])
        if cur and max(mx, L) * (len(cur) + 1) > a.tok_budget: bs.append(cur); cur, mx = [], 0
        cur.append(i); mx = max(mx, L)
    if cur: bs.append(cur)
    if shuffle: random.shuffle(bs)
    return bs
def collate(xs, b):
    L = max(len(xs[i][0]) + len(xs[i][1]) for i in b)
    ids = torch.full((len(b), L), tok.pad_token_id); lab = torch.full((len(b), L), -100); att = torch.zeros((len(b), L), dtype=torch.long)
    for k, i in enumerate(b):
        s = xs[i][0] + xs[i][1]; ids[k, :len(s)] = torch.tensor(s); att[k, :len(s)] = 1
        lab[k, len(xs[i][0]):len(s)] = torch.tensor(xs[i][1])
    return ids.cuda(), att.cuda(), lab.cuda()
model = AutoModelForCausalLM.from_pretrained(a.model, dtype=torch.bfloat16).cuda()
if a.gc: model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False}); model.enable_input_require_grads()
model.config.use_cache = False
model = get_peft_model(model, LoraConfig(r=a.r, lora_alpha=2 * a.r, lora_dropout=0.05, target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"], task_type="CAUSAL_LM"))
model.print_trainable_parameters()
inner = model.base_model.model  # Qwen3ForCausalLM
def loss_fn(ids, att, lab):
    h = inner.model(input_ids=ids, attention_mask=att).last_hidden_state
    h, y = h[:, :-1], lab[:, 1:]; m = y != -100
    logits = inner.lm_head(h[m]).float()
    return F.cross_entropy(logits, y[m], reduction="sum"), m.sum()
opt = torch.optim.AdamW([q for q in model.parameters() if q.requires_grad], lr=a.lr, weight_decay=0.0, betas=(0.9, 0.99))
nb = len(batches(tr, False)); total = int(nb * a.epochs / a.accum); warm = max(10, total // 30)
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / warm) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * min(1, s / total)))))
print(f"micro-batches/epoch {nb}, opt steps {total}", flush=True)
log = open(f"{a.out}.log.jsonl", "a"); os.makedirs(a.out, exist_ok=True)
def avail_gb():
    for l in open("/proc/meminfo"):
        if l.startswith("MemAvailable"): return int(l.split()[1]) / 1e6
@torch.no_grad()
def evaluate():
    model.eval(); S = N = 0
    for b in batches(va, False):
        l, n = loss_fn(*collate(va, b)); S += l.item(); N += n.item()
    model.train(); return S / N
t0 = time.time(); step = 0; ep = 0; done = False; accS = accN = 0; mb = 0; skip = 0
CK = a.out + "/resume"
if a.resume and os.path.exists(CK + "/state.pt"):
    from peft import set_peft_model_state_dict
    from safetensors.torch import load_file
    set_peft_model_state_dict(model, load_file(CK + "/adapter_model.safetensors"))
    st = torch.load(CK + "/state.pt", weights_only=False); opt.load_state_dict(st["opt"]); sched.load_state_dict(st["sched"])
    step, skip = st["step"], st["mb"]; mb = skip; t0 -= st["sec"]; print(f"resumed at step {step}, mb {skip}", flush=True)
def save_ck():
    os.makedirs(CK, exist_ok=True); model.save_pretrained(CK)
    torch.save({"opt": opt.state_dict(), "sched": sched.state_dict(), "step": step, "mb": mb, "sec": time.time() - t0}, CK + "/state.pt")
model.train()
while not done:
    for bi, b in enumerate(batches(tr, True)):
        if ep == 0 and bi < skip: continue
        l, n = loss_fn(*collate(tr, b)); (l / n / a.accum).backward(); accS += l.item(); accN += n.item(); mb += 1
        if mb % a.accum: continue
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step(); opt.zero_grad(set_to_none=True); step += 1
        if step % 10 == 0:
            r = {"step": step, "of": total, "loss": accS / accN, "lr": sched.get_last_lr()[0], "min": (time.time() - t0) / 60, "gpu_max_gb": torch.cuda.max_memory_allocated() / 1e9, "avail_gb": avail_gb()}
            accS = accN = 0; r["gpu_reserved_gb"] = torch.cuda.memory_reserved() / 1e9; torch.cuda.empty_cache()
            if step % 100 == 0 or step == total: r["val_loss"] = evaluate()
            print(json.dumps(r), flush=True); log.write(json.dumps(r) + "\n"); log.flush()
            if step % a.ck_every == 0: save_ck()
            if r["avail_gb"] < a.min_avail: print("LOW MEMORY - abort", flush=True); save_ck(); sys.exit(3)
        if step >= total: done = True; break
    ep += 1
r = {"final_val_loss": evaluate(), "min": (time.time() - t0) / 60, "gpu_max_gb": torch.cuda.max_memory_allocated() / 1e9}
print(json.dumps(r), flush=True); log.write(json.dumps(r) + "\n")
model.save_pretrained(a.out + "/adapter"); tok.save_pretrained(a.out + "/adapter")
merged = model.merge_and_unload(); merged.save_pretrained(a.out + "/merged", safe_serialization=True); tok.save_pretrained(a.out + "/merged")
print("saved", flush=True)
