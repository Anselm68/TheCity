#!/bin/bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/../../.." && pwd)}"
# kills PIDs listed in $1 (one per line) if MemAvailable < 15.5 GB; logs min avail
F=$1; LOG=$ROOT/ai/distill/logs/memwatch.log; MIN=999
while true; do
  a=$(awk '/MemAvailable/{print int($2/1048576*10)/10}' /proc/meminfo)
  if awk "BEGIN{exit !($a < $MIN)}"; then MIN=$a; echo "$(date +%T) new min avail ${a}G" >> $LOG; fi
  if awk "BEGIN{exit !($a < 15.5)}"; then
    for p in $(cat $F 2>/dev/null); do kill -TERM $p 2>/dev/null && echo "$(date +%T) LOW ${a}G killed $p" >> $LOG; done
  fi
  sleep 2
done
