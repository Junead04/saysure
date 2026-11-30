import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Tenant
from app.models.refresh_token import RefreshToken
from app.security import hash_password, verify_password, create_access_token, hash_token
from app.services.credit_service import add_credits
from app.services.email_service import send_verification_email, send_otp_email

SIGNUP_BONUS_CREDITS = Decimal("100.0000")
VERIFICATION_TOKEN_EXPIRY_HOURS = 24
OTP_EXPIRY_MINUTES = 10


def _generate_otp() -> tuple[str, str]:
    """Return (plain_otp, sha256_hash)."""
    import hashlib
    otp = str(secrets.randbelow(900000) + 100000)  # guaranteed 6 digits
    otp_hash = hashlib.sha256(otp.encode()).hexdigest()
    return otp, otp_hash


async def _create_refresh_token(tenant_id, db: AsyncSession) -> str:
    raw_token = secrets.token_urlsafe(64)
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    rt = RefreshToken(
        tenant_id=tenant_id,
        token_hash=hash_token(raw_token),
        expires_at=expires_at,
    )
    db.add(rt)
    await db.commit()
    return raw_token


async def signup(name: str, email: str, password: str, db: AsyncSession) -> tuple[Tenant, str, str]:
    """Create a new tenant. Returns (tenant, access_token, refresh_token)."""
    result = await db.execute(select(Tenant).where(Tenant.email == email))
    if result.scalars().first():
        raise ValueError("Email already registered")

    tenant = Tenant(
        name=name,
        email=email,
        password_hash=hash_password(password),
        email_verified=True,
    )
    db.add(tenant)
    await db.commit()
    await db.refresh(tenant)

    await add_credits(tenant.id, SIGNUP_BONUS_CREDITS, "bonus", "Welcome bonus — 100 free minutes", db)

    refresh_token = await _create_refresh_token(tenant.id, db)
    access_token = create_access_token(tenant.id)

    return tenant, access_token, refresh_token


async def login(email: str, password: str, db: AsyncSession) -> tuple[Tenant, str, str]:
    """Authenticate. Returns (tenant, access_token, refresh_token)."""
    result = await db.execute(select(Tenant).where(Tenant.email == email))
    tenant = result.scalars().first()

    if not tenant or not verify_password(password, tenant.password_hash):
        raise ValueError("Invalid email or password")

    refresh_token = await _create_refresh_token(tenant.id, db)
    access_token = create_access_token(tenant.id)

    return tenant, access_token, refresh_token


async def refresh_session(raw_token: str, db: AsyncSession) -> tuple[Tenant, str, str]:
    """Rotate refresh token. Returns (tenant, new_access_token, new_refresh_token)."""
    token_hash = hash_token(raw_token)
    result = await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    rt = result.scalars().first()

    if not rt or rt.revoked:
        raise ValueError("Invalid refresh token")

    if rt.expires_at < datetime.now(timezone.utc):
        raise ValueError("Refresh token expired")

    # Revoke the used token (rotation)
    rt.revoked = True
    await db.commit()

    tenant = await db.get(Tenant, rt.tenant_id)
    if not tenant:
        raise ValueError("Tenant not found")

    new_refresh_token = await _create_refresh_token(tenant.id, db)
    new_access_token = create_access_token(tenant.id)

    return tenant, new_access_token, new_refresh_token


async def logout(raw_token: str, db: AsyncSession) -> None:
    """Revoke the given refresh token."""
    token_hash = hash_token(raw_token)
    result = await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    rt = result.scalars().first()
    if rt:
        rt.revoked = True
        await db.commit()


async def logout_all(tenant_id, db: AsyncSession) -> None:
    """Revoke all refresh tokens for a tenant (logout from all devices)."""
    result = await db.execute(
        select(RefreshToken).where(RefreshToken.tenant_id == tenant_id, RefreshToken.revoked == False)
    )
    for rt in result.scalars().all():
        rt.revoked = True
    await db.commit()


async def verify_otp(email: str, otp: str, db: AsyncSession) -> Tenant:
    import hashlib
    result = await db.execute(select(Tenant).where(Tenant.email == email))
    tenant = result.scalars().first()

    if not tenant:
        raise ValueError("No account found with that email.")

    if tenant.email_verified:
        return tenant

    if not tenant.otp_code_hash or not tenant.otp_expires_at:
        raise ValueError("No OTP was requested. Please sign up again.")

    if tenant.otp_expires_at < datetime.now(timezone.utc):
        raise ValueError("OTP has expired. Please request a new one.")

    if hashlib.sha256(otp.encode()).hexdigest() != tenant.otp_code_hash:
        raise ValueError("Invalid OTP. Please try again.")

    tenant.email_verified = True
    tenant.otp_code_hash = None
    tenant.otp_expires_at = None
    await db.commit()
    await db.refresh(tenant)
    return tenant


async def resend_otp(email: str, db: AsyncSession) -> None:
    result = await db.execute(select(Tenant).where(Tenant.email == email))
    tenant = result.scalars().first()

    if not tenant:
        raise ValueError("No account found with that email.")

    if tenant.email_verified:
        raise ValueError("Email is already verified.")

    otp, otp_hash = _generate_otp()
    tenant.otp_code_hash = otp_hash
    tenant.otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=OTP_EXPIRY_MINUTES)
    await db.commit()

    await send_otp_email(email, tenant.name, otp)


async def verify_email(token: str, db: AsyncSession) -> Tenant:
    result = await db.execute(select(Tenant).where(Tenant.verification_token == token))
    tenant = result.scalars().first()

    if not tenant:
        raise ValueError("Invalid verification link.")

    if tenant.email_verified:
        return tenant

    if tenant.verification_token_expires_at < datetime.now(timezone.utc):
        raise ValueError("Verification link has expired. Please request a new one.")

    tenant.email_verified = True
    tenant.verification_token = None
    tenant.verification_token_expires_at = None
    await db.commit()
    await db.refresh(tenant)
    return tenant


async def resend_verification(email: str, db: AsyncSession) -> None:
    result = await db.execute(select(Tenant).where(Tenant.email == email))
    tenant = result.scalars().first()

    if not tenant:
        raise ValueError("No account found with that email.")

    if tenant.email_verified:
        raise ValueError("Email is already verified.")

    token = secrets.token_urlsafe(32)
    tenant.verification_token = token
    tenant.verification_token_expires_at = datetime.now(timezone.utc) + timedelta(hours=VERIFICATION_TOKEN_EXPIRY_HOURS)
    await db.commit()

    await send_verification_email(email, tenant.name, token)
