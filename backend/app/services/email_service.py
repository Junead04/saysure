import ssl
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import aiosmtplib
from loguru import logger

from app.config import settings


async def send_otp_email(to_email: str, tenant_name: str, otp: str) -> None:
    html = f"""
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto;">
      <h2 style="color: #3ecdc6;">Your UtterNow verification code</h2>
      <p>Hi {tenant_name},</p>
      <p>Use the code below to verify your email and activate your account.</p>
      <div style="text-align:center;margin:24px 0;">
        <span style="display:inline-block;font-size:36px;font-weight:700;letter-spacing:10px;
                     padding:16px 32px;background:#f4f4f5;border-radius:8px;color:#111;">
          {otp}
        </span>
      </div>
      <p style="color:#888;font-size:13px;">
        This code expires in 10 minutes.<br>
        If you didn't create an account, you can ignore this email.
      </p>
    </div>
    """

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"{otp} is your UtterNow verification code"
    msg["From"] = settings.FROM_EMAIL
    msg["To"] = to_email
    msg.attach(MIMEText(html, "html"))

    if not settings.SMTP_HOST:
        logger.warning(f"SMTP not configured — OTP for {to_email}: {otp}")
        return

    try:
        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
            tls_context=ssl.create_default_context(),
            start_tls=True,
        )
        logger.info(f"OTP email sent to {to_email}")
    except Exception as e:
        logger.error(f"Failed to send OTP email to {to_email}: {e}")


async def send_verification_email(to_email: str, tenant_name: str, token: str) -> None:
    verify_url = f"{settings.FRONTEND_URL}/verify-email?token={token}"

    html = f"""
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto;">
      <h2 style="color: #3ecdc6;">Verify your UtterNow account</h2>
      <p>Hi {tenant_name},</p>
      <p>Thanks for signing up! Please verify your email address to activate your account.</p>
      <a href="{verify_url}"
         style="display:inline-block;padding:12px 24px;background:#3ecdc6;color:#fff;
                text-decoration:none;border-radius:6px;font-weight:600;margin:16px 0;">
        Verify Email
      </a>
      <p style="color:#888;font-size:13px;">
        This link expires in 24 hours.<br>
        If you didn't create an account, you can ignore this email.
      </p>
    </div>
    """

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "Verify your UtterNow email address"
    msg["From"] = settings.FROM_EMAIL
    msg["To"] = to_email
    msg.attach(MIMEText(html, "html"))

    if not settings.SMTP_HOST:
        logger.warning(f"SMTP not configured — verification link for {to_email}: {verify_url}")
        return

    try:
        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
            tls_context=ssl.create_default_context(),
            start_tls=True,
        )
        logger.info(f"Verification email sent to {to_email}")
    except Exception as e:
        logger.error(f"Failed to send verification email to {to_email}: {e}")
