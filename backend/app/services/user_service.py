"""User CRUD. Global users live in public.users."""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.enums import PlatformRole
from app.core.exceptions import ConflictError, NotFoundError, PermissionDeniedError
from app.core.security import hash_password
from app.models.user import User
from app.schemas.user import UserCreate, UserUpdate


async def _email_taken(db: AsyncSession, email: str) -> bool:
    res = await db.execute(select(User.id).where(User.email == email))
    return res.scalar_one_or_none() is not None


async def create_user_record(
    db: AsyncSession,
    *,
    email: str,
    password: str,
    first_name: str | None = None,
    last_name: str | None = None,
    phone: str | None = None,
    platform_role: PlatformRole = PlatformRole.platform_user,
) -> User:
    email = email.lower()
    if await _email_taken(db, email):
        raise ConflictError("A user with this email already exists")
    user = User(
        email=email,
        password_hash=hash_password(password),
        first_name=first_name,
        last_name=last_name,
        phone=phone,
        platform_role=platform_role,
    )
    db.add(user)
    await db.flush()
    return user


async def create_user(
    db: AsyncSession, *, actor: User, payload: UserCreate, request: Request | None = None
) -> User:
    user = await create_user_record(
        db,
        email=payload.email,
        password=payload.password,
        first_name=payload.first_name,
        last_name=payload.last_name,
        phone=payload.phone,
        platform_role=payload.platform_role,
    )
    await record_audit(
        db,
        action="user.create",
        user_id=actor.id,
        entity_type="users",
        entity_id=user.id,
        new_values={"email": user.email, "platform_role": user.platform_role.value},
        request=request,
    )
    return user


async def get_user(db: AsyncSession, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise NotFoundError("User not found")
    return user


async def list_users(
    db: AsyncSession, *, limit: int, offset: int
) -> tuple[list[User], int]:
    base = select(User).where(User.deleted_at.is_(None))
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(base.order_by(User.created_at.desc()).limit(limit).offset(offset))
    return list(res.scalars()), int(total or 0)


async def update_user(
    db: AsyncSession,
    *,
    actor: User,
    user_id: uuid.UUID,
    payload: UserUpdate,
    request: Request | None = None,
) -> User:
    user = await get_user(db, user_id)

    # Non-admins may only edit their own profile, and not the is_active flag.
    if not actor.is_super_admin:
        if actor.id != user.id:
            raise PermissionDeniedError("You can only update your own profile")
        if payload.is_active is not None:
            raise PermissionDeniedError("Only a super admin can change activation status")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(user, field, value)

    await record_audit(
        db,
        action="user.update",
        user_id=actor.id,
        entity_type="users",
        entity_id=user.id,
        new_values=data,
        request=request,
    )
    return user


async def soft_delete_user(
    db: AsyncSession, *, actor: User, user_id: uuid.UUID, request: Request | None = None
) -> None:
    if actor.id == user_id:
        raise PermissionDeniedError("You cannot delete your own account")
    user = await get_user(db, user_id)
    from datetime import UTC, datetime

    user.deleted_at = datetime.now(UTC)
    user.is_active = False
    await record_audit(
        db,
        action="user.delete",
        user_id=actor.id,
        entity_type="users",
        entity_id=user.id,
        request=request,
    )
