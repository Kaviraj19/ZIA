"""Business membership CRUD (public.business_members).

Creating a member optionally creates the underlying global user inline — the
platform-user onboarding flow ("create a receptionist for CarePoint").
"""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import record_audit
from app.core.enums import PlatformRole
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.member import BusinessMember
from app.models.role import BusinessRole
from app.models.user import User
from app.schemas.member import MemberCreate, MemberUpdate
from app.services.user_service import create_user_record, get_user


async def _validate_role(
    db: AsyncSession, business_id: uuid.UUID, role_id: uuid.UUID
) -> BusinessRole:
    role = await db.get(BusinessRole, role_id)
    if role is None or role.business_id != business_id:
        raise ValidationError("Role does not belong to this business")
    return role


async def _membership_exists(
    db: AsyncSession, business_id: uuid.UUID, user_id: uuid.UUID
) -> bool:
    res = await db.execute(
        select(BusinessMember.id).where(
            BusinessMember.business_id == business_id,
            BusinessMember.user_id == user_id,
        )
    )
    return res.scalar_one_or_none() is not None


async def create_member(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    payload: MemberCreate,
    request: Request | None = None,
) -> BusinessMember:
    await _validate_role(db, business_id, payload.role_id)

    if payload.user_id is not None:
        user = await get_user(db, payload.user_id)
    else:
        assert payload.email and payload.password  # guaranteed by schema validator
        user = await create_user_record(
            db,
            email=payload.email,
            password=payload.password,
            first_name=payload.first_name,
            last_name=payload.last_name,
            phone=payload.phone,
            platform_role=PlatformRole.platform_user,
        )

    if await _membership_exists(db, business_id, user.id):
        raise ConflictError("User is already a member of this business")

    member = BusinessMember(
        business_id=business_id,
        user_id=user.id,
        role_id=payload.role_id,
        custom_permissions=payload.custom_permissions,
        assigned_by=actor.id,
    )
    db.add(member)
    await db.flush()
    await record_audit(
        db,
        action="member.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="business_members",
        entity_id=member.id,
        new_values={"user_id": str(user.id), "role_id": str(payload.role_id)},
        request=request,
    )
    return member


async def get_member(
    db: AsyncSession, *, business_id: uuid.UUID, member_id: uuid.UUID
) -> BusinessMember:
    res = await db.execute(
        select(BusinessMember)
        .options(selectinload(BusinessMember.user))
        .where(BusinessMember.id == member_id, BusinessMember.business_id == business_id)
    )
    member = res.scalar_one_or_none()
    if member is None:
        raise NotFoundError("Member not found")
    return member


async def list_members(
    db: AsyncSession, *, business_id: uuid.UUID, limit: int, offset: int
) -> tuple[list[BusinessMember], int]:
    base = select(BusinessMember).where(BusinessMember.business_id == business_id)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.options(selectinload(BusinessMember.user))
        .order_by(BusinessMember.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def update_member(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    member_id: uuid.UUID,
    payload: MemberUpdate,
    request: Request | None = None,
) -> BusinessMember:
    member = await get_member(db, business_id=business_id, member_id=member_id)
    data = payload.model_dump(exclude_unset=True)
    if "role_id" in data and data["role_id"] is not None:
        await _validate_role(db, business_id, data["role_id"])
    for field, value in data.items():
        setattr(member, field, value)
    await record_audit(
        db,
        action="member.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="business_members",
        entity_id=member.id,
        new_values=data,
        request=request,
    )
    return member


async def delete_member(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    member_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    member = await get_member(db, business_id=business_id, member_id=member_id)
    await db.delete(member)
    await record_audit(
        db,
        action="member.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="business_members",
        entity_id=member_id,
        request=request,
    )
