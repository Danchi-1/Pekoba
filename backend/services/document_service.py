"""
Pekoba Backend — services/document_service.py
Document upload, retrieval, and deletion.
"""

from pathlib import Path
from typing import List, Optional

from config import DOCS_DIR, ALLOWED_EXTENSIONS
from utils.file_utils import (
    generate_id, utc_now,
    read_json, write_json, delete_json, list_json_files,
    save_bytes, delete_file, file_size,
)


# ---- Helpers ----

def _meta_path(doc_id: str) -> Path:
    """Path to a document's JSON metadata file."""
    return DOCS_DIR / f"{doc_id}.json"


def _file_path(doc_id: str, extension: str) -> Path:
    """Path to the actual uploaded binary file."""
    return DOCS_DIR / f"{doc_id}{extension}"


def _validate_extension(filename: str) -> str:
    """
    Return the lowercase extension if allowed, else raise ValueError.
    """
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise ValueError(f"File type '{ext}' is not allowed. Accepted types: {allowed}")
    return ext


# ---- Upload ----

def save_document(
    filename: str,
    content: bytes,
    knowledge_base_id: str,
) -> dict:
    """
    Persist an uploaded file and its metadata.
    Returns the metadata dict.
    """
    ext = _validate_extension(filename)
    doc_id = generate_id()

    # Write binary content
    dest = _file_path(doc_id, ext)
    save_bytes(content, dest)

    # Write metadata
    meta = {
        "id": doc_id,
        "name": f"{doc_id}{ext}",          # stored file name
        "original_name": filename,
        "size": len(content),
        "extension": ext,
        "knowledge_base_id": knowledge_base_id,
        "uploaded_at": utc_now(),
    }
    write_json(_meta_path(doc_id), meta)
    return meta


# ---- Read ----

def get_document(doc_id: str) -> Optional[dict]:
    """Return document metadata by ID, or None."""
    path = _meta_path(doc_id)
    if not path.exists():
        return None
    return read_json(path)


def list_documents_for_kb(kb_id: str, doc_ids: List[str]) -> List[dict]:
    """
    Return metadata for all documents belonging to a KB.
    Missing/corrupt entries are skipped gracefully.
    """
    docs = []
    for doc_id in doc_ids:
        meta = get_document(doc_id)
        if meta:
            docs.append(meta)
    # Newest first
    docs.sort(key=lambda d: d.get("uploaded_at", ""), reverse=True)
    return docs


# ---- Delete ----

def delete_document(doc_id: str) -> bool:
    """
    Delete the binary file and its metadata.
    Returns True if the metadata record existed.
    """
    meta = get_document(doc_id)
    if meta is None:
        return False

    # Delete binary file
    bin_path = _file_path(doc_id, meta["extension"])
    delete_file(bin_path)

    # Delete metadata
    delete_json(_meta_path(doc_id))
    return True
