#!/bin/sh
# Starts the guide at http://localhost:8010. The first run installs and builds everything.
set -e
cd "$(dirname "$0")"
if [ ! -d backend/.venv ]; then
  python3 -m venv backend/.venv
  backend/.venv/bin/python -m pip install -r backend/requirements.txt
fi
if [ ! -d frontend/dist ]; then
  (cd frontend && npm install && npm run build)
fi
exec backend/.venv/bin/python -m uvicorn main:app --port 8010 --app-dir backend
