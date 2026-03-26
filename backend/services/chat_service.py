"""
Pekoba Backend — services/chat_service.py
Conversation history storage + RAG-powered chat pipeline.

Chat flow:
  1. Save user message to history
  2. Retrieve relevant chunks from vector store (rag_service)
  3. Build a grounded prompt from retrieved context
  4. Call LLM via OpenRouter (llm_service)
  5. Save assistant reply to history
  6. Return reply + source citations
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from config import CHATS_DIR
from utils.file_utils import (
    generate_id, utc_now,
    read_json, write_json,
)
from services import rag_service, llm_service


# ---- History helpers ----

def _chat_path(kb_id: str) -> Path:
    return CHATS_DIR / f"{kb_id}.json"


def _load_history(kb_id: str) -> dict:
    path = _chat_path(kb_id)
    if path.exists():
        return read_json(path)
    return {"knowledge_base_id": kb_id, "messages": []}


def _append_message(kb_id: str, role: str, content: str) -> dict:
    history = _load_history(kb_id)
    msg = {
        "id":        generate_id(),
        "role":      role,
        "content":   content,
        "timestamp": utc_now(),
    }
    history["messages"].append(msg)
    write_json(_chat_path(kb_id), history)
    return msg


def get_history(kb_id: str) -> dict:
    return _load_history(kb_id)


def clear_history(kb_id: str) -> None:
    write_json(_chat_path(kb_id), {
        "knowledge_base_id": kb_id,
        "messages": [],
    })


# ---- Prompt builder ----

def _build_prompt(query: str, chunks: list[dict[str, Any]]) -> str:
    if not chunks:
        return (
            f"No documents have been indexed for this knowledge base yet.\n\n"
            f"Question: {query}\n\n"
            f"Please inform the user that no relevant documents were found "
            f"and encourage them to upload documents first."
        )

    context_blocks = []
    for i, chunk in enumerate(chunks, start=1):
        context_blocks.append(
            f"[Source {i}: {chunk['filename']}]\n{chunk['text']}"
        )
    context_text = "\n\n".join(context_blocks)

    return (
        f"Answer the following question using ONLY the context provided below.\n"
        f"Do not make up information that is not in the context.\n"
        f"Reference the source filenames where relevant.\n\n"
        f"Context:\n{context_text}\n\n"
        f"Question: {query}\n\n"
        f"Answer:"
    )


# ---- Main chat handler ----

def handle_chat(kb_id: str, user_message: str) -> dict[str, Any]:
    """
    Full RAG chat pipeline:
      retrieve → build prompt → call LLM → persist history → return result.
    """
    # 1. Save user message
    _append_message(kb_id, role="user", content=user_message)

    # 2. Retrieve relevant chunks
    chunks = rag_service.retrieve(kb_id, user_message, top_k=5)

    # 3. Build grounded prompt
    prompt = _build_prompt(user_message, chunks)

    # 4. Call LLM
    try:
        reply_text = llm_service.generate(prompt)
    except RuntimeError as exc:
        # API key not configured — return an informative placeholder
        reply_text = str(exc)
    except Exception as exc:
        reply_text = (
            f"An error occurred while contacting the AI model: {exc}. "
            "Please try again in a moment."
        )

    # 5. Save assistant reply
    assistant_msg = _append_message(kb_id, role="assistant", content=reply_text)

    # 6. Build source citations (filename + 200-char snippet per chunk)
    sources = [
        {
            "filename": c["filename"],
            "snippet":  c["text"][:200] + ("…" if len(c["text"]) > 200 else ""),
            "score":    c.get("score", 0),
        }
        for c in chunks
    ]

    return {
        "reply":              reply_text,
        "sources":            sources,
        "knowledge_base_id":  kb_id,
        "message_id":         assistant_msg["id"],
    }
