from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.core.enums import FormStatus
from app.schemas.common import ORMModel


class FormCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    slug: str | None = Field(default=None, max_length=120, description="Auto-derived if omitted.")
    description: str | None = None
    allow_anonymous: bool = False
    allow_multiple_submissions: bool = True
    settings: dict = Field(default_factory=dict)


class FormUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    description: str | None = None
    allow_anonymous: bool | None = None
    allow_multiple_submissions: bool | None = None
    settings: dict | None = None
    status: FormStatus | None = Field(
        default=None, description="Only 'archived'/'deprecated' transitions; publish via /publish."
    )


class FormOut(ORMModel):
    id: uuid.UUID
    business_id: uuid.UUID
    name: str
    slug: str
    description: str | None
    status: FormStatus
    current_version: int
    submission_table_name: str | None
    allow_anonymous: bool
    allow_multiple_submissions: bool
    settings: dict
    created_by: uuid.UUID | None
    created_at: datetime
    updated_at: datetime
