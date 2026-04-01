"""
Pekoba Backend — services/kb_service.py
Knowledge base CRUD — scoped per user.
"""

from __future__ import annotations

from pathlib import Path
from typing import List, Optional

from config import ALLOWED_EXTENSIONS
from services.user_service import kb_dir
from utils.file_utils import (
    generate_id, utc_now,
    read_json, write_json, delete_json, list_json_files,
)


def _kb_path(user_id: str, kb_id: str) -> Path:
    return kb_dir(user_id) / f"{kb_id}.json"


# ---- Create ----

def create_kb(user_id: str, name: str, description: Optional[str] = None) -> dict:
    kb_id = generate_id()
    kb = {
        "id":          kb_id,
        "name":        name.strip(),
        "description": description.strip() if description else "",
        "documents":   [],
        "created_at":  utc_now(),
    }
    write_json(_kb_path(user_id, kb_id), kb)
    return kb


# ---- Read ----

def get_kb(user_id: str, kb_id: str) -> Optional[dict]:
    path = _kb_path(user_id, kb_id)
    if not path.exists():
        return None
    return read_json(path)


def list_kbs(user_id: str) -> List[dict]:
    kbs = []
    for p in list_json_files(kb_dir(user_id)):
        try:
            kbs.append(read_json(p))
        except Exception:
            continue
    kbs.sort(key=lambda k: k.get("created_at", ""), reverse=True)
    return kbs


# ---- Update ----

def add_document_to_kb(user_id: str, kb_id: str, doc_id: str) -> Optional[dict]:
    kb = get_kb(user_id, kb_id)
    if kb is None:
        return None
    if doc_id not in kb["documents"]:
        kb["documents"].append(doc_id)
    write_json(_kb_path(user_id, kb_id), kb)
    return kb


def remove_document_from_kb(user_id: str, kb_id: str, doc_id: str) -> Optional[dict]:
    kb = get_kb(user_id, kb_id)
    if kb is None:
        return None
    kb["documents"] = [d for d in kb["documents"] if d != doc_id]
    write_json(_kb_path(user_id, kb_id), kb)
    return kb


# ---- Delete ----

def delete_kb(user_id: str, kb_id: str) -> bool:
    return delete_json(_kb_path(user_id, kb_id))
