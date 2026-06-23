from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from app.core.enums import PlatformRole
from app.schemas.common import ORMModel


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    first_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    # super_admin may create either role; platform_user creation is admin-only (enforced in service).
    platform_role: PlatformRole = PlatformRole.platform_user


class UserUpdate(BaseModel):
    first_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    avatar_url: str | None = None
    is_active: bool | None = None


class UserOut(ORMModel):
    id: uuid.UUID
    email: EmailStr
    first_name: str | None
    last_name: str | None
    phone: str | None
    avatar_url: str | None
    platform_role: PlatformRole
    is_active: bool
    email_verified: bool
    last_login_at: datetime | None
    created_at: datetime
