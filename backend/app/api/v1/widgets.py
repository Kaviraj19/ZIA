from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import assert_capability, assert_can_view_business, get_active_business
from app.core.enums import Capability
from app.schemas.dashboard import WidgetCreate, WidgetDataOut, WidgetOut, WidgetUpdate
from app.services import dashboard_service, widget_service
from app.services.widget_query import execute_widget_data
from app.services.form_service import get_form

router = APIRouter(
    prefix="/businesses/{business_id}/dashboards/{dashboard_id}/widgets",
    tags=["dashboard-widgets"],
)


@router.post("", response_model=WidgetOut, status_code=status.HTTP_201_CREATED)
async def create_widget(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    payload: WidgetCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> WidgetOut:
    await assert_capability(db, actor, business_id, Capability.manage_dashboards)
    await dashboard_service.get_dashboard(db, business_id=business_id, dashboard_id=dashboard_id)
    widget = await widget_service.create_widget(
        db,
        actor=actor,
        business_id=business_id,
        dashboard_id=dashboard_id,
        payload=payload,
        request=request,
    )
    return WidgetOut.model_validate(widget)


@router.get("", response_model=list[WidgetOut])
async def list_widgets(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> list[WidgetOut]:
    await assert_can_view_business(db, actor, business_id)
    await dashboard_service.get_dashboard(db, business_id=business_id, dashboard_id=dashboard_id)
    widgets = await widget_service.list_widgets(db, dashboard_id=dashboard_id)
    return [WidgetOut.model_validate(w) for w in widgets]


@router.get("/{widget_id}", response_model=WidgetOut)
async def get_widget(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    widget_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> WidgetOut:
    await assert_can_view_business(db, actor, business_id)
    widget = await widget_service.get_widget(db, dashboard_id=dashboard_id, widget_id=widget_id)
    return WidgetOut.model_validate(widget)


@router.patch("/{widget_id}", response_model=WidgetOut)
async def update_widget(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    widget_id: uuid.UUID,
    payload: WidgetUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> WidgetOut:
    await assert_capability(db, actor, business_id, Capability.manage_dashboards)
    widget = await widget_service.update_widget(
        db,
        actor=actor,
        business_id=business_id,
        dashboard_id=dashboard_id,
        widget_id=widget_id,
        payload=payload,
        request=request,
    )
    return WidgetOut.model_validate(widget)


@router.delete("/{widget_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_widget(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    widget_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_dashboards)
    await widget_service.delete_widget(
        db,
        actor=actor,
        business_id=business_id,
        dashboard_id=dashboard_id,
        widget_id=widget_id,
        request=request,
    )


@router.get("/{widget_id}/data", response_model=WidgetDataOut)
async def get_widget_data(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    widget_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> WidgetDataOut:
    """Execute the widget's live data query against the business schema."""
    business = await get_active_business(db, business_id)
    await assert_can_view_business(db, actor, business_id)
    widget = await widget_service.get_widget(db, dashboard_id=dashboard_id, widget_id=widget_id)

    # Resolve the typed submission table if this widget targets a form.
    submission_table: str | None = None
    form_id = widget.data_source_config.get("form_id")
    if form_id:
        try:
            form = await get_form(db, business_id=business_id, form_id=uuid.UUID(str(form_id)))
            submission_table = form.submission_table_name
        except Exception:
            submission_table = None

    data = await execute_widget_data(
        db,
        widget=widget,
        schema=business.schema_name,
        submission_table=submission_table,
    )
    return WidgetDataOut(
        widget_id=widget.id,
        widget_type=widget.widget_type,
        data=data,
        executed_at=datetime.now(UTC),
    )
