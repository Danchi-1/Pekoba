"""
Pekoba Backend — api/routes.py
All API route handlers, organised by resource.
"""

from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile, File, Form, status, BackgroundTasks

from models.schemas import (
    KnowledgeBaseCreate,
    KnowledgeBaseResponse,
    KnowledgeBaseListResponse,
    DocumentMeta,
    DocumentListResponse,
    ChatRequest,
    ChatResponse,
    ChatHistoryResponse,
    ReindexResponse,
    SuccessResponse,
)
from services import kb_service, document_service, chat_service, rag_service
from config import DOCS_DIR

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
    summary="Delete a knowledge base and all its data",
    tags=["Knowledge Bases"],
)
def delete_knowledge_base(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    # Remove all documents (binary files + metadata)
    for doc_id in kb.get("documents", []):
        document_service.delete_document(doc_id)

    # Remove vector store collection for this KB
    rag_service.delete_kb(kb_id)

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
    summary="Upload a document and index it for RAG",
    tags=["Documents"],
)
async def upload_document(
    background_tasks: BackgroundTasks,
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

    # Read content
    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    MAX_SIZE = 50 * 1024 * 1024  # 50 MB
    if len(content) > MAX_SIZE:
        raise HTTPException(status_code=413, detail="File exceeds the 50 MB limit.")

    # Save document file + metadata
    try:
        meta = document_service.save_document(
            filename=file.filename or "upload",
            content=content,
            knowledge_base_id=knowledge_base_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # Register doc ID with KB
    kb_service.add_document_to_kb(knowledge_base_id, meta["id"])

    # Index in background so upload response is immediate
    file_path = DOCS_DIR / meta["name"]
    background_tasks.add_task(
        rag_service.index_document,
        kb_id=knowledge_base_id,
        doc_id=meta["id"],
        filename=meta["original_name"],
        file_path=file_path,
        extension=meta["extension"],
    )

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
    summary="Delete a document and its vector embeddings",
    tags=["Documents"],
)
def delete_document(doc_id: str):
    meta = document_service.get_document(doc_id)
    if meta is None:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

    kb_id = meta["knowledge_base_id"]

    # Remove from KB list
    kb_service.remove_document_from_kb(kb_id, doc_id)

    # Remove vectors from ChromaDB
    rag_service.delete_document(kb_id, doc_id)

    # Remove file + metadata
    document_service.delete_document(doc_id)

    return {"success": True, "message": f"Document '{meta['original_name']}' deleted."}


# ============================================================
# CHAT
# ============================================================

@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="Ask a question — runs the full RAG pipeline",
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
    summary="Get conversation history for a knowledge base",
    tags=["Chat"],
)
def get_chat_history(kb_id: str):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    history  = chat_service.get_history(kb_id)
    messages = history.get("messages", [])
    return {
        "knowledge_base_id": kb_id,
        "messages":          messages,
        "total":             len(messages),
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
# REINDEX
# ============================================================

@router.post(
    "/reindex/{kb_id}",
    response_model=ReindexResponse,
    summary="Re-index all documents in a knowledge base",
    tags=["Indexing"],
)
def reindex(kb_id: str, background_tasks: BackgroundTasks):
    kb = kb_service.get_kb(kb_id)
    if kb is None:
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")

    doc_ids = kb.get("documents", [])

    def _reindex_all():
        # Drop existing collection and rebuild from scratch
        rag_service.delete_kb(kb_id)
        for doc_id in doc_ids:
            meta = document_service.get_document(doc_id)
            if meta is None:
                continue
            file_path = DOCS_DIR / meta["name"]
            rag_service.index_document(
                kb_id=kb_id,
                doc_id=doc_id,
                filename=meta["original_name"],
                file_path=file_path,
                extension=meta["extension"],
            )

    background_tasks.add_task(_reindex_all)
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
