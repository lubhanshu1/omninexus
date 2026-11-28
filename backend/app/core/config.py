import os
from typing import List

from dotenv import load_dotenv

load_dotenv()


class Settings:
    def __init__(self) -> None:
        self.DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./omninexus.db")
        openai_key = os.getenv("OPENAI_API_KEY", "").strip()
        self.OPENAI_API_KEY = "" if openai_key.lower().startswith(("replace-", "your-", "example-")) else openai_key
        self.OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4.1-mini").strip()

        jwt_secret = os.getenv("JWT_SECRET_KEY")
        if not jwt_secret:
            raise RuntimeError(
                "JWT_SECRET_KEY must be set to a strong random secret before starting OmniNexus."
            )
        placeholder_secrets = {
            "replace-with-a-random-secret-at-least-32-characters-long",
            "changeme",
            "change-me",
            "secret",
        }
        if jwt_secret.strip().lower() in placeholder_secrets:
            raise RuntimeError("JWT_SECRET_KEY is still a placeholder; configure a unique secret.")
        if len(jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET_KEY must be at least 32 characters long.")
        if os.getenv("ENVIRONMENT", "development").strip().lower() == "production" and jwt_secret.strip().lower().startswith(("replace-", "your-", "example-")):
            raise RuntimeError("Production JWT_SECRET_KEY cannot be a placeholder.")
        self.JWT_SECRET_KEY = jwt_secret

        self.JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
        self.ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
        self.ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
        self.ADMIN_EMAILS = {
            email.strip().lower()
            for email in os.getenv("ADMIN_EMAILS", "").split(",")
            if email.strip()
        }

        cors_value = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001,https://omninexus.vercel.app,https://omninexus-9w2l.vercel.app",
        )
        self.CORS_ORIGINS: List[str] = [
            origin.strip() for origin in cors_value.split(",") if origin.strip()
        ]
        # Permit the frontend's Vercel production and preview URLs. Custom
        # domains should remain explicitly listed in CORS_ORIGINS.
        self.CORS_ORIGIN_REGEX = os.getenv(
            "CORS_ORIGIN_REGEX",
            r"^https://[a-z0-9-]+\\.vercel\\.app$",
        ).strip() or None


settings = Settings()
