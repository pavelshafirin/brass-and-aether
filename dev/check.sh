#!/bin/sh
# One command to check a checkout before committing or after a merge: syntax, data files in step, every fixed map
# builds, a short AI game on each map (no exception, no NaN positions) and a quick sustain bench (dev/r2_sustain.js).
# Needs node and python3 on PATH.
#   sh dev/check.sh [minutes per soak game, default 6]
cd "$(dirname "$0")/.." || exit 1
M="${1:-6}"; fail=0
for f in *.js dev/*.js; do node --check "$f" || fail=1; done
python3 -c "import json,sys;a=json.load(open('data.json'));s=open('data.js').read();ok=a==json.loads(s[s.index('{'):s.rindex('}')+1]);print('data.js == data.json:',ok);sys.exit(0 if ok else 1)" || fail=1
node -e '
const fs=require("fs"),vm=require("vm");
globalThis.GAME_DATA=JSON.parse(fs.readFileSync("data.json","utf8"));globalThis.self=globalThis;
vm.runInThisContext(fs.readFileSync("sim_bundle.js","utf8"),{filename:"sim_bundle.js"});
const {MAPS,FIXED_MAPS,build_fixed_map}=SIM;let bad=0;
for(const id of Object.keys(FIXED_MAPS)){let e;try{e=build_fixed_map(id).errors||[]}catch(x){e=[String(x)]}
  if(e.length){bad++;console.log("map",id,"ERRORS:",e.join("; "))}}
console.log("fixed maps:",Object.keys(FIXED_MAPS).join(" "),bad?"("+bad+" with errors)":"all build clean");process.exit(bad?1:0)' || fail=1
for spec in "CF 2" "IE 2" "RG 2" "TS 3" "FB 4" "TF 4" "HX 4"; do
  set -- $spec
  out=$(node dev/soak.js . "$1" "$2" "$M" 5 2>&1 | tail -3); echo "$out" | tail -1
  echo "$out" | grep -q '"nan":0' || { echo "SOAK FAILED on $1"; echo "$out"; fail=1; }
done
# healing across several fights (a measurement, not a pass/fail check: compare it with the previous commit)
node dev/r2_sustain.js . --reps 1 --pauses 0,20 --case surgeon || fail=1
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit $fail
