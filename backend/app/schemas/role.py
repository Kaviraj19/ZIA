from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class RoleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    slug: str | None = Field(default=None, max_length=100, description="Auto-derived if omitted.")
    description: str | None = None
    color: str | None = Field(default=None, max_length=20)
    permissions: dict = Field(default_factory=dict)
    is_default: bool = False
    display_order: int = 0


class RoleUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    description: str | None = None
    color: str | None = Field(default=None, max_length=20)
    permissions: dict | None = None
    is_default: bool | None = None
    display_order: int | None = None
    is_active: bool | None = None


class RoleOut(ORMModel):
    id: uuid.UUID
    business_id: uuid.UUID
    name: str
    slug: str
    description: str | None
    color: str | None
    permissions: dict
    is_default: bool
    display_order: int
    is_active: bool
    created_at: datetime
