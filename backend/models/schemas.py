"""
Pekoba Backend — models/schemas.py
Pydantic request/response models.
"""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


# ---- Knowledge Base ----

class KnowledgeBaseCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120, description="Name of the knowledge base")
    description: Optional[str] = Field(None, max_length=500)


class KnowledgeBaseResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    documents: List[str] = []          # list of document IDs
    created_at: str


class KnowledgeBaseListResponse(BaseModel):
    knowledge_bases: List[KnowledgeBaseResponse]
    total: int


# ---- Documents ----

class DocumentMeta(BaseModel):
    id: str
    name: str
    original_name: str
    size: int                           # bytes
    extension: str
    knowledge_base_id: str
    uploaded_at: str


class DocumentListResponse(BaseModel):
    documents: List[DocumentMeta]
    total: int


# ---- Chat ----

class SourceRef(BaseModel):
    filename: str
    snippet:  str
    score:    float = 0.0


class ChatMessage(BaseModel):
    id:        Optional[str] = None
    role:      str                       # "user" | "assistant"
    content:   str
    timestamp: str
    sources:   List[SourceRef] = []      # populated for assistant messages


class ChatRequest(BaseModel):
    knowledge_base_id: str = Field(..., description="Target knowledge base ID")
    message: str = Field(..., min_length=1, max_length=4000, description="User message")


class ChatResponse(BaseModel):
    reply: str
    sources: List[dict] = []
    knowledge_base_id: str
    message_id: str


class ChatHistoryResponse(BaseModel):
    knowledge_base_id: str
    messages: List[ChatMessage]
    total: int


class ConversationSummary(BaseModel):
    knowledge_base_id:   str
    knowledge_base_name: str
    message_count:       int
    last_message_at:     Optional[str] = None
    first_question:      Optional[str] = None   # preview text


class AllConversationsResponse(BaseModel):
    conversations: List[ConversationSummary]
    total: int


# ---- Reindex ----

class ReindexResponse(BaseModel):
    status: str
    knowledge_base_id: str


# ---- Generic ----

class SuccessResponse(BaseModel):
    success: bool = True
    message: str
