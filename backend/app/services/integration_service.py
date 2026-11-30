from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ServiceNowCredential
from app.security import decrypt_value, encrypt_value


async def list_credentials(tenant_id: UUID, db: AsyncSession) -> list[ServiceNowCredential]:
    result = await db.execute(
        select(ServiceNowCredential)
        .where(ServiceNowCredential.tenant_id == tenant_id)
        .order_by(ServiceNowCredential.created_at.desc())
    )
    return list(result.scalars().all())


async def get_credential(credential_id: UUID, tenant_id: UUID, db: AsyncSession) -> ServiceNowCredential | None:
    result = await db.execute(
        select(ServiceNowCredential).where(
            ServiceNowCredential.id == credential_id,
            ServiceNowCredential.tenant_id == tenant_id,
        )
    )
    return result.scalar_one_or_none()


async def connect(
    tenant_id: UUID,
    name: str,
    instance_url: str,
    api_key: str | None = None,
    username: str | None = None,
    password: str | None = None,
    db: AsyncSession = None,
) -> ServiceNowCredential:
    cred = ServiceNowCredential(
        tenant_id=tenant_id,
        name=name,
        instance_url=instance_url.rstrip("/"),
    )

    if api_key:
        cred.api_key_encrypted = encrypt_value(api_key)
    elif username and password:
        cred.username_encrypted = encrypt_value(username)
        cred.password_encrypted = encrypt_value(password)

    db.add(cred)
    await db.commit()
    await db.refresh(cred)
    return cred


async def test_connection(credential_id: UUID, tenant_id: UUID, db: AsyncSession) -> tuple[bool, str]:
    cred = await get_credential(credential_id, tenant_id, db)
    if not cred:
        raise CredentialNotFoundError()

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            # Use basic auth if username/password are set, otherwise use API key
            if cred.username_encrypted and cred.password_encrypted:
                username = decrypt_value(cred.username_encrypted)
                password = decrypt_value(cred.password_encrypted)
                resp = await client.get(
                    f"{cred.instance_url}/api/now/table/incident",
                    params={"sysparm_limit": 1},
                    auth=(username, password),
                )
            else:
                decrypted_key = decrypt_value(cred.api_key_encrypted)
                resp = await client.get(
                    f"{cred.instance_url}/api/now/table/incident",
                    params={"sysparm_limit": 1},
                    headers={"x-sn-apikey": decrypted_key},
                )
        if resp.status_code == 200:
            return True, "Connection successful"
        return False, f"ServiceNow returned status {resp.status_code}"
    except httpx.HTTPError as exc:
        return False, f"Connection failed: {str(exc)}"


async def disconnect(credential_id: UUID, tenant_id: UUID, db: AsyncSession) -> bool:
    cred = await get_credential(credential_id, tenant_id, db)
    if not cred:
        return False

    await db.delete(cred)
    await db.commit()
    return True


async def make_servicenow_request(
    credential_id: UUID,
    tenant_id: UUID,
    db: AsyncSession,
    method: str,
    endpoint: str,
    **kwargs
) -> httpx.Response:
    """
    Make an authenticated request to ServiceNow using stored credentials.

    Args:
        credential_id: UUID of the ServiceNow credential
        tenant_id: UUID of the tenant
        db: Database session
        method: HTTP method (GET, POST, PUT, DELETE)
        endpoint: ServiceNow API endpoint (e.g., "/api/now/table/incident")
        **kwargs: Additional arguments to pass to httpx request (params, json, etc.)

    Returns:
        httpx.Response object
    """
    cred = await get_credential(credential_id, tenant_id, db)
    if not cred:
        raise CredentialNotFoundError()

    async with httpx.AsyncClient(timeout=15.0) as client:
        url = f"{cred.instance_url}{endpoint}"

        # Use basic auth if username/password are set, otherwise use API key
        if cred.username_encrypted and cred.password_encrypted:
            username = decrypt_value(cred.username_encrypted)
            password = decrypt_value(cred.password_encrypted)
            kwargs["auth"] = (username, password)
        else:
            decrypted_key = decrypt_value(cred.api_key_encrypted)
            if "headers" not in kwargs:
                kwargs["headers"] = {}
            kwargs["headers"]["x-sn-apikey"] = decrypted_key

        return await client.request(method, url, **kwargs)


class CredentialNotFoundError(Exception):
    pass
