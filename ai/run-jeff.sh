#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Startet den Jeff-Entscheidungsserver (open JEV) für TheCity auf 127.0.0.1:8013.
# Braucht ~10 GB freien (Unified-)Speicher – ggf. vorher ComfyUI beenden.
cd $ROOT/ai || exit 1
source jeff-venv/bin/activate
export HF_HUB_OFFLINE=1
echo "[$(date -Is)] Jeff startet" >> jeff.log
exec jeff-serve $ROOT/ai/models/Jeff-1.1-Qwen-4B --host 127.0.0.1 --port 8013 --commit off --compile \
  --ready-file $ROOT/ai/jeff.ready ${JEFF_EXTRA_ARGS:-} >> jeff.log 2>&1
