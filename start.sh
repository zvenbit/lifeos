#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$ROOT_DIR/apps/web"
SERVER_DIR="$ROOT_DIR/apps/server"
WEB_PID=""
SERVER_PID=""

cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM

  if [[ -n "$WEB_PID" ]] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill "$WEB_PID" 2>/dev/null || true
  fi
  if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi

  wait "$WEB_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
  exit "$exit_code"
}

trap cleanup EXIT INT TERM

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "LifeOS 需要 Node.js 22.13 或更高版本。"
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$NODE_MAJOR" -lt 22 ]]; then
  echo "当前 Node.js 版本过低：$(node --version)，请升级到 22.13 或更高版本。"
  exit 1
fi

install_dependencies() {
  local project_dir="$1"
  local project_name="$2"

  if [[ ! -d "$project_dir/node_modules" ]]; then
    echo "正在安装 $project_name 依赖…"
    npm --prefix "$project_dir" install
  fi
}

install_dependencies "$SERVER_DIR" "服务端"
install_dependencies "$WEB_DIR" "客户端"

if [[ -f "$SERVER_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$SERVER_DIR/.env"
  set +a
fi

export PORT="${PORT:-8787}"

echo "正在启动 LifeOS…"
echo "客户端：http://localhost:3000"
echo "服务端：http://localhost:$PORT"
echo "按 Ctrl+C 同时停止客户端和服务端。"

npm --prefix "$SERVER_DIR" run dev &
SERVER_PID=$!

npm --prefix "$WEB_DIR" run dev &
WEB_PID=$!

while kill -0 "$SERVER_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; do
  sleep 1
done

if ! kill -0 "$SERVER_PID" 2>/dev/null; then
  wait "$SERVER_PID"
else
  wait "$WEB_PID"
fi
