#!/usr/bin/env bash
set -euo pipefail

: "${COMPOSE_PROJECT_NAME:?Set a disposable Compose project name}"
: "${WEB_PORT:?Set the smoke-test port}"
if [[ "$COMPOSE_PROJECT_NAME" != fitness-pizza-smoke* ]]; then
  echo "Smoke tests require a disposable fitness-pizza-smoke project" >&2
  exit 1
fi
finish() {
  status=$?
  if (( status != 0 )); then
    docker compose ps || true
    docker compose logs --tail 75 || true
  fi
  docker compose down --volumes
}
trap finish EXIT

SEED_DEMO=true docker compose up -d --no-build --wait --wait-timeout 120
base="http://127.0.0.1:$WEB_PORT"
curl --fail --silent --show-error "$base/" | grep -F '<title>Fitness Pizza</title>'
curl --fail --silent --show-error "$base/api/workouts" |
  node --input-type=module -e 'import fs from "node:fs"; const workouts = JSON.parse(fs.readFileSync(0, "utf8")); if (workouts.length !== 6 || !workouts.some(workout => workout.kind === "cardio") || !workouts.some(workout => workout.kind === "strength")) process.exit(1)'
curl --fail --silent --show-error "$base/api/goals" |
  node --input-type=module -e 'import fs from "node:fs"; const goals = JSON.parse(fs.readFileSync(0, "utf8")); if (goals.length !== 3) process.exit(1)'

if [[ "${1:-}" == --browser ]]; then
  BROWSER_TEST_URL="$base" npm run test:browser
fi
