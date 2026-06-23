"""Dashboard CRUD (public.dashboards).

Visibility rules:
  - super_admin / assigned platform_user  → all dashboards for the business
  - business_member                        → dashboards where target_role_id matches
                                             their role, OR target_role_id IS NULL
"""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.access import get_membership
from app.core.audit import record_audit
from app.core.exceptions import NotFoundError, PermissionDeniedError
from app.models.dashboard import Dashboard
from app.models.role import BusinessRole
from app.models.user import User
from app.schemas.dashboard import DashboardCreate, DashboardUpdate


async def _validate_role(
    db: AsyncSession, business_id: uuid.UUID, role_id: uuid.UUID | None
) -> None:
    if role_id is None:
        return
    role = await db.get(BusinessRole, role_id)
    if role is None or role.business_id != business_id:
        raise PermissionDeniedError("target_role_id does not belong to this business")


async def create_dashboard(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    payload: DashboardCreate,
    request: Request | None = None,
) -> Dashboard:
    await _validate_role(db, business_id, payload.target_role_id)
    dash = Dashboard(
        business_id=business_id,
        name=payload.name,
        description=payload.description,
        target_role_id=payload.target_role_id,
        layout=payload.layout,
        is_default=payload.is_default,
        is_active=payload.is_active,
        created_by=actor.id,
    )
    db.add(dash)
    await db.flush()
    await record_audit(
        db,
        action="dashboard.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="dashboards",
        entity_id=dash.id,
        new_values={"name": dash.name, "target_role_id": str(payload.target_role_id or "")},
        request=request,
    )
    return dash


async def get_dashboard(
    db: AsyncSession, *, business_id: uuid.UUID, dashboard_id: uuid.UUID
) -> Dashboard:
    dash = await db.get(Dashboard, dashboard_id)
    if dash is None or dash.business_id != business_id:
        raise NotFoundError("Dashboard not found")
    return dash


async def list_dashboards(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    is_manager: bool,
    limit: int,
    offset: int,
) -> tuple[list[Dashboard], int]:
    base = select(Dashboard).where(
        Dashboard.business_id == business_id,
        Dashboard.is_active.is_(True),
    )
    if not is_manager:
        membership = await get_membership(db, actor.id, business_id)
        if membership is None:
            raise PermissionDeniedError("You do not have access to this business")
        base = base.where(
            (Dashboard.target_role_id == membership.role_id)
            | (Dashboard.target_role_id.is_(None))
        )

    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(Dashboard.is_default.desc(), Dashboard.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def update_dashboard(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    payload: DashboardUpdate,
    request: Request | None = None,
) -> Dashboard:
    dash = await get_dashboard(db, business_id=business_id, dashboard_id=dashboard_id)
    data = payload.model_dump(exclude_unset=True)
    if "target_role_id" in data:
        await _validate_role(db, business_id, data["target_role_id"])
    for k, v in data.items():
        setattr(dash, k, v)
    await record_audit(
        db,
        action="dashboard.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="dashboards",
        entity_id=dash.id,
        new_values=data,
        request=request,
    )
    return dash


async def delete_dashboard(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    dashboard_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    dash = await get_dashboard(db, business_id=business_id, dashboard_id=dashboard_id)
    dash_id = dash.id
    await db.delete(dash)
    await record_audit(
        db,
        action="dashboard.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="dashboards",
        entity_id=dash_id,
        request=request,
    )
