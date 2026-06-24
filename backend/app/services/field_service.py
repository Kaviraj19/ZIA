"""Form field CRUD (public.form_fields). Fields are edited on the draft, then
frozen into a version snapshot at publish time."""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import record_audit
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.form import FormDefinition
from app.models.form_field import FormField
from app.models.user import User
from app.schemas.field import FieldCreate, FieldUpdate
from app.services.field_types import is_valid_field_key
from app.services.form_service import get_form
from app.services.utils import slugify


def _derive_key(label: str) -> str:
    return slugify(label).replace("-", "_")


async def _key_taken(db: AsyncSession, form_id: uuid.UUID, field_key: str) -> bool:
    res = await db.execute(
        select(FormField.id).where(
            FormField.form_id == form_id, FormField.field_key == field_key
        )
    )
    return res.scalar_one_or_none() is not None


def _is_published(form: FormDefinition) -> bool:
    return form.submission_table_name is not None


async def create_field(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: FieldCreate,
    request: Request | None = None,
) -> FormField:
    form = await get_form(db, business_id=business_id, form_id=form_id)

    field_key = payload.field_key or _derive_key(payload.label)
    if not is_valid_field_key(field_key):
        raise ValidationError(
            f"Invalid field_key '{field_key}': must be snake_case, start with a letter, "
            "and not collide with reserved column names"
        )
    if await _key_taken(db, form_id, field_key):
        raise ConflictError(f"field_key '{field_key}' already exists on this form")

    field = FormField(
        form_id=form_id,
        field_key=field_key,
        label=payload.label,
        field_type=payload.field_type,
        placeholder=payload.placeholder,
        help_text=payload.help_text,
        default_value=payload.default_value,
        options=payload.options,
        is_required=payload.is_required,
        is_hidden=payload.is_hidden,
        is_readonly=payload.is_readonly,
        is_unique=payload.is_unique,
        display_order=payload.display_order,
        column_span=payload.column_span,
        conditional_logic=payload.conditional_logic,
        settings=payload.settings,
    )
    db.add(field)
    await db.flush()
    await record_audit(
        db,
        action="form_field.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_fields",
        entity_id=field.id,
        new_values={"field_key": field_key, "field_type": payload.field_type.value},
        request=request,
    )
    return field


async def get_field(
    db: AsyncSession, *, form_id: uuid.UUID, field_id: uuid.UUID
) -> FormField:
    res = await db.execute(
        select(FormField)
        .options(selectinload(FormField.validations))
        .where(FormField.id == field_id, FormField.form_id == form_id)
    )
    field = res.scalar_one_or_none()
    if field is None:
        raise NotFoundError("Field not found")
    return field


async def list_fields(
    db: AsyncSession, *, form_id: uuid.UUID, limit: int, offset: int
) -> tuple[list[FormField], int]:
    base = select(FormField).where(FormField.form_id == form_id)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.options(selectinload(FormField.validations))
        .order_by(FormField.display_order, FormField.created_at)
        .limit(limit)
        .offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def update_field(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    payload: FieldUpdate,
    request: Request | None = None,
) -> FormField:
    await get_form(db, business_id=business_id, form_id=form_id)
    field = await get_field(db, form_id=form_id, field_id=field_id)
    data = payload.model_dump(exclude_unset=True)
    for attr, value in data.items():
        setattr(field, attr, value)
    await record_audit(
        db,
        action="form_field.update",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_fields",
        entity_id=field.id,
        new_values=data,
        request=request,
    )
    return field


async def delete_field(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    form = await get_form(db, business_id=business_id, form_id=form_id)
    field = await get_field(db, form_id=form_id, field_id=field_id)
    if _is_published(form):
        # A published form has typed columns for the fields frozen into its
        # active version; dropping one of those would orphan submission data.
        # Fields added since the last publish have no column yet, so they (and
        # layout fields, which never get a column) remain safe to delete.
        # Local import avoids a circular dep (publish_service imports field_service).
        from app.services.publish_service import get_active_version

        version = await get_active_version(db, form_id=form_id)
        published_keys = {
            f["field_key"]
            for f in (version.schema_snapshot.get("fields", []) if version else [])
            if f.get("is_data_field")
        }
        if field.field_key in published_keys:
            raise ValidationError(
                "This field is part of a published version and can't be deleted; "
                "add new fields freely or archive the form instead"
            )
    await db.delete(field)
    await record_audit(
        db,
        action="form_field.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_fields",
        entity_id=field_id,
        request=request,
    )
