"""
Pekoba Backend — services/user_service.py
Client-generated identity management.

Identity model:
  - Frontend generates a UUID once and stores it in localStorage
  - Every request sends it via the X-User-ID header
  - Backend scopes ALL data under storage/users/{user_id}/
  - Session expires after 24 h of inactivity (last_seen-based)
  - Cleanup runs at startup and can be triggered manually
"""

from __future__ import annotations

import shutil
import time
from pathlib import Path

from config import USERS_DIR
from utils.file_utils import read_json, write_json

SESSION_TTL = 86_400      # 24 hours in seconds


# ---- Path helpers ----

def user_dir(user_id: str) -> Path:
    return USERS_DIR / user_id

def kb_dir(user_id: str) -> Path:
    return user_dir(user_id) / "knowledge_bases"

def docs_dir(user_id: str) -> Path:
    return user_dir(user_id) / "documents"

def chats_dir(user_id: str) -> Path:
    return user_dir(user_id) / "chats"

def chroma_dir(user_id: str) -> Path:
    return user_dir(user_id) / "chroma"

def _meta_path(user_id: str) -> Path:
    return user_dir(user_id) / "meta.json"


# ---- Session management ----

def create_or_refresh(user_id: str) -> dict:
    """
    Create a new user record or refresh the expiry on an existing one.
    Called on every authenticated request.
    """
    now = time.time()
    meta_path = _meta_path(user_id)

    # Ensure all subdirectories exist
    for d in (kb_dir(user_id), docs_dir(user_id), chats_dir(user_id)):
        d.mkdir(parents=True, exist_ok=True)

    if meta_path.exists():
        meta = read_json(meta_path)
    else:
        meta = {
            "user_id":    user_id,
            "created_at": now,
        }

    meta["last_seen"]  = now
    meta["expires_at"] = now + SESSION_TTL
    write_json(meta_path, meta)
    return meta


def is_expired(user_id: str) -> bool:
    """Return True if the user's session has expired."""
    path = _meta_path(user_id)
    if not path.exists():
        return False
    try:
        meta = read_json(path)
        return time.time() > meta.get("expires_at", float("inf"))
    except Exception:
        return False


def delete_user(user_id: str) -> None:
    """Permanently delete all data for a user."""
    d = user_dir(user_id)
    if d.exists():
        shutil.rmtree(d)


def cleanup_expired() -> int:
    """
    Scan all user directories and delete expired sessions.
    Returns the number of users removed.
    """
    if not USERS_DIR.exists():
        return 0
    removed = 0
    for entry in USERS_DIR.iterdir():
        if entry.is_dir() and is_expired(entry.name):
            delete_user(entry.name)
            removed += 1
    return removed
