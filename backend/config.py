"""
Pekoba Backend — config.py
Central configuration and path constants.
"""

from pathlib import Path

# ---- Base Paths ----
BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / "storage" / "data"

KB_DIR       = STORAGE_DIR / "knowledge_bases"
DOCS_DIR     = STORAGE_DIR / "documents"
CHATS_DIR    = STORAGE_DIR / "chats"

# ---- Allowed file types ----
ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md"}

# ---- CORS origins (for local frontend dev) ----
ALLOWED_ORIGINS = [
    "http://localhost",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:3000",
    "null",           # file:// origin used when opening index.html directly
]

# ---- App metadata ----
APP_TITLE       = "Pekoba API"
APP_DESCRIPTION = "Personal Knowledge Base Agent — Backend API"
APP_VERSION     = "1.0.0"
