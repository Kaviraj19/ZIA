from __future__ import annotations

import uuid
from datetime import datetime

from app.schemas.common import ORMModel


class AuditLogOut(ORMModel):
    id: uuid.UUID
    user_id: uuid.UUID | None
    business_id: uuid.UUID | None
    action: str
    entity_type: str | None
    entity_id: uuid.UUID | None
    old_values: dict | None
    new_values: dict | None
    created_at: datetime
