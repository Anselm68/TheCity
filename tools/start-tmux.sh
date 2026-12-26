#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Startet den Server in der tmux-Sitzung "thecity-sim", falls sie noch nicht läuft.
tmux has-session -t thecity-sim 2>/dev/null || tmux new-session -d -s thecity-sim $ROOT/tools/run-server.sh
# [Dorfdialog] destilliertes Dialogmodell
tmux has-session -t thecity-dorf 2>/dev/null || tmux new-session -d -s thecity-dorf $ROOT/ai/run-dorf.sh
