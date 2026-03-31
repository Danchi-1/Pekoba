"""
Pekoba Backend — services/rag_service.py
Chunking, indexing, and retrieval — scoped per user.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import chromadb

from services.user_service import chroma_dir
from services.embedding_service import encode, encode_batch


# ---- ChromaDB client (one persistent client per user) ----

def _client(user_id: str) -> chromadb.PersistentClient:
    d = chroma_dir(user_id)
    d.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(d))


def _collection(user_id: str, kb_id: str) -> chromadb.Collection:
    return _client(user_id).get_or_create_collection(
        name=f"kb_{kb_id}",
        metadata={"hnsw:space": "cosine"},
    )


# ---- Text extraction ----

def extract_text(file_path: Path, extension: str) -> str:
    ext = extension.lower()
    try:
        if ext in (".txt", ".md"):
            return file_path.read_text(encoding="utf-8", errors="replace")
        if ext == ".pdf":
            import pypdf
            reader = pypdf.PdfReader(str(file_path))
            return "\n".join(
                p.extract_text() for p in reader.pages if p.extract_text()
            )
    except Exception as exc:
        print(f"[rag] extract_text failed: {exc}")
    return ""


# ---- Chunking ----

def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> list[str]:
    chunks, start = [], 0
    while start < len(text):
        chunk = text[start : start + chunk_size].strip()
        if len(chunk) >= 20:
            chunks.append(chunk)
        start += chunk_size - overlap
    return chunks


# ---- Indexing ----

def index_document(
    user_id:   str,
    kb_id:     str,
    doc_id:    str,
    filename:  str,
    file_path: Path,
    extension: str,
) -> int:
    text = extract_text(file_path, extension)
    if not text.strip():
        return 0

    chunks = chunk_text(text)
    if not chunks:
        return 0

    col        = _collection(user_id, kb_id)
    ids        = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    embeddings = encode_batch(chunks)
    metadatas  = [
        {"filename": filename, "doc_id": doc_id, "kb_id": kb_id, "chunk_index": i}
        for i in range(len(chunks))
    ]
    col.upsert(ids=ids, embeddings=embeddings, documents=chunks, metadatas=metadatas)
    return len(chunks)


# ---- Retrieval ----

def retrieve(
    user_id: str,
    kb_id:   str,
    query:   str,
    top_k:   int = 5,
) -> list[dict[str, Any]]:
    try:
        col = _collection(user_id, kb_id)
    except Exception:
        return []

    count = col.count()
    if count == 0:
        return []

    results = col.query(
        query_embeddings=[encode(query)],
        n_results=min(top_k, count),
        include=["documents", "metadatas", "distances"],
    )

    chunks = []
    for text, meta, dist in zip(
        results["documents"][0],
        results["metadatas"][0],
        results["distances"][0],
    ):
        chunks.append({
            "text":     text,
            "filename": meta.get("filename", "unknown"),
            "doc_id":   meta.get("doc_id", ""),
            "score":    round(1 - dist, 4),
        })
    return chunks


# ---- Deletion ----

def delete_document(user_id: str, kb_id: str, doc_id: str) -> None:
    try:
        col = _collection(user_id, kb_id)
        ids = col.get(where={"doc_id": doc_id})["ids"]
        if ids:
            col.delete(ids=ids)
    except Exception as exc:
        print(f"[rag] delete_document error: {exc}")


def delete_kb(user_id: str, kb_id: str) -> None:
    try:
        _client(user_id).delete_collection(name=f"kb_{kb_id}")
    except Exception as exc:
        print(f"[rag] delete_kb error: {exc}")
