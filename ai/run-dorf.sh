#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Destilliertes Dialogmodell (Qwen3-4B q4_K_M, "dorf-dialog") über llama-server auf 127.0.0.1:8016.
# Startet neu, wenn es abstürzt; wartet, solange weniger als 8 GB Speicher verfügbar sind.
cd $ROOT/ai
while true; do
  avail=$(awk '/MemAvailable/ {print int($2/1048576)}' /proc/meminfo)
  if [ "$avail" -lt 8 ]; then echo "$(date '+%F %T') nur ${avail} GB frei – warte" >> dorf.log; sleep 60; continue; fi
  echo "$(date '+%F %T') starte dorf-dialog" >> dorf.log
  $ROOT/ai/distill/scripts/llama-serve.sh $ROOT/ai/distill/gguf/dorf-4b-q4_k_m.gguf 8016 >> dorf.log 2>&1
  echo "$(date '+%F %T') beendet (Code $?)" >> dorf.log
  sleep 10
done
