#!/usr/bin/env python3
import os as _os
ROOT = _os.environ.get("THECITY_ROOT") or _os.path.abspath(_os.path.join(_os.path.dirname(__file__), "../.."))
"""Minimal OpenAI-compatible server for the distilled village-dialogue model.

  <repo>/ai/distill-venv/bin/python <repo>/ai/distill/serve.py [--model DIR] [--port 8015]
  (or env DORF_MODEL / DORF_PORT; 4B: --model <repo>/ai/distill/qwen3-4b-dorf)

POST /v1/chat/completions  {"model":"dorf-dialog","messages":[...],"max_tokens":N,"temperature":T}
GET  /v1/models, /health
Binds 127.0.0.1 only. Requests arriving together are batched (up to --max-batch) into one
generate() call; per-request temperature and max_tokens are honoured. Qwen3 thinking is always off.
"""
import argparse, json, os, queue, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM, LogitsProcessor, LogitsProcessorList

ap = argparse.ArgumentParser()
ap.add_argument("--model", default=os.environ.get("DORF_MODEL", ROOT + "/ai/distill/qwen3-1.7b-dorf"))  # 4B: --model .../qwen3-4b-dorf
ap.add_argument("--port", type=int, default=int(os.environ.get("DORF_PORT", 8015)))
ap.add_argument("--name", default="dorf-dialog")
ap.add_argument("--max-batch", type=int, default=8)
ap.add_argument("--window-ms", type=float, default=15)
args = ap.parse_args()

tok = AutoTokenizer.from_pretrained(args.model)
tok.padding_side = "left"
model = AutoModelForCausalLM.from_pretrained(args.model, dtype=torch.bfloat16).cuda().eval()
EOS = [tok.convert_tokens_to_ids("<|im_end|>"), tok.eos_token_id]


class RowTemp(LogitsProcessor):
    """per-row temperature; rows with temperature 0 become greedy (huge scaling)."""
    def __init__(self, t): self.t = t
    def __call__(self, ids, scores): return scores / self.t


class RowMax(LogitsProcessor):
    """force EOS once a row has used its own max_tokens."""
    def __init__(self, plen, mx): self.plen, self.mx = plen, mx
    def __call__(self, ids, scores):
        n = ids.shape[1] - self.plen
        done = self.mx <= n
        if done.any():
            scores[done] = float("-inf"); scores[done, EOS[0]] = 0
        return scores


q: "queue.Queue[dict]" = queue.Queue()


def run_batch(jobs):
    prompts = [tok.apply_chat_template(j["messages"], tokenize=False, add_generation_prompt=True, enable_thinking=False) for j in jobs]
    enc = tok(prompts, return_tensors="pt", padding=True, add_special_tokens=False).to("cuda")
    plen = enc["input_ids"].shape[1]
    temps = torch.tensor([max(j["temperature"], 1e-4) for j in jobs], device="cuda").unsqueeze(1)
    mx = torch.tensor([j["max_tokens"] for j in jobs], device="cuda")
    greedy = all(j["temperature"] <= 0 for j in jobs)
    with torch.inference_mode():
        out = model.generate(**enc, max_new_tokens=int(mx.max()), do_sample=not greedy, temperature=1.0, top_p=max(j["top_p"] for j in jobs), top_k=0,
                             logits_processor=LogitsProcessorList([RowTemp(temps), RowMax(plen, mx)]), eos_token_id=EOS, pad_token_id=tok.pad_token_id)
    for k, j in enumerate(jobs):
        g = out[k, plen:].tolist()
        n = len(g); finish = "length"
        for i, t in enumerate(g):
            if t in EOS:
                n = i; finish = "stop" if i < j["max_tokens"] else "length"; break
        g = g[:min(n, j["max_tokens"])]
        j["result"] = (tok.decode(g, skip_special_tokens=True).strip(), finish, int(enc["attention_mask"][k].sum()), len(g))
        j["ev"].set()


def worker():
    while True:
        jobs = [q.get()]
        t_end = time.time() + args.window_ms / 1000
        while len(jobs) < args.max_batch:
            try: jobs.append(q.get(timeout=max(0, t_end - time.time())))
            except queue.Empty: break
        try: run_batch(jobs)
        except Exception as e:  # never leave a client hanging
            for j in jobs: j["result"] = e; j["ev"].set()


class H(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_GET(self):
        if self.path.startswith("/v1/models"): self._send(200, {"object": "list", "data": [{"id": args.name, "object": "model", "owned_by": "local"}]})
        elif self.path.startswith("/health"): self._send(200, {"ok": True, "queue": q.qsize()})
        else: self._send(404, {"error": "not found"})

    def do_POST(self):
        if not self.path.startswith("/v1/chat/completions"): return self._send(404, {"error": "not found"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))))
            job = {"messages": body["messages"], "max_tokens": int(body.get("max_tokens") or 512), "temperature": float(body.get("temperature", 0.85)),
                   "top_p": float(body.get("top_p", 1.0)), "ev": threading.Event()}
        except Exception as e:
            return self._send(400, {"error": f"bad request: {e}"})
        t0 = time.time(); q.put(job); job["ev"].wait()
        r = job["result"]
        if isinstance(r, Exception): return self._send(500, {"error": str(r)})
        text, finish, pt, ct = r
        self._send(200, {"id": "chatcmpl-" + uuid.uuid4().hex[:12], "object": "chat.completion", "created": int(t0), "model": args.name,
                         "choices": [{"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": finish}],
                         "usage": {"prompt_tokens": pt, "completion_tokens": ct, "total_tokens": pt + ct}})

    def log_message(self, *a): pass


threading.Thread(target=worker, daemon=True).start()
print(f"dorf-dialog serving {args.model} on http://127.0.0.1:{args.port}/v1", flush=True)
ThreadingHTTPServer(("127.0.0.1", args.port), H).serve_forever()
