#!/bin/bash
set -e

DIR="$(cd "$(dirname "$0")" && pwd)"

if [ -z "$GEMINI_API_KEY" ]; then
  echo "ERROR: GEMINI_API_KEY environment variable is not set."
  echo "  export GEMINI_API_KEY=\"your-key-here\""
  exit 1
fi

echo "Installing backend dependencies..."
python3 -m pip install -r "$DIR/backend/requirements.txt" -q

echo "Installing frontend dependencies..."
cd "$DIR/frontend" && npm install --silent

echo ""
echo "Starting backend on http://localhost:8000"
cd "$DIR/backend" && python3 -m uvicorn main:app --reload --port 8000 &
BACKEND_PID=$!

echo "Starting frontend on http://localhost:5173"
cd "$DIR/frontend" && npm run dev &
FRONTEND_PID=$!

echo ""
echo "==================================="
echo "  Open http://localhost:5173"
echo "==================================="
echo ""

cleanup() {
  kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
}
trap cleanup EXIT

wait
