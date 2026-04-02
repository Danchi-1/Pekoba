"""
Pekoba Backend — api/routes.py
All route handlers with X-User-ID identity scoping.
"""

from fastapi import (
    APIRouter, BackgroundTasks, Depends,
    Header, HTTPException, UploadFile, File, Form, status,
)

from models.schemas import (
    KnowledgeBaseCreate, KnowledgeBaseResponse, KnowledgeBaseListResponse,
    DocumentMeta, DocumentListResponse,
    ChatRequest, ChatResponse, ChatHistoryResponse, AllConversationsResponse,
    ReindexResponse, SuccessResponse,
)
from services import kb_service, document_service, chat_service, rag_service
from services import user_service

router = APIRouter()


# ============================================================
# USER IDENTITY DEPENDENCY
# ============================================================

async def require_user(x_user_id: str | None = Header(default=None)) -> str:
    """
    Extract and validate the X-User-ID header.
    Create/refresh the user's 24 h session on every authenticated request.
    """
    if not x_user_id or not x_user_id.strip():
        raise HTTPException(
            status_code=400,
            detail="X-User-ID header is required. Generate one with crypto.randomUUID().",
        )
    uid = x_user_id.strip()
    if len(uid) > 128:
        raise HTTPException(status_code=400, detail="X-User-ID is too long.")
    user_service.create_or_refresh(uid)   # refresh 24 h TTL
    return uid


# ============================================================
# KNOWLEDGE BASES
# ============================================================

@router.post("/kb", response_model=KnowledgeBaseResponse,
             status_code=status.HTTP_201_CREATED, tags=["Knowledge Bases"],
             summary="Create a knowledge base")
def create_knowledge_base(body: KnowledgeBaseCreate,
                          user_id: str = Depends(require_user)):
    return kb_service.create_kb(user_id, body.name, body.description)


@router.get("/kb", response_model=KnowledgeBaseListResponse,
            tags=["Knowledge Bases"], summary="List all knowledge bases")
def list_knowledge_bases(user_id: str = Depends(require_user)):
    kbs = kb_service.list_kbs(user_id)
    return {"knowledge_bases": kbs, "total": len(kbs)}


@router.get("/kb/{kb_id}", response_model=KnowledgeBaseResponse,
            tags=["Knowledge Bases"], summary="Get a single knowledge base")
def get_knowledge_base(kb_id: str, user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, kb_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{kb_id}' not found.")
    return kb


@router.delete("/kb/{kb_id}", response_model=SuccessResponse,
               tags=["Knowledge Bases"], summary="Delete a knowledge base")
def delete_knowledge_base(kb_id: str, user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, kb_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{kb_id}' not found.")

    for doc_id in kb.get("documents", []):
        document_service.delete_document(user_id, doc_id)

    rag_service.delete_kb(user_id, kb_id)
    chat_service.clear_history(user_id, kb_id)
    kb_service.delete_kb(user_id, kb_id)
    return {"success": True, "message": f"Knowledge base '{kb['name']}' deleted."}


# ============================================================
# DOCUMENTS
# ============================================================

@router.post("/upload", response_model=DocumentMeta,
             status_code=status.HTTP_201_CREATED, tags=["Documents"],
             summary="Upload a document — indexed automatically")
async def upload_document(
    background_tasks:   BackgroundTasks,
    file:               UploadFile = File(...),
    knowledge_base_id:  str        = Form(...),
    user_id:            str        = Depends(require_user),
):
    kb = kb_service.get_kb(user_id, knowledge_base_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{knowledge_base_id}' not found.")

    content = await file.read()
    if not content:
        raise HTTPException(400, "Uploaded file is empty.")
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(413, "File exceeds 50 MB limit.")

    try:
        meta = document_service.save_document(
            user_id=user_id,
            filename=file.filename or "upload",
            content=content,
            knowledge_base_id=knowledge_base_id,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc))

    kb_service.add_document_to_kb(user_id, knowledge_base_id, meta["id"])

    file_path = document_service.get_file_path(user_id, meta["id"], meta["extension"])
    background_tasks.add_task(
        rag_service.index_document,
        user_id=user_id, kb_id=knowledge_base_id,
        doc_id=meta["id"], filename=meta["original_name"],
        file_path=file_path, extension=meta["extension"],
    )
    return meta


@router.get("/documents/{kb_id}", response_model=DocumentListResponse,
            tags=["Documents"], summary="List documents for a knowledge base")
def get_documents(kb_id: str, user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, kb_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{kb_id}' not found.")
    docs = document_service.list_documents_for_kb(user_id, kb_id, kb.get("documents", []))
    return {"documents": docs, "total": len(docs)}


@router.delete("/documents/{doc_id}", response_model=SuccessResponse,
               tags=["Documents"], summary="Delete a document")
def delete_document(doc_id: str, user_id: str = Depends(require_user)):
    meta = document_service.get_document(user_id, doc_id)
    if meta is None:
        raise HTTPException(404, f"Document '{doc_id}' not found.")
    kb_service.remove_document_from_kb(user_id, meta["knowledge_base_id"], doc_id)
    rag_service.delete_document(user_id, meta["knowledge_base_id"], doc_id)
    document_service.delete_document(user_id, doc_id)
    return {"success": True, "message": f"Document '{meta['original_name']}' deleted."}


# ============================================================
# CHAT
# ============================================================

@router.post("/chat", response_model=ChatResponse,
             tags=["Chat"], summary="Chat — full RAG pipeline")
def chat(body: ChatRequest, user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, body.knowledge_base_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{body.knowledge_base_id}' not found.")
    return chat_service.handle_chat(user_id, body.knowledge_base_id, body.message)


@router.get("/chat/{kb_id}", response_model=ChatHistoryResponse,
            tags=["Chat"], summary="Get chat history")
def get_chat_history(kb_id: str, user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, kb_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{kb_id}' not found.")
    history  = chat_service.get_history(user_id, kb_id)
    messages = history.get("messages", [])
    return {"knowledge_base_id": kb_id, "messages": messages, "total": len(messages)}


@router.delete("/chat/{kb_id}", response_model=SuccessResponse,
               tags=["Chat"], summary="Clear chat history")
def clear_chat_history(kb_id: str, user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, kb_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{kb_id}' not found.")
    chat_service.clear_history(user_id, kb_id)
    return {"success": True, "message": "Chat history cleared."}


@router.get("/chat", response_model=AllConversationsResponse,
            tags=["Chat"], summary="List all conversations across all KBs")
def list_all_conversations(user_id: str = Depends(require_user)):
    """
    Returns a summary of every KB that has chat history, ordered by most recent.
    Used by the Chat History page.
    """
    kbs = kb_service.list_kbs(user_id)
    summaries = []
    for kb in kbs:
        history = chat_service.get_history(user_id, kb["id"])
        messages = history.get("messages", [])
        if not messages:
            continue
        # Find first user question
        first_q = next(
            (m["content"] for m in messages if m["role"] == "user"), None
        )
        # Most recent message timestamp
        last_ts = messages[-1].get("timestamp") if messages else None
        summaries.append({
            "knowledge_base_id":   kb["id"],
            "knowledge_base_name": kb["name"],
            "message_count":       len(messages),
            "last_message_at":     last_ts,
            "first_question":      first_q,
        })
    # Sort by last_message_at descending
    summaries.sort(key=lambda s: s["last_message_at"] or "", reverse=True)
    return {"conversations": summaries, "total": len(summaries)}


# ============================================================
# REINDEX
# ============================================================

@router.post("/reindex/{kb_id}", response_model=ReindexResponse,
             tags=["Indexing"], summary="Re-index all documents in a KB")
def reindex(kb_id: str, background_tasks: BackgroundTasks,
            user_id: str = Depends(require_user)):
    kb = kb_service.get_kb(user_id, kb_id)
    if kb is None:
        raise HTTPException(404, f"Knowledge base '{kb_id}' not found.")

    doc_ids = kb.get("documents", [])

    def _do_reindex():
        rag_service.delete_kb(user_id, kb_id)
        for doc_id in doc_ids:
            meta = document_service.get_document(user_id, doc_id)
            if not meta:
                continue
            fp = document_service.get_file_path(user_id, doc_id, meta["extension"])
            rag_service.index_document(
                user_id=user_id, kb_id=kb_id, doc_id=doc_id,
                filename=meta["original_name"], file_path=fp,
                extension=meta["extension"],
            )

    background_tasks.add_task(_do_reindex)
    return {"status": "reindex started", "knowledge_base_id": kb_id}


# ============================================================
# CONVERSATIONS (history overview)
# ============================================================

@router.get(
    "/conversations",
    summary="List all KB conversations with chat history",
    tags=["Chat"],
)
def list_conversations(user_id: str = Depends(require_user)):
    """
    Returns a summary card for every KB that has at least one message.
    Used by the History page.
    """
    kbs = kb_service.list_kbs(user_id)
    conversations = []
    for kb in kbs:
        history  = chat_service.get_history(user_id, kb["id"])
        messages = history.get("messages", [])
        if not messages:
            continue
        user_msgs = [m for m in messages if m["role"] == "user"]
        conversations.append({
            "knowledge_base_id":   kb["id"],
            "knowledge_base_name": kb["name"],
            "message_count":       len(messages),
            "first_question":      user_msgs[0]["content"] if user_msgs else "",
            "last_message_at":     messages[-1].get("timestamp", ""),
        })
    # Most recently active first
    conversations.sort(key=lambda c: c["last_message_at"], reverse=True)
    return {"conversations": conversations}


# ============================================================
# HEALTH
# ============================================================

@router.get("/health", tags=["System"], summary="Health check")
def health():
    return {"status": "ok", "service": "Pekoba API"}
