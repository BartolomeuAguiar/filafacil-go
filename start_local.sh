#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$ROOT_DIR/.env"
ENV_EXAMPLE="$ROOT_DIR/.env.example"

if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ENV_EXAMPLE" "$ENV_FILE"
  echo "[INFO] Arquivo .env criado a partir de .env.example."
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

APP_PORT="${APP_PORT:-8092}"
PORT="${PORT:-8080}"

echo "=== Iniciando FilaFácil Go (Local Dev) ==="
echo "Backend API : http://localhost:${PORT}"
echo "Frontend Web: http://localhost:${APP_PORT}"
echo "Login padrão: admin / admin123"

if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
  echo "[INFO] Instalando dependências do frontend..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

(cd "$ROOT_DIR/backend" && go run ./cmd/server) &
BACKEND_PID=$!

cleanup() {
  echo ""
  echo "[INFO] Encerrando servidores locais..."
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

cd "$ROOT_DIR/frontend"
npm run dev -- --port "$APP_PORT"
