from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import assert_capability, assert_can_view_business, has_capability
from app.core.enums import Capability
from app.schemas.common import Page
from app.schemas.dashboard import DashboardCreate, DashboardOut, DashboardUpdate
from app.services import dashboard_service

router = APIRouter(prefix="/businesses/{business_id}/dashboards", tags=["dashboards"])


@router.post("", response_model=DashboardOut, status_code=status.HTTP_201_CREATED)
async def create_dashboard(
    business_id: uuid.UUID,
    payload: DashboardCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> DashboardOut:
    await assert_capability(db, actor, business_id, Capability.manage_dashboards)
    dash = await dashboard_service.create_dashboard(
        db, actor=actor, business_id=business_id, payload=payload, request=request
    )
    return DashboardOut.model_validate(dash)


@router.get("", response_model=Page[DashboardOut])
async def list_dashboards(
    business_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[DashboardOut]:
    await assert_can_view_business(db, actor, business_id)
    is_manager = await has_capability(db, actor, business_id, Capability.manage_dashboards)
    items, total = await dashboard_service.list_dashboards(
        db,
        actor=actor,
        business_id=business_id,
        is_manager=is_manager,
        limit=limit,
        offset=offset,
    )
    return Page(
        items=[DashboardOut.model_validate(d) for d in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{dashboard_id}", response_model=DashboardOut)
async def get_dashboard(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> DashboardOut:
    await assert_can_view_business(db, actor, business_id)
    dash = await dashboard_service.get_dashboard(
        db, business_id=business_id, dashboard_id=dashboard_id
    )
    return DashboardOut.model_validate(dash)


@router.patch("/{dashboard_id}", response_model=DashboardOut)
async def update_dashboard(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    payload: DashboardUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> DashboardOut:
    await assert_capability(db, actor, business_id, Capability.manage_dashboards)
    dash = await dashboard_service.update_dashboard(
        db,
        actor=actor,
        business_id=business_id,
        dashboard_id=dashboard_id,
        payload=payload,
        request=request,
    )
    return DashboardOut.model_validate(dash)


@router.delete("/{dashboard_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_dashboard(
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_dashboards)
    await dashboard_service.delete_dashboard(
        db, actor=actor, business_id=business_id, dashboard_id=dashboard_id, request=request
    )
