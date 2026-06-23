"""Dashboard widget CRUD (public.dashboard_widgets)."""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.exceptions import NotFoundError, ValidationError
from app.models.dashboard import DashboardWidget
from app.models.user import User
from app.schemas.dashboard import WidgetCreate, WidgetUpdate

_VALID_DATA_SOURCE_TYPES = {"form_submissions", "business_events"}


def _validate_widget(payload: WidgetCreate | WidgetUpdate) -> None:
    dst = getattr(payload, "data_source_type", None)
    if dst is not None and dst not in _VALID_DATA_SOURCE_TYPES:
        raise ValidationError(
            f"Unsupported data_source_type '{dst}'. "
            f"Allowed: {', '.join(sorted(_VALID_DATA_SOURCE_TYPES))}"
        )


async def create_widget(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    payload: WidgetCreate,
    request: Request | None = None,
) -> DashboardWidget:
    _validate_widget(payload)
    widget = DashboardWidget(
        dashboard_id=dashboard_id,
        widget_type=payload.widget_type,
        title=payload.title,
        data_source_type=payload.data_source_type,
        data_source_config=payload.data_source_config,
        chart_config=payload.chart_config,
        position=payload.position,
        refresh_interval_s=payload.refresh_interval_s,
    )
    db.add(widget)
    await db.flush()
    await record_audit(
        db,
        action="widget.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="dashboard_widgets",
        entity_id=widget.id,
        new_values={"widget_type": payload.widget_type.value, "title": payload.title},
        request=request,
    )
    return widget


async def get_widget(
    db: AsyncSession, *, dashboard_id: uuid.UUID, widget_id: uuid.UUID
) -> DashboardWidget:
    widget = await db.get(DashboardWidget, widget_id)
    if widget is None or widget.dashboard_id != dashboard_id:
        raise NotFoundError("Widget not found")
    return widget


async def list_widgets(
    db: AsyncSession, *, dashboard_id: uuid.UUID
) -> list[DashboardWidget]:
    res = await db.execute(
        select(DashboardWidget)
        .where(DashboardWidget.dashboard_id == dashboard_id)
        .order_by(DashboardWidget.created_at)
    )
    return list(res.scalars())


async def update_widget(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    widget_id: uuid.UUID,
    payload: WidgetUpdate,
    request: Request | None = None,
) -> DashboardWidget:
    _validate_widget(payload)
    widget = await get_widget(db, dashboard_id=dashboard_id, widget_id=widget_id)
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(widget, k, v)
    await record_audit(
        db,
        action="widget.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="dashboard_widgets",
        entity_id=widget.id,
        new_values=data,
        request=request,
    )
    return widget


async def delete_widget(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    widget_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    widget = await get_widget(db, dashboard_id=dashboard_id, widget_id=widget_id)
    wid = widget.id
    await db.delete(widget)
    await record_audit(
        db,
        action="widget.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="dashboard_widgets",
        entity_id=wid,
        request=request,
    )
