#!/usr/bin/env bash
set -euo pipefail

# AC-1 verification script:
# Verifies SVC-001 starts with environment-based configuration and GET /health returns 200 HealthStatus.

PORT="${PORT:-18081}"
SERVICE_NAME="${SERVICE_NAME:-SVC-001}"

npm run build >/dev/null

PORT="$PORT" SERVICE_NAME="$SERVICE_NAME" node dist/server.js &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT

for _ in $(seq 1 20); do
  if curl -sf "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

HTTP_CODE=$(curl -s -o /tmp/svc001_health.json -w "%{http_code}" \
  -H "X-Correlation-Id: verify-ac1-001" \
  "http://127.0.0.1:${PORT}/health")

BODY=$(cat /tmp/svc001_health.json)
echo "GET /health -> HTTP ${HTTP_CODE}: ${BODY}"

if [ "$HTTP_CODE" -ne 200 ]; then
  echo "AC-1 FAILED: expected HTTP 200, got ${HTTP_CODE}" >&2
  exit 1
fi

if ! echo "$BODY" | grep -q '"status":"UP"'; then
  echo "AC-1 FAILED: expected status UP in HealthStatus body" >&2
  exit 1
fi

echo "AC-1 PASSED"
