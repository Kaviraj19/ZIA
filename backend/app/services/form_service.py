"""Form definition CRUD (public.form_definitions)."""
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.enums import FormStatus
from app.core.exceptions import NotFoundError, ValidationError
from app.models.form import FormDefinition
from app.models.user import User
from app.schemas.form import FormCreate, FormUpdate
from app.services.utils import slugify


async def _slug_taken(db: AsyncSession, business_id: uuid.UUID, slug: str) -> bool:
    res = await db.execute(
        select(FormDefinition.id).where(
            FormDefinition.business_id == business_id,
            FormDefinition.slug == slug,
            FormDefinition.deleted_at.is_(None),
        )
    )
    return res.scalar_one_or_none() is not None


async def _unique_slug(db: AsyncSession, business_id: uuid.UUID, desired: str) -> str:
    base = slugify(desired)
    slug = base
    n = 1
    while await _slug_taken(db, business_id, slug):
        n += 1
        slug = f"{base}-{n}"
    return slug


async def create_form(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    payload: FormCreate,
    request: Request | None = None,
) -> FormDefinition:
    slug = await _unique_slug(db, business_id, payload.slug or payload.name)
    form = FormDefinition(
        business_id=business_id,
        name=payload.name,
        slug=slug,
        description=payload.description,
        allow_anonymous=payload.allow_anonymous,
        allow_multiple_submissions=payload.allow_multiple_submissions,
        settings=payload.settings,
        created_by=actor.id,
    )
    db.add(form)
    await db.flush()
    await record_audit(
        db,
        action="form.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_definitions",
        entity_id=form.id,
        new_values={"name": form.name, "slug": form.slug},
        request=request,
    )
    return form


async def get_form(
    db: AsyncSession, *, business_id: uuid.UUID, form_id: uuid.UUID
) -> FormDefinition:
    form = await db.get(FormDefinition, form_id)
    if form is None or form.business_id != business_id or form.deleted_at is not None:
        raise NotFoundError("Form not found")
    return form


async def list_forms(
    db: AsyncSession,
    *,
    business_id: uuid.UUID,
    status: FormStatus | None,
    limit: int,
    offset: int,
) -> tuple[list[FormDefinition], int]:
    base = select(FormDefinition).where(
        FormDefinition.business_id == business_id,
        FormDefinition.deleted_at.is_(None),
    )
    if status is not None:
        base = base.where(FormDefinition.status == status)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(FormDefinition.created_at.desc()).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def update_form(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: FormUpdate,
    request: Request | None = None,
) -> FormDefinition:
    form = await get_form(db, business_id=business_id, form_id=form_id)
    data = payload.model_dump(exclude_unset=True)

    if "status" in data and data["status"] is not None:
        new_status = data["status"]
        if new_status not in (FormStatus.archived, FormStatus.deprecated, FormStatus.draft):
            raise ValidationError("Use the publish endpoint to publish a form")

    for field, value in data.items():
        setattr(form, field, value)
    await record_audit(
        db,
        action="form.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_definitions",
        entity_id=form.id,
        new_values=data,
        request=request,
    )
    return form


async def soft_delete_form(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    form = await get_form(db, business_id=business_id, form_id=form_id)
    form.deleted_at = datetime.now(UTC)
    form.status = FormStatus.archived
    await record_audit(
        db,
        action="form.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_definitions",
        entity_id=form.id,
        request=request,
    )
