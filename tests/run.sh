#!/usr/bin/env bash
# Starts a static server so the app is served under /<repo-dir>/ (validates sub-path-relative URLs),
# then runs the unit tests and the Playwright smoke tests. Usage: tests/run.sh [unit|smoke]
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PARENT=$(dirname "$ROOT")
BASE=$(basename "$ROOT")
PORT=${PORT:-4190}
WHAT=${1:-all}

cleanup() { [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null; }
trap cleanup EXIT INT TERM

STATUS=0
if [ "$WHAT" = "all" ] || [ "$WHAT" = "unit" ]; then
  node "$ROOT/tests/unit.mjs" || STATUS=$?
fi
if [ "$STATUS" -eq 0 ] && { [ "$WHAT" = "all" ] || [ "$WHAT" = "smoke" ]; }; then
  (cd "$PARENT" && exec python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1) &
  SERVER_PID=$!
  for _ in $(seq 1 50); do
    curl -s -o /dev/null "http://127.0.0.1:$PORT/$BASE/index.html" && break
    sleep 0.1
  done
  NODE_PATH=$(npm root -g) BASE_URL="http://127.0.0.1:$PORT/$BASE/" node "$ROOT/tests/smoke.mjs" || STATUS=$?
fi
exit $STATUS
