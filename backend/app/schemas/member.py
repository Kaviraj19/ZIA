from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.schemas.common import ORMModel
from app.schemas.user import UserOut


class MemberCreate(BaseModel):
    """Add a member to a business.

    Either reference an existing user via `user_id`, or create a new user inline
    by providing `email` + `password` (the platform-user onboarding flow).
    """

    role_id: uuid.UUID
    user_id: uuid.UUID | None = None

    # Inline user creation
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    first_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=30)

    custom_permissions: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def _check_user_source(self) -> MemberCreate:
        if self.user_id is None and not (self.email and self.password):
            raise ValueError("Provide either user_id, or email + password to create a new user.")
        if self.user_id is not None and self.email:
            raise ValueError("Provide either user_id or email, not both.")
        return self


class MemberUpdate(BaseModel):
    role_id: uuid.UUID | None = None
    custom_permissions: dict | None = None
    is_active: bool | None = None


class MemberOut(ORMModel):
    id: uuid.UUID
    business_id: uuid.UUID
    user_id: uuid.UUID
    role_id: uuid.UUID
    custom_permissions: dict
    is_active: bool
    assigned_by: uuid.UUID | None
    created_at: datetime


class MemberDetail(MemberOut):
    user: UserOut
