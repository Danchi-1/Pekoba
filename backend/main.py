"""
Pekoba Backend — main.py
Application entry point — FastAPI app factory with CORS and routing.
"""

import sys
from pathlib import Path

# Ensure the backend root is on sys.path so imports resolve cleanly
# whether the server is started from backend/ or from the project root.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import (
    APP_TITLE, APP_DESCRIPTION, APP_VERSION,
    ALLOWED_ORIGINS, KB_DIR, DOCS_DIR, CHATS_DIR,
    FRONTEND_DIR,
)
from api.routes import router


# ---- Ensure storage directories exist at startup ----
for _dir in (KB_DIR, DOCS_DIR, CHATS_DIR):
    _dir.mkdir(parents=True, exist_ok=True)


# ---- App factory ----
app = FastAPI(
    title=APP_TITLE,
    description=APP_DESCRIPTION,
    version=APP_VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ---- CORS ----
# Uses the explicit whitelist from config.py.
# 'null' origin covers opening index.html directly from disk (file://).
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- Routes (must be before StaticFiles mount) ----
app.include_router(router, prefix="/api/v1")

# ---- Serve frontend static files ----
# html=True means index.html is served for any path that doesn't match a file,
# so the SPA and direct file:// requests both work at http://localhost:8000.
app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
