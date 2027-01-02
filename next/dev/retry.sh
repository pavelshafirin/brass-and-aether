#!/bin/bash
# Run a check; if the test browser crashed under it (dev/ffx.js ends a tool with exit code 75 then), say so and run it
# once more. Any other exit code is passed through unchanged.
#   dev/retry.sh node dev/lockstep_ff.js --base http://127.0.0.1:8640/ --ports 9770,9771 --secs 50
"$@"
code=$?
if [ "$code" -eq 75 ]; then
  echo "retry.sh: test browser crashed, run again" >&2
  "$@"
  code=$?
  [ "$code" -eq 75 ] && echo "retry.sh: the test browser crashed again" >&2
fi
exit $code
