#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Startet den Server in der tmux-Sitzung "thecity-sim", falls sie noch nicht läuft.
tmux has-session -t thecity-sim 2>/dev/null || tmux new-session -d -s thecity-sim $ROOT/tools/run-server.sh
# [Dorfdialog] destilliertes Dialogmodell
# [Qwen4] since 2026-12-28 the big model does text + dialogues; the old dialogue model: ai/run-dorf.sh (session thecity-dorf)
tmux has-session -t thecity-qwen4 2>/dev/null || tmux new-session -d -s thecity-qwen4 $ROOT/ai/run-qwen4.sh
