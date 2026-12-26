#!/bin/bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/../../.." && pwd)}"
# usage: llama-serve.sh <gguf> [port=8016] [extra args...]  -- dorf-dialog via llama.cpp llama-server (loopback only)
M=$1; P=${2:-8016}; shift 2
exec $ROOT/ai/distill/ext/llama.cpp/build-cuda/bin/llama-server -m "$M" --host 127.0.0.1 --port $P -ngl 99 -c 12288 -np 3 \
  --jinja --reasoning off --top-k 0 --top-p 1 --min-p 0 --alias dorf-dialog --no-webui "$@"
