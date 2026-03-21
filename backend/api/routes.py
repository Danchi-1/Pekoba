"""
Pekoba Backend — api/routes.py
All API route handlers, organised by resource.
"""

from fastapi import APIRouter, HTTPException, UploadFile, File, Form, status
from fastapi.responses import JSONResponse

from models.schemas import (
    KnowledgeBaseCreate,
    KnowledgeBaseResponse,
    KnowledgeBaseListResponse,
    DocumentMeta,
    DocumentListResponse,
    ChatRequest,
    ChatResponse,
    ChatHistoryResponse,
    ChatMessage,
    ReindexResponse,
    SuccessResponse,
)
from services import kb_service, document_service, chat_service

router = APIRouter()


# ============================================================
# KNOWLEDGE BASES
# ============================================================

@router.post(
    "/kb",
    response_model=KnowledgeBaseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a knowledge base",
    tags=["Knowledge Bases"],
)
def create_knowledge_base(body: KnowledgeBaseCreate):
    kb = kb_service.create_kb(name=body.name, description=body.description)
    return kb


@router.get(
    "/kb",
    response_model=KnowledgeBaseListResponse,
    summary="List all knowledge bases",
    tags=["Knowledge Bases"],
)
def list_knowledge_bases():
    kbs = kb_service.list_kbs()
    return {"knowledge_bases": kbs, "total": len(kbs)}


@router.get(
    "/kb/{kb_id}",
    response_model=KnowledgeBaseResponse,
    summary="Get a single knowledge base",
    tags=["Knowledge Bases"],
)
def get_knowledge_base(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")
    return kb


@router.delete(
    "/kb/{kb_id}",
    response_model=SuccessResponse,
    summary="Delete a knowledge base",
    tags=["Knowledge Bases"],
)
def delete_knowledge_base(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    # Also delete associated documents
    for doc_id in kb.get("documents", []):
        document_service.delete_document(doc_id)

    # Clear chat history
    chat_service.clear_history(kb_id)

    kb_service.delete_kb(kb_id)
    return {"success": True, "message": f"Knowledge base '{kb['name']}' deleted."}


# ============================================================
# DOCUMENTS
# ============================================================

@router.post(
    "/upload",
    response_model=DocumentMeta,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a document to a knowledge base",
    tags=["Documents"],
)
async def upload_document(
    file: UploadFile = File(...),
    knowledge_base_id: str = Form(...),
):
    # Validate KB exists
    kb = kb_service.get_kb(knowledge_base_id)
    if kb is None:
        raise HTTPException(
            status_code=404,
            detail=f"Knowledge base '{knowledge_base_id}' not found.",
        )

    # Read file content
    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    # max 50 MB
    MAX_SIZE = 50 * 1024 * 1024
    if len(content) > MAX_SIZE:
        raise HTTPException(status_code=413, detail="File exceeds the 50 MB limit.")

    # Save document
    try:
        meta = document_service.save_document(
            filename=file.filename or "upload",
            content=content,
            knowledge_base_id=knowledge_base_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # Register with KB
    kb_service.add_document_to_kb(knowledge_base_id, meta["id"])

    return meta


@router.get(
    "/documents/{kb_id}",
    response_model=DocumentListResponse,
    summary="Get all documents for a knowledge base",
    tags=["Documents"],
)
def get_documents(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    docs = document_service.list_documents_for_kb(kb_id, kb.get("documents", []))
    return {"documents": docs, "total": len(docs)}


@router.delete(
    "/documents/{doc_id}",
    response_model=SuccessResponse,
    summary="Delete a document",
    tags=["Documents"],
)
def delete_document(doc_id: str):
    meta = document_service.get_document(doc_id)
    if meta is None:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

    # Remove from parent KB
    kb_service.remove_document_from_kb(meta["knowledge_base_id"], doc_id)

    document_service.delete_document(doc_id)
    return {"success": True, "message": f"Document '{meta['original_name']}' deleted."}


# ============================================================
# CHAT
# ============================================================

@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="Send a message to the knowledge base",
    tags=["Chat"],
)
def chat(body: ChatRequest):
    kb = kb_service.get_kb(body.knowledge_base_id)
    if kb is None:
        raise HTTPException(
            status_code=404,
            detail=f"Knowledge base '{body.knowledge_base_id}' not found.",
        )

    result = chat_service.handle_chat(
        kb_id=body.knowledge_base_id,
        user_message=body.message,
    )
    return result


@router.get(
    "/chat/{kb_id}",
    response_model=ChatHistoryResponse,
    summary="Get chat history for a knowledge base",
    tags=["Chat"],
)
def get_chat_history(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    history = chat_service.get_history(kb_id)
    messages = history.get("messages", [])
    return {
        "knowledge_base_id": kb_id,
        "messages": messages,
        "total": len(messages),
    }


@router.delete(
    "/chat/{kb_id}",
    response_model=SuccessResponse,
    summary="Clear chat history for a knowledge base",
    tags=["Chat"],
)
def clear_chat_history(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    chat_service.clear_history(kb_id)
    return {"success": True, "message": "Chat history cleared."}


# ============================================================
# REINDEX (MOCK)
# ============================================================

@router.post(
    "/reindex/{kb_id}",
    response_model=ReindexResponse,
    summary="Trigger re-indexing of a knowledge base (mock)",
    tags=["Indexing"],
)
def reindex(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    # No actual indexing — placeholder for future AI integration
    return {"status": "reindex started", "knowledge_base_id": kb_id}


# ============================================================
# HEALTH CHECK
# ============================================================

@router.get(
    "/health",
    summary="Health check",
    tags=["System"],
)
def health():
    return {"status": "ok", "service": "Pekoba API"}
