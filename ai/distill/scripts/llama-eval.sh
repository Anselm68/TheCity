#!/bin/bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/../../.." && pwd)}"
# llama-eval.sh <gguf> <tag> [extra llama-server args...]: start llama-server on :8016, eval par3 (300) + par1 (60), stop server
G=$1; T=$2; shift 2; D=$ROOT/ai/distill
$D/scripts/llama-serve.sh $G 8016 "$@" > $D/logs/llama-server-$T.log 2>&1 &
P=$!; echo $P > $D/logs/llama-server.pid; echo $P > $D/logs/watch.pids
until curl -sf 127.0.0.1:8016/health >/dev/null; do sleep 2; kill -0 $P || exit 1; done
echo "server up, avail $(awk '/MemAvailable/{print int($2/1048576)}' /proc/meminfo) G"
cd $ROOT
LLM_URL=http://127.0.0.1:8016/v1 bun ai/distill/scripts/eval-dialog.ts 300 3 $T-par3 short > $D/logs/eval-$T-par3.log 2>&1
echo "par3 done, avail $(awk '/MemAvailable/{print int($2/1048576)}' /proc/meminfo) G"
LLM_URL=http://127.0.0.1:8016/v1 bun ai/distill/scripts/eval-dialog.ts 60 1 $T-par1 short > $D/logs/eval-$T-par1.log 2>&1
kill $P; : > $D/logs/watch.pids
grep -E "Wandzeit|Fehler|\|" $D/logs/eval-$T-par3.log; grep -E "Wandzeit|Antwortzeit|JSON|abgesch" $D/logs/eval-$T-par1.log
