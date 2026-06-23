from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import ORMModel


class PublishRequest(BaseModel):
    changelog: str | None = None


class VersionOut(ORMModel):
    id: uuid.UUID
    form_id: uuid.UUID
    version_number: int
    schema_snapshot: dict
    changelog: str | None
    published_at: datetime | None
    published_by: uuid.UUID | None
    is_active: bool
    created_at: datetime
