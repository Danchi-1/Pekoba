"""
Pekoba Backend — services/chat_service.py
Conversation history + full RAG pipeline — scoped per user.
Sources are stored alongside assistant messages for history replay.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from services.user_service import chats_dir
from utils.file_utils import generate_id, utc_now, read_json, write_json
from services import rag_service, llm_service


# ---- History helpers ----

def _chat_path(user_id: str, kb_id: str) -> Path:
    return chats_dir(user_id) / f"{kb_id}.json"


def _load_history(user_id: str, kb_id: str) -> dict:
    path = _chat_path(user_id, kb_id)
    if path.exists():
        return read_json(path)
    return {"knowledge_base_id": kb_id, "messages": []}


def _append(
    user_id: str,
    kb_id:   str,
    role:    str,
    content: str,
    sources: list[dict] | None = None,
) -> dict:
    history = _load_history(user_id, kb_id)
    msg = {
        "id":        generate_id(),
        "role":      role,
        "content":   content,
        "timestamp": utc_now(),
        "sources":   sources or [],
    }
    history["messages"].append(msg)
    write_json(_chat_path(user_id, kb_id), history)
    return msg


def get_history(user_id: str, kb_id: str) -> dict:
    return _load_history(user_id, kb_id)


def clear_history(user_id: str, kb_id: str) -> None:
    write_json(_chat_path(user_id, kb_id), {"knowledge_base_id": kb_id, "messages": []})


# ---- Prompt builder ----

def _build_prompt(query: str, chunks: list[dict]) -> str:
    if not chunks:
        return (
            f"No indexed documents found in this knowledge base.\n\n"
            f"Question: {query}\n\n"
            f"Please inform the user that no relevant documents were found "
            f"and encourage them to upload documents first."
        )
    context_blocks = [
        f"[Source {i}: {c['filename']}]\n{c['text']}"
        for i, c in enumerate(chunks, 1)
    ]
    return (
        "Answer the following question using ONLY the context provided.\n"
        "Do not make up information not in the context.\n"
        "Reference source filenames where relevant.\n\n"
        f"Context:\n{chr(10).join(context_blocks)}\n\n"
        f"Question: {query}\n\nAnswer:"
    )


# ---- Main chat handler ----

def handle_chat(user_id: str, kb_id: str, user_message: str) -> dict[str, Any]:
    _append(user_id, kb_id, "user", user_message)

    chunks = rag_service.retrieve(user_id, kb_id, user_message, top_k=5)
    prompt = _build_prompt(user_message, chunks)

    try:
        reply_text = llm_service.generate(prompt)
    except RuntimeError as exc:
        reply_text = str(exc)
    except Exception as exc:
        reply_text = f"AI error: {exc}. Please try again."

    sources = [
        {
            "filename": c["filename"],
            "snippet":  c["text"][:200] + ("…" if len(c["text"]) > 200 else ""),
            "score":    c.get("score", 0),
        }
        for c in chunks
    ]

    assistant_msg = _append(user_id, kb_id, "assistant", reply_text, sources=sources)

    return {
        "reply":             reply_text,
        "sources":           sources,
        "knowledge_base_id": kb_id,
        "message_id":        assistant_msg["id"],
    }
