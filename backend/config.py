"""
Pekoba Backend — config.py
Central configuration and path constants.
"""

import os
from pathlib import Path

# Load .env file automatically when present (local development)
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent / ".env")
except ImportError:
    pass  # python-dotenv not installed in production; env vars set directly

# ---- Base Paths ----
BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = BASE_DIR.parent          # project root — contains index.html
STORAGE_DIR = BASE_DIR / "storage" / "data"
USERS_DIR   = STORAGE_DIR / "users"   # users/{user_id}/...

# ---- Allowed file types ----
ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md"}

# ---- LLM / OpenRouter ----
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
LLM_MODEL          = "nvidia/nemotron-3-nano-30b-a3b:free"

# ---- Embeddings (OpenRouter — text-embedding-3-small) ----
EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIMS  = 1536

# ---- CORS origins ----
ALLOWED_ORIGINS = [
    # --- Production ---
    "https://pekoba.vercel.app",
    "http://localhost",
    "http://localhost:5500",              # Live Server (VS Code)
    "http://127.0.0.1:5500",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "null",                               # file:// origin (opening index.html directly)
]

# ---- App metadata ----
APP_TITLE       = "Pekoba API"
APP_DESCRIPTION = "Personal Knowledge Base Agent — Backend API"
APP_VERSION     = "1.0.0"
