"""
Pekoba Backend — services/rag_service.py

Handles the full RAG loop:
  Upload  → extract text → chunk → embed → store in ChromaDB
  Chat    → embed query  → retrieve top-k chunks → return text + metadata

Text extraction supports .txt, .md (direct read) and .pdf (via pypdf).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import chromadb
from chromadb.config import Settings

from config import CHROMA_DIR
from services.embedding_service import encode, encode_batch


# ---- ChromaDB client (persistent, one collection per KB) ----

def _client() -> chromadb.PersistentClient:
    CHROMA_DIR.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(CHROMA_DIR))


def _collection(kb_id: str) -> chromadb.Collection:
    """Get (or create) the ChromaDB collection for a knowledge base."""
    client = _client()
    return client.get_or_create_collection(
        name=f"kb_{kb_id}",
        metadata={"hnsw:space": "cosine"},   # cosine similarity
    )


# ---- Text extraction ----

def extract_text(file_path: Path, extension: str) -> str:
    """
    Read text content from a stored file.
    Supports: .txt, .md  (read directly)
              .pdf        (via pypdf)
    Returns empty string on any read failure.
    """
    ext = extension.lower()

    try:
        if ext in (".txt", ".md"):
            return file_path.read_text(encoding="utf-8", errors="replace")

        if ext == ".pdf":
            import pypdf
            reader = pypdf.PdfReader(str(file_path))
            pages = []
            for page in reader.pages:
                text = page.extract_text()
                if text:
                    pages.append(text)
            return "\n".join(pages)

    except Exception as exc:
        # Log but don't crash — indexing will just store nothing
        print(f"[rag_service] extract_text failed for {file_path}: {exc}")

    return ""


# ---- Chunking ----

def chunk_text(
    text: str,
    chunk_size: int = 500,
    overlap: int   = 50,
) -> list[str]:
    """
    Split text into overlapping character-based chunks.
    Chunks shorter than 20 chars (whitespace, noise) are skipped.
    """
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end].strip()
        if len(chunk) >= 20:
            chunks.append(chunk)
        start = end - overlap
    return chunks


# ---- Indexing ----

def index_document(
    kb_id:     str,
    doc_id:    str,
    filename:  str,
    file_path: Path,
    extension: str,
) -> int:
    """
    Extract text from file, chunk it, embed, and store in ChromaDB.
    Returns the number of chunks indexed, or 0 if nothing to index.
    """
    text = extract_text(file_path, extension)
    if not text.strip():
        return 0

    chunks = chunk_text(text)
    if not chunks:
        return 0

    collection = _collection(kb_id)

    ids        = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    embeddings = encode_batch(chunks)
    metadatas  = [
        {
            "filename":    filename,
            "doc_id":      doc_id,
            "kb_id":       kb_id,
            "chunk_index": i,
        }
        for i in range(len(chunks))
    ]

    # Upsert so re-indexing the same doc is idempotent
    collection.upsert(
        ids=ids,
        embeddings=embeddings,
        documents=chunks,
        metadatas=metadatas,
    )

    return len(chunks)


# ---- Retrieval ----

def retrieve(
    kb_id:   str,
    query:   str,
    top_k:   int = 5,
) -> list[dict[str, Any]]:
    """
    Embed the query and find the most relevant chunks in the KB.
    Returns a list of dicts: {text, filename, doc_id, chunk_index, score}.
    Returns [] if the collection is empty or doesn't exist yet.
    """
    try:
        collection = _collection(kb_id)
    except Exception:
        return []

    count = collection.count()
    if count == 0:
        return []

    k = min(top_k, count)
    query_embedding = encode(query)

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=k,
        include=["documents", "metadatas", "distances"],
    )

    chunks: list[dict[str, Any]] = []
    docs      = results.get("documents",  [[]])[0]
    metas     = results.get("metadatas",  [[]])[0]
    distances = results.get("distances",  [[]])[0]

    for text, meta, dist in zip(docs, metas, distances):
        chunks.append({
            "text":        text,
            "filename":    meta.get("filename", "unknown"),
            "doc_id":      meta.get("doc_id",   ""),
            "chunk_index": meta.get("chunk_index", 0),
            "score":       round(1 - dist, 4),   # cosine similarity (higher = better)
        })

    return chunks


# ---- Deletion ----

def delete_document(kb_id: str, doc_id: str) -> None:
    """Remove all chunks for a specific document from ChromaDB."""
    try:
        collection = _collection(kb_id)
        existing   = collection.get(where={"doc_id": doc_id})
        if existing["ids"]:
            collection.delete(ids=existing["ids"])
    except Exception as exc:
        print(f"[rag_service] delete_document error: {exc}")


def delete_kb(kb_id: str) -> None:
    """Drop the entire ChromaDB collection for a knowledge base."""
    try:
        client = _client()
        client.delete_collection(name=f"kb_{kb_id}")
    except Exception as exc:
        print(f"[rag_service] delete_kb error: {exc}")
