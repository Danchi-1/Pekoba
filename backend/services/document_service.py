"""
Pekoba Backend — services/document_service.py
Document upload, retrieval, and deletion — scoped per user.
"""

from __future__ import annotations

from pathlib import Path
from typing import List, Optional

from config import ALLOWED_EXTENSIONS
from services.user_service import docs_dir
from utils.file_utils import (
    generate_id, utc_now,
    read_json, write_json, delete_json,
    save_bytes, delete_file,
)


# ---- Path helpers ----

def _meta_path(user_id: str, doc_id: str) -> Path:
    return docs_dir(user_id) / f"{doc_id}.json"

def _file_path(user_id: str, doc_id: str, extension: str) -> Path:
    return docs_dir(user_id) / f"{doc_id}{extension}"


# ---- Validation ----

def _validate_extension(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise ValueError(f"File type '{ext}' not allowed. Accepted: {allowed}")
    return ext


# ---- Upload ----

def save_document(
    user_id:            str,
    filename:           str,
    content:            bytes,
    knowledge_base_id:  str,
) -> dict:
    ext    = _validate_extension(filename)
    doc_id = generate_id()

    save_bytes(content, _file_path(user_id, doc_id, ext))

    meta = {
        "id":               doc_id,
        "name":             f"{doc_id}{ext}",
        "original_name":    filename,
        "size":             len(content),
        "extension":        ext,
        "knowledge_base_id": knowledge_base_id,
        "uploaded_at":      utc_now(),
    }
    write_json(_meta_path(user_id, doc_id), meta)
    return meta


# ---- Read ----

def get_document(user_id: str, doc_id: str) -> Optional[dict]:
    path = _meta_path(user_id, doc_id)
    if not path.exists():
        return None
    return read_json(path)


def list_documents_for_kb(user_id: str, kb_id: str, doc_ids: List[str]) -> List[dict]:
    docs = []
    for doc_id in doc_ids:
        meta = get_document(user_id, doc_id)
        if meta:
            docs.append(meta)
    docs.sort(key=lambda d: d.get("uploaded_at", ""), reverse=True)
    return docs


def get_file_path(user_id: str, doc_id: str, extension: str) -> Path:
    """Return the path to the stored binary file."""
    return _file_path(user_id, doc_id, extension)


# ---- Delete ----

def delete_document(user_id: str, doc_id: str) -> bool:
    meta = get_document(user_id, doc_id)
    if meta is None:
        return False
    delete_file(_file_path(user_id, doc_id, meta["extension"]))
    delete_json(_meta_path(user_id, doc_id))
    return True
