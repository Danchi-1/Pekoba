"""
Pekoba Backend — services/embedding_service.py
API-based embeddings via OpenRouter (text-embedding-3-small).
No local model — no torch, no sentence-transformers.
"""

from __future__ import annotations

import httpx
from config import OPENROUTER_API_KEY

EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIMS  = 1536   # output dimension for text-embedding-3-small

_OPENROUTER_EMBED_URL = "https://openrouter.ai/api/v1/embeddings"


def _call_api(texts: list[str]) -> list[list[float]]:
    """
    Send a batch of texts to the OpenRouter embeddings endpoint.
    Returns a list of embedding vectors in the same order as input.
    """
    if not OPENROUTER_API_KEY:
        raise RuntimeError(
            "OPENROUTER_API_KEY is not set. "
            "Embeddings require this key to be configured."
        )

    headers = {
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "Content-Type":  "application/json",
        "HTTP-Referer":  "https://pekoba.vercel.app",
        "X-Title":       "Pekoba",
    }
    body = {
        "model": EMBEDDING_MODEL,
        "input": texts,
    }

    with httpx.Client(timeout=60.0) as client:
        resp = client.post(_OPENROUTER_EMBED_URL, headers=headers, json=body)
        resp.raise_for_status()

    data = resp.json()
    # Response: { "data": [ { "index": i, "embedding": [...] }, ... ] }
    items = sorted(data["data"], key=lambda x: x["index"])
    return [item["embedding"] for item in items]


def encode(text: str) -> list[float]:
    """Encode a single string → embedding vector."""
    return _call_api([text])[0]


def encode_batch(texts: list[str]) -> list[list[float]]:
    """Encode multiple strings → list of embedding vectors."""
    if not texts:
        return []
    # OpenRouter accepts up to 2048 inputs per request; chunk to be safe
    CHUNK = 256
    results: list[list[float]] = []
    for i in range(0, len(texts), CHUNK):
        results.extend(_call_api(texts[i : i + CHUNK]))
    return results
