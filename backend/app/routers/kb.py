import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_tenant
from app.models import Tenant
from app.schemas import KbDocumentResponse
from app.services import kb_service

router = APIRouter(prefix="/api/agents", tags=["knowledge-base"])


@router.post(
    "/{agent_id}/kb",
    response_model=KbDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_kb_document(
    agent_id: uuid.UUID,
    file: UploadFile,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    if not await kb_service.verify_agent_ownership(agent_id, tenant.id, db):
        raise HTTPException(status_code=404, detail="Agent not found")

    content = await file.read()
    doc = await kb_service.upload_document(agent_id, tenant.id, file.filename, content, db)

    return KbDocumentResponse(
        id=doc.id,
        filename=doc.filename,
        size_bytes=doc.size_bytes,
        status=doc.status,
        uploaded_at=doc.uploaded_at,
    )


@router.get("/{agent_id}/kb", response_model=list[KbDocumentResponse])
async def list_kb_documents(
    agent_id: uuid.UUID,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    if not await kb_service.verify_agent_ownership(agent_id, tenant.id, db):
        raise HTTPException(status_code=404, detail="Agent not found")

    docs = await kb_service.list_documents(agent_id, tenant.id, db)
    return [
        KbDocumentResponse(
            id=d.id,
            filename=d.filename,
            size_bytes=d.size_bytes,
            status=d.status,
            uploaded_at=d.uploaded_at,
        )
        for d in docs
    ]


@router.delete("/{agent_id}/kb/{doc_id}")
async def delete_kb_document(
    agent_id: uuid.UUID,
    doc_id: uuid.UUID,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    if not await kb_service.verify_agent_ownership(agent_id, tenant.id, db):
        raise HTTPException(status_code=404, detail="Agent not found")

    if not await kb_service.delete_document(agent_id, doc_id, tenant.id, db):
        raise HTTPException(status_code=404, detail="Document not found")
    return {"ok": True}
