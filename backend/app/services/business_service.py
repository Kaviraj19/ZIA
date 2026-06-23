"""Business registration and CRUD, including per-business schema provisioning."""
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.access import get_active_business
from app.core.audit import record_audit
from app.models.business import Business
from app.models.member import BusinessMember
from app.models.platform_assignment import PlatformUserBusiness
from app.models.user import User
from app.schemas.business import BusinessCreate, BusinessUpdate
from app.services.provisioning import provision_business_schema
from app.services.utils import (
    generate_business_code,
    generate_schema_name,
    is_safe_schema_name,
    slugify,
)


async def _slug_taken(db: AsyncSession, slug: str) -> bool:
    res = await db.execute(select(Business.id).where(Business.slug == slug))
    return res.scalar_one_or_none() is not None


async def _unique_slug(db: AsyncSession, desired: str) -> str:
    base = slugify(desired)
    slug = base
    n = 1
    while await _slug_taken(db, slug):
        n += 1
        slug = f"{base}-{n}"
    return slug


async def _unique_schema_name(db: AsyncSession) -> str:
    for _ in range(10):
        name = generate_schema_name()
        if not is_safe_schema_name(name):
            continue
        exists = await db.execute(
            select(Business.id).where(Business.schema_name == name)
        )
        if exists.scalar_one_or_none() is None:
            return name
    raise RuntimeError("Could not allocate a unique schema name")


async def register_business(
    db: AsyncSession, *, actor: User, payload: BusinessCreate, request: Request | None = None
) -> Business:
    slug = await _unique_slug(db, payload.slug or payload.name)
    schema_name = await _unique_schema_name(db)

    business = Business(
        business_code=generate_business_code(),
        name=payload.name,
        slug=slug,
        description=payload.description,
        industry=payload.industry,
        country=payload.country,
        timezone=payload.timezone,
        schema_name=schema_name,
        created_by=actor.id,
    )
    db.add(business)
    await db.flush()  # assign business.id before provisioning / audit

    # Provision the dedicated Postgres schema (raw_submissions, events).
    await provision_business_schema(db, schema_name)

    await record_audit(
        db,
        action="business.create",
        user_id=actor.id,
        business_id=business.id,
        entity_type="businesses",
        entity_id=business.id,
        new_values={"name": business.name, "slug": business.slug, "schema": schema_name},
        request=request,
    )
    return business


async def get_business(db: AsyncSession, business_id: uuid.UUID) -> Business:
    return await get_active_business(db, business_id)


async def list_businesses(
    db: AsyncSession, *, actor: User, limit: int, offset: int
) -> tuple[list[Business], int]:
    base = select(Business).where(Business.deleted_at.is_(None))

    if not actor.is_super_admin:
        # Visible only if the user is an assigned platform user or a member.
        assigned = select(PlatformUserBusiness.business_id).where(
            PlatformUserBusiness.user_id == actor.id
        )
        member_of = select(BusinessMember.business_id).where(
            BusinessMember.user_id == actor.id
        )
        base = base.where(
            or_(Business.id.in_(assigned), Business.id.in_(member_of))
        )

    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(Business.created_at.desc()).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def update_business(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    payload: BusinessUpdate,
    request: Request | None = None,
) -> Business:
    business = await get_active_business(db, business_id)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(business, field, value)
    await record_audit(
        db,
        action="business.update",
        user_id=actor.id,
        business_id=business.id,
        entity_type="businesses",
        entity_id=business.id,
        new_values=data,
        request=request,
    )
    return business


async def soft_delete_business(
    db: AsyncSession, *, actor: User, business_id: uuid.UUID, request: Request | None = None
) -> None:
    business = await get_active_business(db, business_id)
    business.deleted_at = datetime.now(UTC)
    business.is_active = False
    await record_audit(
        db,
        action="business.delete",
        user_id=actor.id,
        business_id=business.id,
        entity_type="businesses",
        entity_id=business.id,
        request=request,
    )
