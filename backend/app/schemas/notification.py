from __future__ import annotations

import uuid
from datetime import datetime

from app.core.enums import NotificationChannel
from app.schemas.common import ORMModel


class NotificationOut(ORMModel):
    id: uuid.UUID
    business_id: uuid.UUID | None
    channel: NotificationChannel
    type: str
    title: str
    body: str | None
    action_url: str | None
    data: dict
    is_read: bool
    read_at: datetime | None
    created_at: datetime
