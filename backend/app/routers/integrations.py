from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_tenant
from app.models import Tenant
from app.schemas import (
    ServiceNowConnectRequest,
    ServiceNowResponse,
    ServiceNowTestResponse,
)
from app.services import integration_service
from app.services.integration_service import CredentialNotFoundError

router = APIRouter(prefix="/api/integrations", tags=["integrations"])


@router.get("/servicenow", response_model=list[ServiceNowResponse])
async def list_servicenow(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    return await integration_service.list_credentials(tenant.id, db)


@router.post("/servicenow", response_model=ServiceNowResponse, status_code=201)
async def connect_servicenow(
    data: ServiceNowConnectRequest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    cred = await integration_service.connect(
        tenant_id=tenant.id,
        name=data.name,
        instance_url=data.instance_url,
        api_key=data.api_key,
        username=data.username,
        password=data.password,
        db=db,
    )
    return cred


@router.post("/servicenow/{credential_id}/test", response_model=ServiceNowTestResponse)
async def test_servicenow(
    credential_id: UUID,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    try:
        success, message = await integration_service.test_connection(credential_id, tenant.id, db)
    except CredentialNotFoundError:
        raise HTTPException(status_code=404, detail="ServiceNow credential not found")

    return ServiceNowTestResponse(success=success, message=message)


@router.delete("/servicenow/{credential_id}")
async def disconnect_servicenow(
    credential_id: UUID,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    if not await integration_service.disconnect(credential_id, tenant.id, db):
        raise HTTPException(status_code=404, detail="ServiceNow credential not found")
    return {"ok": True}


@router.get("/servicenow/{credential_id}/incidents")
async def get_servicenow_incidents(
    credential_id: UUID,
    limit: int = 10,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Example endpoint that fetches incidents from ServiceNow using basic auth or API key."""
    try:
        response = await integration_service.make_servicenow_request(
            credential_id=credential_id,
            tenant_id=tenant.id,
            db=db,
            method="GET",
            endpoint="/api/now/table/incident",
            params={"sysparm_limit": limit},
        )

        if response.status_code == 200:
            return response.json()
        else:
            raise HTTPException(
                status_code=response.status_code,
                detail=f"ServiceNow API returned status {response.status_code}: {response.text}"
            )
    except integration_service.CredentialNotFoundError:
        raise HTTPException(status_code=404, detail="ServiceNow credential not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Request failed: {str(e)}")
