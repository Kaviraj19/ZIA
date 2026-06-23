from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class SubmissionCreate(BaseModel):
    data: dict[str, Any] = Field(description="field_key → value map for the submission")


class SubmissionOut(BaseModel):
    id: uuid.UUID
    form_id: uuid.UUID
    form_version: int
    submitted_by: uuid.UUID | None
    status: str
    data: dict[str, Any]
    created_at: datetime
