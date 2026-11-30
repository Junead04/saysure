

import uuid

from azure.storage.blob.aio import BlobServiceClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Agent, KbDocument


def _get_container_client():
    blob_service = BlobServiceClient.from_connection_string(settings.AZURE_STORAGE_CONNECTION_STRING)
    return blob_service.get_container_client(settings.AZURE_STORAGE_CONTAINER_NAME)


async def verify_agent_ownership(
    agent_id: uuid.UUID, tenant_id: uuid.UUID, db: AsyncSession
) -> Agent | None:
    agent = await db.get(Agent, agent_id)
    if not agent or agent.tenant_id != tenant_id:
        return None
    return agent


async def upload_document(
    agent_id: uuid.UUID,
    tenant_id: uuid.UUID,
    filename: str,
    content: bytes,
    db: AsyncSession,
) -> KbDocument:
    doc_id = uuid.uuid4()
    blob_path = f"kb/{tenant_id}/{doc_id}/{filename}"

    container = _get_container_client()
    async with container:
        blob = container.get_blob_client(blob_path)
        await blob.upload_blob(content, overwrite=True)

    doc = KbDocument(
        id=doc_id,
        tenant_id=tenant_id,
        agent_id=agent_id,
        filename=filename,
        blob_url=blob_path,
        size_bytes=len(content),
        status="ready",
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return doc


async def list_documents(
    agent_id: uuid.UUID, tenant_id: uuid.UUID, db: AsyncSession
) -> list[KbDocument]:
    result = await db.execute(
        select(KbDocument)
        .where(KbDocument.agent_id == agent_id, KbDocument.tenant_id == tenant_id)
        .order_by(KbDocument.uploaded_at.desc())
    )
    return list(result.scalars().all())


async def delete_document(
    agent_id: uuid.UUID, doc_id: uuid.UUID, tenant_id: uuid.UUID, db: AsyncSession
) -> bool:
    result = await db.execute(
        select(KbDocument).where(
            KbDocument.id == doc_id,
            KbDocument.agent_id == agent_id,
            KbDocument.tenant_id == tenant_id,
        )
    )
    doc = result.scalar_one_or_none()
    if not doc:
        return False

    container = _get_container_client()
    async with container:
        blob = container.get_blob_client(doc.blob_url)
        await blob.delete_blob(delete_snapshots="include")

    await db.delete(doc)
    await db.commit()
    return True
