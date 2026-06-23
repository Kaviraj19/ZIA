from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class BusinessCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    slug: str | None = Field(
        default=None,
        max_length=100,
        description="URL-safe id. Auto-derived from name if omitted.",
    )
    description: str | None = None
    industry: str | None = Field(default=None, max_length=100)
    country: str | None = Field(default=None, max_length=100)
    timezone: str = Field(default="UTC", max_length=60)


class BusinessUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    description: str | None = None
    logo_url: str | None = None
    industry: str | None = Field(default=None, max_length=100)
    country: str | None = Field(default=None, max_length=100)
    timezone: str | None = Field(default=None, max_length=60)
    is_active: bool | None = None
    settings: dict | None = None


class BusinessOut(ORMModel):
    id: uuid.UUID
    business_code: str
    name: str
    slug: str
    description: str | None
    logo_url: str | None
    industry: str | None
    country: str | None
    timezone: str
    schema_name: str
    is_active: bool
    created_by: uuid.UUID | None
    created_at: datetime
