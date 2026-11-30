from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://utternow:changeme@localhost:5432/utternow"
    SECRET_KEY: str = "change-this-in-production"
    SERVER_ENCRYPTION_KEY: str = ""  # hex-encoded 32-byte AES key
    EXOTEL_API_KEY: str = ""
    EXOTEL_API_TOKEN: str = ""
    EXOTEL_ACCOUNT_SID: str = ""
    EXOTEL_SUBDOMAIN: str = "api.in.exotel.com"
    EXOTEL_APP_ID: str = ""  # shared App Bazaar flow id (Voicebot applet)
    CREDIT_VALUE_INR: str = "9.00"  # rupees per credit
    GOOGLE_API_KEY: str = ""
    CALL_SERVICE_PUBLIC_HOST: str = "localhost:7860"
    AZURE_STORAGE_CONNECTION_STRING: str = (
        "DefaultEndpointsProtocol=http;"
        "AccountName=devstoreaccount1;"
        "AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/"
        "K1SZFPTOtr/KBHBeksoGMGw==;"
        "BlobEndpoint=http://azurite:10000/devstoreaccount1;"
    )
    AZURE_STORAGE_CONTAINER_NAME: str = "kb-documents"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    COOKIE_SECURE: bool = False  # set True in production (HTTPS only)
    ALLOWED_ORIGINS: list[str] = ["http://localhost:5173", "https://dev.utternow.ai", "https://utternow.ai"]
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    FROM_EMAIL: str = "noreply@utternow.ai"
    FRONTEND_URL: str = "https://dev.utternow.ai"

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
