#!/usr/bin/env bash
# Builds the image, then checks health, persistence across a restart and the non-root user.
# Usage: scripts/docker-smoke.sh [image-tag]   (extra `docker build` flags via DOCKER_BUILD_FLAGS; SKIP_BUILD=1 reuses the tag)
set -euo pipefail
TAG="${1:-timebly:test}"
NAME="timebly-smoke"
VOL="timebly-smoke-data"
PORT="${SMOKE_PORT:-18080}"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; docker volume rm "$VOL" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

if [ -z "${SKIP_BUILD:-}" ]; then
  # shellcheck disable=SC2086
  docker build ${DOCKER_BUILD_FLAGS:-} -t "$TAG" .
fi
docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" -v "$VOL:/data" "$TAG" >/dev/null

wait_ok() {
  for _ in $(seq 1 30); do
    if curl -fs "http://127.0.0.1:$PORT/healthz" >/dev/null; then return 0; fi
    sleep 1
  done
  docker logs "$NAME"
  echo "health check failed" >&2
  return 1
}
wait_ok
test "$(curl -fs "http://127.0.0.1:$PORT/healthz")" = '{"ok":true}'
# Capture before grepping: with pipefail, `curl | grep -q` fails when grep exits early.
html="$(curl -fs "http://127.0.0.1:$PORT/")"
grep -q '<title>Timebly</title>' <<<"$html"

ID="00000000-0000-4000-8000-000000000001"
curl -fs -X POST "http://127.0.0.1:$PORT/api/sync/push" -H 'content-type: application/json' -d '{
  "clientId": "smoke",
  "ops": [{"opId": "00000000-0000-4000-8000-0000000000aa", "hlc": "0mx4ffatc:0000:smoke", "entity": "task", "id": "'"$ID"'",
           "fields": {"date": "2026-12-01", "title": "Smoke test", "lengthMin": 30, "color": "sky", "createdAt": "2026-12-01T09:00:00.000Z"}}]
}' >/dev/null

docker restart "$NAME" >/dev/null
wait_ok
pulled="$(curl -fs "http://127.0.0.1:$PORT/api/sync/pull?since=0")"
grep -q '"Smoke test"' <<<"$pulled"

test "$(docker exec "$NAME" id -u)" != "0"
echo "image size: $(docker image inspect "$TAG" --format '{{.Size}}' | awk '{printf "%.0f MB", $1/1000/1000}')"
echo "smoke test passed"
