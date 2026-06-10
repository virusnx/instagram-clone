#!/bin/bash
# Instagram Clone - Start Script
# Django serves both the API and frontend on port 8000

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend"

# ─── Docker mode ──────────────────────────────────────────
if [ "${1:-}" = "docker" ]; then
    echo "🐳 Building & starting with Docker..."
    cd "$SCRIPT_DIR"
    docker compose build
    docker compose up -d
    echo ""
    echo "✅ Instagram Clone is running at http://localhost:8000/"
    echo "   To stop: docker compose down"
    exit 0
fi

if [ "${1:-}" = "docker-stop" ]; then
    echo "🛑 Stopping Docker containers..."
    cd "$SCRIPT_DIR"
    docker compose down
    echo "Done."
    exit 0
fi

# ─── Local mode ──────────────────────────────────────────
echo "🚀 Starting Instagram Clone locally..."
echo ""

# Activate venv (create if missing)
if [ ! -d "$BACKEND_DIR/venv" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv "$BACKEND_DIR/venv"
fi
source "$BACKEND_DIR/venv/bin/activate"

echo "📦 Installing dependencies..."
unset ALL_PROXY all_proxy HTTP_PROXY http_proxy HTTPS_PROXY https_proxy
pip install -r "$BACKEND_DIR/requirements.txt" -q

echo "📦 Running migrations..."
python "$BACKEND_DIR/manage.py" migrate --noinput

echo "📦 Starting Django server on port 8000..."
cd "$BACKEND_DIR"
python manage.py runserver 0.0.0.0:8000 &
BACKEND_PID=$!

echo ""
echo "✅ Instagram Clone is running at http://localhost:8000/"
echo "   Press Ctrl+C to stop"

trap "kill $BACKEND_PID 2>/dev/null; exit" INT TERM
wait
