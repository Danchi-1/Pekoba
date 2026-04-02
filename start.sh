#!/usr/bin/env bash
# Pekoba start script — run from repo root
# Works locally (using .venv) and on Render (system Python, no venv).
cd "$(dirname "$0")/backend"

if [ -f ".venv/bin/uvicorn" ]; then
  exec .venv/bin/uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}"
else
  exec uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}"
fi
