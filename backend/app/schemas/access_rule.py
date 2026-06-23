from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import ORMModel


class AccessRuleUpsert(BaseModel):
    role_id: uuid.UUID
    can_submit: bool = True
    can_view_own_submissions: bool = True
    can_view_all_submissions: bool = False
    can_edit_own_submissions: bool = False
    can_delete_own_submissions: bool = False
    can_export: bool = False


class AccessRuleOut(ORMModel):
    id: uuid.UUID
    form_id: uuid.UUID
    role_id: uuid.UUID
    can_submit: bool
    can_view_own_submissions: bool
    can_view_all_submissions: bool
    can_edit_own_submissions: bool
    can_delete_own_submissions: bool
    can_export: bool
    created_at: datetime
