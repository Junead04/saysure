from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://utternow:changeme@localhost:5432/utternow"
    SERVER_ENCRYPTION_KEY: str = "00" * 32  # hex-encoded 32-byte AES key
    GOOGLE_API_KEY: str = ""
    # Gemini Live model for the real-time voice conversation (bidiGenerateContent)
    GEMINI_LIVE_MODEL: str = "models/gemini-3.1-flash-live-preview"
    EXOTEL_API_KEY: str = ""
    EXOTEL_API_TOKEN: str = ""
    EXOTEL_ACCOUNT_SID: str = ""
    EXOTEL_SUBDOMAIN: str = "api.in.exotel.com"
    # Optional basic auth expected on the Voicebot applet WS connection.
    # Empty EXOTEL_WS_AUTH_USER disables the check.
    EXOTEL_WS_AUTH_USER: str = ""
    EXOTEL_WS_AUTH_PASSWORD: str = ""
    PUBLIC_HOST: str = "localhost:7860"

    # Optional SMTP — if set, send_email_summary sends real emails; otherwise stubs
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = ""

    @property
    def encryption_key_bytes(self) -> bytes:
        return bytes.fromhex(self.SERVER_ENCRYPTION_KEY)

    @property
    def dsn(self) -> str:
        """asyncpg-compatible DSN (postgresql:// instead of postgresql+asyncpg://)."""
        return self.DATABASE_URL.replace("postgresql+asyncpg://", "postgresql://")

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()

# Expose keys to os.environ so third-party libs (e.g. pipecat) can read them
import os
os.environ.setdefault("GOOGLE_API_KEY", settings.GOOGLE_API_KEY)
