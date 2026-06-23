from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.core.enums import WidgetType
from app.schemas.common import ORMModel


# ── Dashboard ────────────────────────────────────────────────────────────────

class DashboardCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = None
    target_role_id: uuid.UUID | None = Field(
        default=None, description="NULL = visible to all roles in the business."
    )
    layout: list = Field(default_factory=list, description="react-grid-layout config")
    is_default: bool = False
    is_active: bool = True


class DashboardUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    description: str | None = None
    target_role_id: uuid.UUID | None = None
    layout: list | None = None
    is_default: bool | None = None
    is_active: bool | None = None


class DashboardOut(ORMModel):
    id: uuid.UUID
    business_id: uuid.UUID
    name: str
    description: str | None
    target_role_id: uuid.UUID | None
    layout: list
    is_default: bool
    is_active: bool
    created_by: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


# ── Widget ────────────────────────────────────────────────────────────────────

class WidgetCreate(BaseModel):
    widget_type: WidgetType
    title: str | None = Field(default=None, max_length=255)
    data_source_type: str | None = Field(
        default=None,
        description="'form_submissions' | 'business_events' | None for layout widgets.",
    )
    data_source_config: dict = Field(default_factory=dict)
    chart_config: dict = Field(default_factory=dict)
    position: dict = Field(
        default_factory=dict, description="{x, y, w, h} grid position."
    )
    refresh_interval_s: int | None = Field(
        default=None, ge=10, description="Refresh every N seconds. NULL = on load only."
    )


class WidgetUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    data_source_type: str | None = None
    data_source_config: dict | None = None
    chart_config: dict | None = None
    position: dict | None = None
    refresh_interval_s: int | None = None


class WidgetOut(ORMModel):
    id: uuid.UUID
    dashboard_id: uuid.UUID
    widget_type: WidgetType
    title: str | None
    data_source_type: str | None
    data_source_config: dict
    chart_config: dict
    position: dict
    refresh_interval_s: int | None
    created_at: datetime
    updated_at: datetime


# ── Widget data response ──────────────────────────────────────────────────────

class WidgetDataOut(BaseModel):
    widget_id: uuid.UUID
    widget_type: WidgetType
    data: Any
    executed_at: datetime
