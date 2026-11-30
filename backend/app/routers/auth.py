from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.schemas import SignupRequest, LoginRequest, TokenResponse
from app.security import create_access_token
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])
limiter = Limiter(key_func=get_remote_address)

COOKIE_SETTINGS = dict(
    key="refresh_token",
    httponly=True,
    secure=settings.COOKIE_SECURE,
    samesite="lax",
    max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
    path="/",
)


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(value=token, **COOKIE_SETTINGS)


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key="refresh_token", path="/")


@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def signup(data: SignupRequest, response: Response, db: AsyncSession = Depends(get_db)):
    try:
        tenant, access_token, refresh_token = await auth_service.signup(data.name, data.email, data.password, db)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))

    _set_refresh_cookie(response, refresh_token)
    return TokenResponse(
        access_token=access_token,
        tenant_id=str(tenant.id),
        tenant_name=tenant.name,
        email_verified=tenant.email_verified,
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("5/minute")
async def login(request: Request, data: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    try:
        tenant, access_token, refresh_token = await auth_service.login(data.email, data.password, db)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    _set_refresh_cookie(response, refresh_token)
    return TokenResponse(
        access_token=access_token,
        tenant_id=str(tenant.id),
        tenant_name=tenant.name,
        email_verified=tenant.email_verified,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh(response: Response, db: AsyncSession = Depends(get_db), refresh_token: str | None = Cookie(default=None)):
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No refresh token")

    try:
        tenant, access_token, new_refresh_token = await auth_service.refresh_session(refresh_token, db)
    except ValueError as e:
        _clear_refresh_cookie(response)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    _set_refresh_cookie(response, new_refresh_token)
    return TokenResponse(
        access_token=access_token,
        tenant_id=str(tenant.id),
        tenant_name=tenant.name,
        email_verified=tenant.email_verified,
    )


@router.post("/logout")
async def logout(response: Response, db: AsyncSession = Depends(get_db), refresh_token: str | None = Cookie(default=None)):
    if refresh_token:
        await auth_service.logout(refresh_token, db)
    _clear_refresh_cookie(response)
    return {"message": "Logged out"}


@router.post("/logout-all")
async def logout_all(response: Response, db: AsyncSession = Depends(get_db), refresh_token: str | None = Cookie(default=None)):
    if refresh_token:
        token_hash = __import__('app.security', fromlist=['hash_token']).hash_token(refresh_token)
        from sqlalchemy import select
        from app.models.refresh_token import RefreshToken
        result = await db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        rt = result.scalars().first()
        if rt:
            await auth_service.logout_all(rt.tenant_id, db)
    _clear_refresh_cookie(response)
    return {"message": "Logged out from all devices"}


class OtpVerifyRequest(BaseModel):
    email: EmailStr
    otp: str


class ResendOtpRequest(BaseModel):
    email: EmailStr


@router.post("/verify-otp", response_model=TokenResponse)
async def verify_otp(data: OtpVerifyRequest, response: Response, db: AsyncSession = Depends(get_db)):
    try:
        tenant = await auth_service.verify_otp(data.email, data.otp, db)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    refresh_token = await auth_service._create_refresh_token(tenant.id, db)
    access_token = create_access_token(tenant.id)
    _set_refresh_cookie(response, refresh_token)
    return TokenResponse(
        access_token=access_token,
        tenant_id=str(tenant.id),
        tenant_name=tenant.name,
        email_verified=tenant.email_verified,
    )


@router.post("/resend-otp")
async def resend_otp(data: ResendOtpRequest, db: AsyncSession = Depends(get_db)):
    try:
        await auth_service.resend_otp(data.email, db)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return {"message": "OTP sent."}


@router.get("/verify-email")
async def verify_email(token: str, db: AsyncSession = Depends(get_db)):
    try:
        await auth_service.verify_email(token, db)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return {"message": "Email verified successfully."}


class ResendRequest(BaseModel):
    email: EmailStr


@router.post("/resend-verification")
async def resend_verification(data: ResendRequest, db: AsyncSession = Depends(get_db)):
    try:
        await auth_service.resend_verification(data.email, db)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return {"message": "Verification email sent."}
