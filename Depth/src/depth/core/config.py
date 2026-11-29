from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

JWT_TTL_SECONDS = 86_400
SESSION_COOKIE = "depth_session"
SESSION_PROOF_COOKIE = "depth_session_proof"
REFRESH_COOKIE = "depth_refresh"
RECOVERY_COOKIE = "depth_recovery"
PKCE_COOKIE = "depth_recovery_verifier"
SIGNUP_PKCE_COOKIE = "depth_signup_verifier"
GOOGLE_PKCE_COOKIE = "depth_google_verifier"
RECOVERY_TTL_SECONDS = 900
COOKIE_PATH = "/api"
BACKEND_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_ROOT / ".env", env_file_encoding="utf-8", extra="ignore",
        hide_input_in_errors=True,
    )

    database_url: str
    supabase_url: str
    supabase_publishable_key: SecretStr = Field(repr=False)
    supabase_secret_key: SecretStr | None = Field(default=None, repr=False)
    frontend_url: str = "http://localhost:5173"
    api_url: str = "http://localhost:8000"
    cookie_secure: bool = False
    openai_api_key: SecretStr | None = Field(default=None, repr=False)
    payments_mode: Literal["mock", "stripe_test"] = "mock"
    stripe_secret_key: SecretStr | None = Field(default=None, repr=False)
    stripe_complete_report_price_id: str | None = None
    stripe_cycle_price_id: str | None = None
    stripe_human_review_price_id: str | None = None
    stripe_webhook_secret: SecretStr | None = Field(default=None, repr=False)
    # Outgoing email (Hostinger: smtp.hostinger.com:465). Port 465 uses implicit TLS; other ports use STARTTLS.
    smtp_host: str | None = None
    smtp_port: int = Field(default=465, gt=0, lt=65536)
    smtp_username: str | None = None
    smtp_password: SecretStr | None = Field(default=None, repr=False)
    smtp_from: str | None = None
    smtp_from_name: str | None = None
    owner_email: str | None = None
    free_assessment_max_output_tokens: int = Field(default=16384, gt=0)
    free_assessment_model: str = Field(default="gpt-5", min_length=1)
    # "minimal" is the lowest effort gpt-5 accepts; gpt-5.1 also accepts "none".
    free_assessment_reasoning_effort: Literal["none", "minimal", "low", "medium", "high"] = "minimal"

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, value: str) -> str:
        parsed = urlsplit(value)
        if (parsed.scheme != "https" or not parsed.hostname or parsed.username
                or parsed.password or parsed.query or parsed.fragment
                or parsed.path not in ("", "/")):
            raise ValueError("SUPABASE_URL must be an HTTPS origin")
        return value.rstrip("/")

    @field_validator("frontend_url", "api_url")
    @classmethod
    def validate_origin(cls, value: str) -> str:
        parsed = urlsplit(value)
        if (
            parsed.scheme not in ("http", "https") or not parsed.hostname
            or parsed.username or parsed.password or parsed.query or parsed.fragment
            or parsed.path not in ("", "/")
        ):
            raise ValueError("URL must be an http(s) origin without a path")
        return value.rstrip("/")

    @field_validator(
        "stripe_human_review_price_id", "smtp_host", "smtp_username", "smtp_from", "smtp_from_name", "owner_email",
        mode="before",
    )
    @classmethod
    def blank_as_unset(cls, value: object) -> object:
        # A blank `SMTP_HOST=` line in .env means "not configured".
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator("smtp_port", mode="before")
    @classmethod
    def blank_port_as_default(cls, value: object) -> object:
        return 465 if isinstance(value, str) and not value.strip() else value

    @field_validator("smtp_password", mode="before")
    @classmethod
    def blank_password_as_unset(cls, value: object) -> object:
        return None if isinstance(value, str) and not value else value

    @field_validator("smtp_host")
    @classmethod
    def validate_smtp_host(cls, value: str | None) -> str | None:
        if value is not None and not all(part and part.replace("-", "").isalnum() for part in value.split(".")):
            raise ValueError("SMTP_HOST must be a host name such as smtp.hostinger.com")
        return value

    @field_validator("smtp_username", "smtp_from", "owner_email")
    @classmethod
    def validate_email_address(cls, value: str | None) -> str | None:
        if value is None:
            return None
        local, at, domain = value.partition("@")
        if (
            not at or not local or "@" in domain or "." not in domain.strip(".")
            or any(c.isspace() or c in "<>,;:\"()[]\\" for c in value)
        ):
            raise ValueError("Must be a plain email address such as reviews@example.com")
        return value

    @field_validator("smtp_from_name")
    @classmethod
    def validate_display_name(cls, value: str | None) -> str | None:
        if value is not None and (len(value) > 80 or any(c in "\r\n<>\"" for c in value)):
            raise ValueError("SMTP_FROM_NAME must be a short name without quotes or angle brackets")
        return value

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        value = value.strip()
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                value = "postgresql+psycopg://" + value[len(prefix):]
                break
        if not value.startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL must be a PostgreSQL connection URL")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
