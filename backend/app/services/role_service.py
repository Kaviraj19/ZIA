"""Dynamic per-business role CRUD (public.business_roles)."""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.exceptions import ConflictError, NotFoundError
from app.models.member import BusinessMember
from app.models.role import BusinessRole
from app.models.user import User
from app.schemas.role import RoleCreate, RoleUpdate
from app.services.utils import slugify


async def _slug_taken(db: AsyncSession, business_id: uuid.UUID, slug: str) -> bool:
    res = await db.execute(
        select(BusinessRole.id).where(
            BusinessRole.business_id == business_id, BusinessRole.slug == slug
        )
    )
    return res.scalar_one_or_none() is not None


async def create_role(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    payload: RoleCreate,
    request: Request | None = None,
) -> BusinessRole:
    slug = slugify(payload.slug or payload.name)
    if await _slug_taken(db, business_id, slug):
        raise ConflictError(f"A role with slug '{slug}' already exists in this business")

    role = BusinessRole(
        business_id=business_id,
        name=payload.name,
        slug=slug,
        description=payload.description,
        color=payload.color,
        permissions=payload.permissions,
        is_default=payload.is_default,
        display_order=payload.display_order,
        created_by=actor.id,
    )
    db.add(role)
    await db.flush()
    await record_audit(
        db,
        action="role.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="business_roles",
        entity_id=role.id,
        new_values={"name": role.name, "slug": role.slug},
        request=request,
    )
    return role


async def get_role(
    db: AsyncSession, *, business_id: uuid.UUID, role_id: uuid.UUID
) -> BusinessRole:
    role = await db.get(BusinessRole, role_id)
    if role is None or role.business_id != business_id:
        raise NotFoundError("Role not found")
    return role


async def list_roles(
    db: AsyncSession, *, business_id: uuid.UUID, limit: int, offset: int
) -> tuple[list[BusinessRole], int]:
    base = select(BusinessRole).where(BusinessRole.business_id == business_id)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(BusinessRole.display_order, BusinessRole.created_at).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def update_role(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    role_id: uuid.UUID,
    payload: RoleUpdate,
    request: Request | None = None,
) -> BusinessRole:
    role = await get_role(db, business_id=business_id, role_id=role_id)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(role, field, value)
    await record_audit(
        db,
        action="role.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="business_roles",
        entity_id=role.id,
        new_values=data,
        request=request,
    )
    return role


async def delete_role(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    role_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    role = await get_role(db, business_id=business_id, role_id=role_id)
    # Roles are referenced by members with ON DELETE RESTRICT — block if in use.
    in_use = await db.scalar(
        select(func.count())
        .select_from(BusinessMember)
        .where(BusinessMember.role_id == role_id)
    )
    if in_use:
        raise ConflictError("Cannot delete a role that is still assigned to members")
    await db.delete(role)
    await record_audit(
        db,
        action="role.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="business_roles",
        entity_id=role_id,
        request=request,
    )
