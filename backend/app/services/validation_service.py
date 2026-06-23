"""Field validation-rule CRUD (public.form_field_validations)."""
from __future__ import annotations

import re
import uuid

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.exceptions import NotFoundError, ValidationError
from app.models.form_field import FormField
from app.models.form_validation import FormFieldValidation
from app.models.user import User
from app.schemas.field import ValidationCreate
from app.services.field_service import get_field

_NUMERIC_TYPES = {"min", "max", "minlength", "maxlength"}
_ALLOWED = {"regex", "min", "max", "minlength", "maxlength"}


def _validate_rule(payload: ValidationCreate) -> None:
    vtype = payload.validation_type.lower()
    if vtype not in _ALLOWED:
        raise ValidationError(
            f"Unsupported validation_type '{payload.validation_type}'. "
            f"Allowed: regex, min, max, minLength, maxLength"
        )
    if vtype == "regex":
        if not payload.validation_value:
            raise ValidationError("regex validation requires a validation_value")
        try:
            re.compile(payload.validation_value)
        except re.error as exc:
            raise ValidationError(f"Invalid regex pattern: {exc}") from exc
    elif vtype in _NUMERIC_TYPES:
        try:
            float(payload.validation_value)  # type: ignore[arg-type]
        except (TypeError, ValueError) as exc:
            raise ValidationError(
                f"{payload.validation_type} validation requires a numeric validation_value"
            ) from exc


async def add_validation(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    payload: ValidationCreate,
    request: Request | None = None,
) -> FormFieldValidation:
    field = await get_field(db, form_id=form_id, field_id=field_id)
    _validate_rule(payload)
    rule = FormFieldValidation(
        field_id=field.id,
        validation_type=payload.validation_type,
        validation_value=payload.validation_value,
        error_message=payload.error_message,
    )
    db.add(rule)
    await db.flush()
    await record_audit(
        db,
        action="form_validation.create",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_field_validations",
        entity_id=rule.id,
        new_values={"type": payload.validation_type},
        request=request,
    )
    return rule


async def list_validations(
    db: AsyncSession, *, field_id: uuid.UUID
) -> list[FormFieldValidation]:
    res = await db.execute(
        select(FormFieldValidation)
        .where(FormFieldValidation.field_id == field_id)
        .order_by(FormFieldValidation.created_at)
    )
    return list(res.scalars())


async def delete_validation(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    field_id: uuid.UUID,
    validation_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    rule = await db.get(FormFieldValidation, validation_id)
    if rule is None or rule.field_id != field_id:
        raise NotFoundError("Validation rule not found")
    await db.delete(rule)
    await record_audit(
        db,
        action="form_validation.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_field_validations",
        entity_id=validation_id,
        request=request,
    )
