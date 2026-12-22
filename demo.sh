#!/usr/bin/env bash
# searce flow demo helper.
#   ./demo.sh          start everything, load fresh demo data, open the browser
#   ./demo.sh reset    put the data back to the demo starting point (between demos)
#   ./demo.sh stop     stop the containers (data is kept)
set -euo pipefail
cd "$(dirname "$0")"

URL="http://localhost:5173"

ensure_docker() {
  if docker info >/dev/null 2>&1; then return; fi
  if command -v colima >/dev/null 2>&1; then
    echo "Starting Docker (colima)…"
    colima start >/dev/null || { echo "colima could not start Docker. Try 'colima start' yourself to see why." >&2; exit 1; }
  else
    echo "Docker is not running. Start Docker Desktop (or colima) and run this again." >&2
    exit 1
  fi
}

wait_for_api() {
  printf "Waiting for the app"
  for _ in $(seq 1 90); do
    if curl -sf "$URL/api/health" >/dev/null 2>&1; then echo " ready."; return; fi
    printf "."; sleep 2
  done
  echo; echo "The app did not come up. See: docker compose logs backend" >&2
  exit 1
}

reset_data() {
  echo "Loading demo data (this wipes local data)…"
  docker compose exec -T backend python -m app.seed --reset
}

case "${1:-start}" in
  start)
    ensure_docker
    docker compose up -d --build
    wait_for_api
    reset_data
    echo
    echo "Ready: $URL"
    echo "Walkthrough: DEMO.md. Between demos: ./demo.sh reset"
    command -v open >/dev/null 2>&1 && open "$URL" || true
    ;;
  reset)
    ensure_docker
    wait_for_api
    reset_data
    echo "Demo data reset. Reload the browser tab."
    ;;
  stop)
    docker compose stop
    ;;
  *)
    echo "Usage: ./demo.sh [start|reset|stop]" >&2
    exit 2
    ;;
esac
