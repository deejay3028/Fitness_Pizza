#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOY_DIR:?Set DEPLOY_DIR to the absolute deployment directory}"
: "${IMAGE_ARCHIVE:?Set IMAGE_ARCHIVE to the verified release tarball}"
: "${RELEASE_SHA:?Set RELEASE_SHA to the verified release commit}"
if [[ "$DEPLOY_DIR" != /* || ! -f "$DEPLOY_DIR/.env" ]]; then
  echo "DEPLOY_DIR must be an absolute directory containing .env" >&2
  exit 1
fi
if [[ ! "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ || ! -f "$IMAGE_ARCHIVE" ]]; then
  echo "Expected a full commit SHA and an existing release archive" >&2
  exit 1
fi

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
compose=(docker compose --project-name fitness-pizza-production --project-directory "$root"
  --file "$root/docker-compose.yml" --env-file "$DEPLOY_DIR/.env")
export API_IMAGE="fitness-pizza-api:$RELEASE_SHA"
export WEB_IMAGE="fitness-pizza-web:$RELEASE_SHA"
export SEED_DEMO=false

docker load --input "$IMAGE_ARCHIVE"
docker image inspect "$API_IMAGE" "$WEB_IMAGE" >/dev/null
if "${compose[@]}" up -d --no-build --wait --wait-timeout 120; then
  printf 'API_IMAGE=%s\nWEB_IMAGE=%s\n' "$API_IMAGE" "$WEB_IMAGE" >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
else
  "${compose[@]}" ps
  "${compose[@]}" logs --tail 75
  exit 1
fi
