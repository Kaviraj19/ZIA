"""Platform-user → business assignments (public.platform_user_businesses)."""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.enums import PlatformRole
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.platform_assignment import PlatformUserBusiness
from app.models.user import User
from app.schemas.platform_assignment import (
    PlatformAssignmentCreate,
    PlatformAssignmentUpdate,
)


async def assign(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    payload: PlatformAssignmentCreate,
    request: Request | None = None,
) -> PlatformUserBusiness:
    target = await db.get(User, payload.user_id)
    if target is None or target.deleted_at is not None:
        raise NotFoundError("User not found")
    if target.platform_role != PlatformRole.platform_user:
        raise ValidationError("Only platform users can be assigned to manage a business")

    existing = await db.execute(
        select(PlatformUserBusiness.id).where(
            PlatformUserBusiness.user_id == payload.user_id,
            PlatformUserBusiness.business_id == business_id,
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise ConflictError("User is already assigned to this business")

    assignment = PlatformUserBusiness(
        user_id=payload.user_id,
        business_id=business_id,
        can_manage_members=payload.can_manage_members,
        can_manage_forms=payload.can_manage_forms,
        can_manage_dashboards=payload.can_manage_dashboards,
        can_manage_workflows=payload.can_manage_workflows,
        can_view_analytics=payload.can_view_analytics,
        can_manage_settings=payload.can_manage_settings,
        assigned_by=actor.id,
    )
    db.add(assignment)
    await db.flush()
    await record_audit(
        db,
        action="platform_assignment.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="platform_user_businesses",
        entity_id=assignment.id,
        new_values={"user_id": str(payload.user_id)},
        request=request,
    )
    return assignment


async def list_for_business(
    db: AsyncSession, *, business_id: uuid.UUID, limit: int, offset: int
) -> tuple[list[PlatformUserBusiness], int]:
    base = select(PlatformUserBusiness).where(
        PlatformUserBusiness.business_id == business_id
    )
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(PlatformUserBusiness.created_at.desc()).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def _get(
    db: AsyncSession, business_id: uuid.UUID, user_id: uuid.UUID
) -> PlatformUserBusiness:
    res = await db.execute(
        select(PlatformUserBusiness).where(
            PlatformUserBusiness.business_id == business_id,
            PlatformUserBusiness.user_id == user_id,
        )
    )
    assignment = res.scalar_one_or_none()
    if assignment is None:
        raise NotFoundError("Assignment not found")
    return assignment


async def update_assignment(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: PlatformAssignmentUpdate,
    request: Request | None = None,
) -> PlatformUserBusiness:
    assignment = await _get(db, business_id, user_id)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(assignment, field, value)
    await record_audit(
        db,
        action="platform_assignment.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="platform_user_businesses",
        entity_id=assignment.id,
        new_values=data,
        request=request,
    )
    return assignment


async def revoke(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    user_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    assignment = await _get(db, business_id, user_id)
    assignment_id = assignment.id
    await db.delete(assignment)
    await record_audit(
        db,
        action="platform_assignment.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="platform_user_businesses",
        entity_id=assignment_id,
        request=request,
    )
