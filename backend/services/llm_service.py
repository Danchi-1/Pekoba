"""
Pekoba Backend — services/llm_service.py
Sends prompts to OpenRouter and returns the model's reply.
"""

from __future__ import annotations

import os

import httpx

from config import OPENROUTER_API_KEY, LLM_MODEL

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

SYSTEM_PROMPT = (
    "You are Pekoba, an expert AI assistant. "
    "Answer questions strictly based on the document context provided. "
    "Always be concise, accurate, and cite information from the context. "
    "If the context does not contain enough information to answer, say so clearly "
    "rather than guessing or hallucinating."
)


def generate(prompt: str) -> str:
    """
    Send a prompt to the OpenRouter LLM and return the reply text.
    Raises RuntimeError if the API key is not configured or the call fails.
    """
    if not OPENROUTER_API_KEY:
        raise RuntimeError(
            "OPENROUTER_API_KEY is not set. "
            "Add it as an environment variable to enable AI responses."
        )

    headers = {
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://pekoba.vercel.app",
        "X-Title": "Pekoba",
    }

    body = {
        "model": LLM_MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user",   "content": prompt},
        ],
        "temperature": 0.3,   # lower = more factual, less creative
    }

    with httpx.Client(timeout=60.0) as client:
        resp = client.post(OPENROUTER_URL, headers=headers, json=body)
        resp.raise_for_status()

    data = resp.json()
    return data["choices"][0]["message"]["content"].strip()
