"""
Pekoba Backend — services/kb_service.py
Knowledge base CRUD — file-backed JSON storage.
"""

from pathlib import Path
from typing import List, Optional

from config import KB_DIR
from utils.file_utils import (
    generate_id, utc_now,
    read_json, write_json, delete_json, list_json_files,
)


def _kb_path(kb_id: str) -> Path:
    return KB_DIR / f"{kb_id}.json"


# ---- Create ----

def create_kb(name: str, description: Optional[str] = None) -> dict:
    """Create a new knowledge base and persist it."""
    kb_id = generate_id()
    kb = {
        "id": kb_id,
        "name": name.strip(),
        "description": description.strip() if description else "",
        "documents": [],
        "created_at": utc_now(),
    }
    write_json(_kb_path(kb_id), kb)
    return kb


# ---- Read ----

def get_kb(kb_id: str) -> Optional[dict]:
    """Return a knowledge base by ID, or None if not found."""
    path = _kb_path(kb_id)
    if not path.exists():
        return None
    return read_json(path)


def list_kbs() -> List[dict]:
    """Return all knowledge bases, sorted newest first."""
    kbs = []
    for p in list_json_files(KB_DIR):
        try:
            kbs.append(read_json(p))
        except Exception:
            continue
    # Sort newest first
    kbs.sort(key=lambda k: k.get("created_at", ""), reverse=True)
    return kbs


# ---- Update ----

def add_document_to_kb(kb_id: str, doc_id: str) -> Optional[dict]:
    """Append a document ID to a KB's document list."""
    kb = get_kb(kb_id)
    if kb is None:
        return None
    if doc_id not in kb["documents"]:
        kb["documents"].append(doc_id)
    write_json(_kb_path(kb_id), kb)
    return kb


def remove_document_from_kb(kb_id: str, doc_id: str) -> Optional[dict]:
    """Remove a document ID from a KB's document list."""
    kb = get_kb(kb_id)
    if kb is None:
        return None
    kb["documents"] = [d for d in kb["documents"] if d != doc_id]
    write_json(_kb_path(kb_id), kb)
    return kb


# ---- Delete ----

def delete_kb(kb_id: str) -> bool:
    """Delete a knowledge base record (does NOT delete its documents)."""
    return delete_json(_kb_path(kb_id))
