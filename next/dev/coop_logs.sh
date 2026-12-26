#!/bin/sh
# Runs logged co-op missions side by side, one log file per game:  sh dev/coop_logs.sh <out dir> <level:seed> ...
# e.g. sh dev/coop_logs.sh /tmp/coop-logs normal:1 normal:2 hard:1      (then read <out dir>/<level>-<seed>.log)
out="$1"; shift
mkdir -p "$out"
for job in "$@"; do
  lv="${job%%:*}"; seed="${job##*:}"
  node "$(dirname "$0")/coop.js" --one "$lv" "$seed" --log > "$out/$lv-$seed.log" 2>&1 &
done
wait
