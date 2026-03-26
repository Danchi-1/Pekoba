"""
Pekoba Backend — services/embedding_service.py
Loads sentence-transformers model and provides text encoding.
Model is loaded once (singleton) to avoid re-loading on every call.
"""

from __future__ import annotations

from sentence_transformers import SentenceTransformer

# ---- Model config ----
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIMS  = 384   # output dimension for this model

# ---- Singleton ----
_model: SentenceTransformer | None = None


def get_model() -> SentenceTransformer:
    """Lazily load the embedding model (only once per process)."""
    global _model
    if _model is None:
        _model = SentenceTransformer(EMBEDDING_MODEL)
    return _model


def encode(text: str) -> list[float]:
    """Encode a single string → embedding vector."""
    model = get_model()
    return model.encode(text, convert_to_numpy=True).tolist()


def encode_batch(texts: list[str]) -> list[list[float]]:
    """Encode multiple strings → list of embedding vectors."""
    model = get_model()
    return model.encode(texts, convert_to_numpy=True).tolist()
