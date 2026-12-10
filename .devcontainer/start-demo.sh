#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
# Keep the same database password when this Codespace restarts.
env_file=.env.codespaces
if [[ ! -s "$env_file" ]]; then
  password=$(node -p "require('node:crypto').randomBytes(24).toString('hex')")
  (umask 077; printf 'POSTGRES_PASSWORD=%s\n' "$password" > "$env_file")
fi

compose=(docker compose --project-name fitness-pizza-codespaces --env-file "$env_file")
export SEED_DEMO=true
"${compose[@]}" up --build -d --wait --wait-timeout 120
printf 'Fitness Pizza is ready. Open port 8080 in the Ports tab.\n'
