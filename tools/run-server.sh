#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Startet den TheCity-Server und startet ihn nach einem Absturz neu.
cd $ROOT || exit 1
while true; do
  echo "[$(date -Is)] Server startet" >> server.log
  "$HOME/.bun/bin/bun" run server/main.ts >> server.log 2>&1
  echo "[$(date -Is)] Server beendet (Code $?), Neustart in 5 s" >> server.log
  sleep 5
done
