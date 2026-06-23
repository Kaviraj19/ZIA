from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import ORMModel


class PlatformAssignmentCreate(BaseModel):
    user_id: uuid.UUID
    can_manage_members: bool = True
    can_manage_forms: bool = True
    can_manage_dashboards: bool = True
    can_manage_workflows: bool = False
    can_view_analytics: bool = True
    can_manage_settings: bool = False


class PlatformAssignmentUpdate(BaseModel):
    can_manage_members: bool | None = None
    can_manage_forms: bool | None = None
    can_manage_dashboards: bool | None = None
    can_manage_workflows: bool | None = None
    can_view_analytics: bool | None = None
    can_manage_settings: bool | None = None


class PlatformAssignmentOut(ORMModel):
    id: uuid.UUID
    user_id: uuid.UUID
    business_id: uuid.UUID
    can_manage_members: bool
    can_manage_forms: bool
    can_manage_dashboards: bool
    can_manage_workflows: bool
    can_view_analytics: bool
    can_manage_settings: bool
    assigned_by: uuid.UUID | None
    created_at: datetime
