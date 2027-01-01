#!/usr/bin/env bash
# Qwen4-35B-A3B (Q8_K_P) via llama.cpp: big text model (newspaper, oracle, figures) and dialogues.
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
M=${QWEN4_GGUF:-$ROOT/ai/models/qwen4-35b/Qwen4-35B-A3B-Uncensored-HauhauCS-Aggressive-Q8_K_P.gguf}
cd $ROOT/ai
while true; do
  avail=$(awk '/MemAvailable/ {print int($2/1048576)}' /proc/meminfo)
  if [ "$avail" -lt 72 ]; then echo "$(date '+%F %T') nur ${avail} GB frei – warte" >> qwen4.log; sleep 60; continue; fi
  echo "$(date '+%F %T') starte qwen4" >> qwen4.log
  $ROOT/ai/distill/ext/llama.cpp/build-cuda/bin/llama-server -m "$M" --host 127.0.0.1 --port 8018 -ngl 99 \
    -c 131072 -np 4 --jinja --reasoning off --alias qwen4-35b --no-webui --spec-type draft-mtp "$@" >> qwen4.log 2>&1
  echo "$(date '+%F %T') beendet (Code $?)" >> qwen4.log
  sleep 10
done
