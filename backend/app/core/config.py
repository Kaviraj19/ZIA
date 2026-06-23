"""Application configuration, loaded from environment / .env."""
from __future__ import annotations

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- App ---
    app_name: str = "ZIA Platform API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    # --- Security ---
    secret_key: str = "dev-insecure-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30

    # --- Database (async SQLAlchemy URL) ---
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/zia"

    # --- Super admin seed ---
    super_admin_email: str = "admin@zia.io"
    super_admin_password: str = "ChangeMe123!"
    super_admin_first_name: str = "Super"
    super_admin_last_name: str = "Admin"

    # --- CORS ---
    cors_origins: list[str] = ["*"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v: object) -> object:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
