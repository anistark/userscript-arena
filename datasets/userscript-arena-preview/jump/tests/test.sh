#!/bin/bash
# Score /app/answer.json on the live site and write /logs/verifier/reward.json (see harness/verify.mjs).
set -uo pipefail
mkdir -p /logs/verifier
node /tests/harness/verify.mjs --config /tests/task.json --answer /app/answer.json --out /logs/verifier
if [ ! -s /logs/verifier/reward.json ]; then
  echo '{"reward": 0, "event_share": 0, "harness_error": 1}' > /logs/verifier/reward.json
fi
