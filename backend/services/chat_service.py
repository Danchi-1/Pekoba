"""
Pekoba Backend — services/chat_service.py
Store and retrieve conversation history per knowledge base.
"""

import random
from pathlib import Path
from typing import List, Optional

from config import CHATS_DIR
from utils.file_utils import (
    generate_id, utc_now,
    read_json, write_json, list_json_files,
)


# ---- Helpers ----

def _chat_path(kb_id: str) -> Path:
    """One chat history file per knowledge base."""
    return CHATS_DIR / f"{kb_id}.json"


def _load_history(kb_id: str) -> dict:
    """Return chat history dict, initialising an empty one if absent."""
    path = _chat_path(kb_id)
    if path.exists():
        return read_json(path)
    return {
        "knowledge_base_id": kb_id,
        "messages": [],
    }


# ---- Mock responses ----
# Placeholder replies returned when no AI backend is connected.
_MOCK_REPLIES = [
    "This is a placeholder response from Pekoba. Connect an AI model to get real answers.",
    "I found relevant information in your knowledge base. (Mock response — AI not connected.)",
    "Based on the documents in this knowledge base, here is a simulated answer to your query.",
    "Your question has been received. This mock reply will be replaced by real AI output once configured.",
    "Pekoba has indexed your documents and is ready to answer. (Placeholder — no AI logic active.)",
]


def _mock_reply() -> str:
    return random.choice(_MOCK_REPLIES)


# ---- Save & retrieve ----

def add_message(kb_id: str, role: str, content: str) -> dict:
    """
    Append a message to the history for kb_id.
    Returns the new message dict.
    """
    history = _load_history(kb_id)
    msg = {
        "id": generate_id(),
        "role": role,
        "content": content,
        "timestamp": utc_now(),
    }
    history["messages"].append(msg)
    write_json(_chat_path(kb_id), history)
    return msg


def get_history(kb_id: str) -> dict:
    """Return full chat history for a knowledge base."""
    return _load_history(kb_id)


def clear_history(kb_id: str) -> None:
    """Erase conversation history for a knowledge base."""
    path = _chat_path(kb_id)
    data = {
        "knowledge_base_id": kb_id,
        "messages": [],
    }
    write_json(path, data)


# ---- Chat response (mock) ----

def handle_chat(kb_id: str, user_message: str) -> dict:
    """
    Persist the user message, generate a mock reply, persist that too.
    Returns the assistant reply dict.
    """
    # 1. Save user message
    add_message(kb_id, role="user", content=user_message)

    # 2. Generate mock reply
    reply_text = _mock_reply()

    # 3. Save assistant message
    assistant_msg = add_message(kb_id, role="assistant", content=reply_text)

    return {
        "reply": reply_text,
        "sources": [],
        "knowledge_base_id": kb_id,
        "message_id": assistant_msg["id"],
    }
