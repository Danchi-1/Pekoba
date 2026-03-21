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

from config import (
    APP_TITLE, APP_DESCRIPTION, APP_VERSION,
    ALLOWED_ORIGINS, KB_DIR, DOCS_DIR, CHATS_DIR,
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
# Allow all origins in development; tighten for production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # open for local dev / file:// frontend
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- Routes ----
app.include_router(router, prefix="/api/v1")


# ---- Root ----
@app.get("/", tags=["System"], summary="API root")
def root():
    return {
        "service": APP_TITLE,
        "version": APP_VERSION,
        "docs": "/docs",
        "api": "/api/v1",
    }
