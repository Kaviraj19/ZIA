"""Form publishing: freeze a version snapshot and provision the typed table.

Publishing is the moment a draft becomes usable:
  1. Capture an immutable snapshot of every field + validation.
  2. Create a new (active) form_version, deactivating prior ones.
  3. Create or extend the per-business typed submission table (frm_*).
  4. Flip the form to 'published' and bump current_version.

Re-publishing after adding fields produces a new version and ALTERs the typed
table additively — old submissions keep their original version's schema.
"""
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.access import get_active_business
from app.core.audit import record_audit
from app.core.enums import FormStatus
from app.core.exceptions import ValidationError
from app.models.form import FormDefinition
from app.models.form_field import FormField
from app.models.form_version import FormVersion
from app.models.user import User
from app.services.field_service import list_fields
from app.services.field_types import build_submission_table_name, sql_type_for
from app.services.form_service import get_form
from app.services.provisioning import ensure_submission_table


def _build_snapshot(fields: list[FormField], version_number: int) -> dict:
    out_fields = []
    for f in fields:
        is_data = f.field_type.is_data_field
        out_fields.append(
            {
                "field_key": f.field_key,
                "label": f.label,
                "field_type": f.field_type.value,
                "is_required": f.is_required,
                "is_unique": f.is_unique,
                "options": f.options,
                "is_data_field": is_data,
                "column_name": f.field_key if is_data else None,
                "sql_type": sql_type_for(f.field_type) if is_data else None,
                "validations": [
                    {
                        "validation_type": v.validation_type,
                        "validation_value": v.validation_value,
                        "error_message": v.error_message,
                    }
                    for v in f.validations
                ],
            }
        )
    return {"version": version_number, "fields": out_fields}


async def publish_form(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    changelog: str | None = None,
    request: Request | None = None,
) -> FormVersion:
    form = await get_form(db, business_id=business_id, form_id=form_id)
    business = await get_active_business(db, business_id)

    fields, _ = await list_fields(db, form_id=form_id, limit=1000, offset=0)
    data_fields = [f for f in fields if f.field_type.is_data_field]
    if not data_fields:
        raise ValidationError("Cannot publish a form with no data fields")

    # Next version number.
    max_version = await db.scalar(
        select(func.max(FormVersion.version_number)).where(FormVersion.form_id == form_id)
    )
    version_number = (max_version or 0) + 1

    # Deactivate previous active versions.
    prev = await db.execute(
        select(FormVersion).where(
            FormVersion.form_id == form_id, FormVersion.is_active.is_(True)
        )
    )
    for v in prev.scalars():
        v.is_active = False

    snapshot = _build_snapshot(fields, version_number)
    version = FormVersion(
        form_id=form_id,
        version_number=version_number,
        schema_snapshot=snapshot,
        changelog=changelog,
        published_at=datetime.now(UTC),
        published_by=actor.id,
        is_active=True,
    )
    db.add(version)

    # First publish assigns the (immutable) table name.
    if form.submission_table_name is None:
        form.submission_table_name = build_submission_table_name(form.slug)

    columns = [(f.field_key, sql_type_for(f.field_type)) for f in data_fields]
    await ensure_submission_table(
        db,
        schema=business.schema_name,
        table=form.submission_table_name,
        data_columns=columns,
    )

    form.status = FormStatus.published
    form.current_version = version_number

    await db.flush()
    await record_audit(
        db,
        action="form.publish",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_definitions",
        entity_id=form.id,
        new_values={"version": version_number, "table": form.submission_table_name},
        request=request,
    )
    return version


async def list_versions(
    db: AsyncSession, *, form_id: uuid.UUID
) -> list[FormVersion]:
    res = await db.execute(
        select(FormVersion)
        .where(FormVersion.form_id == form_id)
        .order_by(FormVersion.version_number.desc())
    )
    return list(res.scalars())


async def get_active_version(db: AsyncSession, *, form_id: uuid.UUID) -> FormVersion | None:
    res = await db.execute(
        select(FormVersion).where(
            FormVersion.form_id == form_id, FormVersion.is_active.is_(True)
        )
    )
    return res.scalar_one_or_none()
