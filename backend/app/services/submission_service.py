"""Form submission capture and read-back.

A submission is validated against the active version snapshot, then dual-written:
  - {schema}.raw_submissions   — full JSONB record (source of truth / audit)
  - {schema}.<frm_table>       — typed, queryable row
plus a {schema}.events row, a notification to the form owner, and an audit log.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.enums import FormStatus
from app.core.exceptions import PermissionDeniedError, ValidationError
from app.models.business import Business
from app.models.form import FormDefinition
from app.models.user import User
from app.services import notification_service, publish_service
from app.services.field_types import is_valid_identifier
from app.services.form_access import resolve_form_access
from app.services.submission_validator import validate_submission


def _jsonb(value: Any) -> Any:
    return json.loads(value) if isinstance(value, str) else value


def _snapshot_json_columns(snapshot: dict) -> set[str]:
    return {
        f["column_name"]
        for f in snapshot.get("fields", [])
        if f.get("is_data_field") and f.get("sql_type") == "JSONB"
    }


async def submit(
    db: AsyncSession,
    *,
    actor: User,
    business: Business,
    form: FormDefinition,
    data: dict,
    request: Request | None = None,
) -> dict:
    if form.status != FormStatus.published or form.submission_table_name is None:
        raise ValidationError("Form is not published")

    access = await resolve_form_access(db, user=actor, business=business, form=form)
    if not access.can_submit:
        raise PermissionDeniedError("You are not allowed to submit this form")

    version = await publish_service.get_active_version(db, form_id=form.id)
    if version is None:  # defensive — published forms always have an active version
        raise ValidationError("Form has no active version")

    cleaned = validate_submission(version.schema_snapshot, data)

    schema = business.schema_name
    table = form.submission_table_name
    if not is_valid_identifier(table):  # defensive
        raise ValidationError("Invalid submission table")

    ip = request.client.host if request and request.client else None
    user_agent = request.headers.get("user-agent") if request else None

    # 1) raw_submissions
    raw_row = (
        await db.execute(
            text(
                f"""
                INSERT INTO {schema}.raw_submissions
                    (form_id, form_version, submitted_by, submission_data, ip_address, user_agent)
                VALUES
                    (:form_id, :version, :submitted_by, :payload ::jsonb, :ip ::inet, :ua)
                RETURNING id, created_at, status
                """
            ),
            {
                "form_id": str(form.id),
                "version": version.version_number,
                "submitted_by": str(actor.id),
                "payload": json.dumps(data),
                "ip": ip,
                "ua": user_agent,
            },
        )
    ).one()
    raw_id = raw_row.id

    # 2) typed table (dynamic columns)
    json_cols = _snapshot_json_columns(version.schema_snapshot)
    cols = ["raw_submission_id", "submitted_by"]
    placeholders = [":raw_submission_id", ":submitted_by"]
    params: dict[str, Any] = {
        "raw_submission_id": str(raw_id),
        "submitted_by": str(actor.id),
    }
    for col, val in cleaned.items():
        cols.append(col)
        if col in json_cols:
            placeholders.append(f":{col} ::jsonb")
            params[col] = json.dumps(val)
        else:
            placeholders.append(f":{col}")
            params[col] = val

    await db.execute(
        text(
            f"INSERT INTO {schema}.{table} ({', '.join(cols)}) "
            f"VALUES ({', '.join(placeholders)})"
        ),
        params,
    )

    # 3) analytics event
    await db.execute(
        text(
            f"""
            INSERT INTO {schema}.events (event_type, user_id, entity_type, entity_id, metadata)
            VALUES ('form.submitted', :uid, 'form_definitions', :fid, :meta ::jsonb)
            """
        ),
        {
            "uid": str(actor.id),
            "fid": str(form.id),
            "meta": json.dumps(
                {"form_name": form.name, "version": version.version_number,
                 "submission_id": str(raw_id)}
            ),
        },
    )

    # 4) notify the form owner (if someone other than the submitter)
    if form.created_by and form.created_by != actor.id:
        await notification_service.create_notification(
            db,
            user_id=form.created_by,
            business_id=business.id,
            type="form.submitted",
            title=f"New submission: {form.name}",
            body=f"{actor.full_name or actor.email} submitted '{form.name}'.",
            action_url=f"/businesses/{business.id}/forms/{form.id}/submissions/{raw_id}",
            data={"submission_id": str(raw_id)},
        )

    # 5) audit
    await record_audit(
        db,
        action="form.submitted",
        user_id=actor.id,
        business_id=business.id,
        entity_type="form_definitions",
        entity_id=form.id,
        new_values={"submission_id": str(raw_id), "form_version": version.version_number},
        request=request,
    )

    return {
        "id": raw_id,
        "form_id": form.id,
        "form_version": version.version_number,
        "submitted_by": actor.id,
        "status": raw_row.status,
        "data": data,
        "created_at": raw_row.created_at,
    }


async def list_submissions(
    db: AsyncSession,
    *,
    actor: User,
    business: Business,
    form: FormDefinition,
    limit: int,
    offset: int,
) -> tuple[list[dict], int]:
    access = await resolve_form_access(db, user=actor, business=business, form=form)
    if not (access.can_view_all or access.can_view_own):
        raise PermissionDeniedError("You are not allowed to view these submissions")

    schema = business.schema_name
    where = "form_id = :fid"
    params: dict[str, Any] = {"fid": str(form.id)}
    if not access.can_view_all:  # own only
        where += " AND submitted_by = :uid"
        params["uid"] = str(actor.id)

    total = (
        await db.execute(
            text(f"SELECT COUNT(*) FROM {schema}.raw_submissions WHERE {where}"), params
        )
    ).scalar_one()

    rows = (
        await db.execute(
            text(
                f"""
                SELECT id, form_id, form_version, submitted_by, status, submission_data, created_at
                FROM {schema}.raw_submissions
                WHERE {where}
                ORDER BY created_at DESC
                LIMIT :limit OFFSET :offset
                """
            ),
            {**params, "limit": limit, "offset": offset},
        )
    ).all()

    return [_row_to_dict(r) for r in rows], int(total)


async def get_submission(
    db: AsyncSession,
    *,
    actor: User,
    business: Business,
    form: FormDefinition,
    submission_id: uuid.UUID,
) -> dict:
    access = await resolve_form_access(db, user=actor, business=business, form=form)
    if not (access.can_view_all or access.can_view_own):
        raise PermissionDeniedError("You are not allowed to view this submission")

    schema = business.schema_name
    row = (
        await db.execute(
            text(
                f"""
                SELECT id, form_id, form_version, submitted_by, status, submission_data, created_at
                FROM {schema}.raw_submissions
                WHERE id = :sid AND form_id = :fid
                """
            ),
            {"sid": str(submission_id), "fid": str(form.id)},
        )
    ).one_or_none()
    if row is None:
        from app.core.exceptions import NotFoundError

        raise NotFoundError("Submission not found")
    if not access.can_view_all and str(row.submitted_by) != str(actor.id):
        raise PermissionDeniedError("You can only view your own submissions")
    return _row_to_dict(row)


async def list_lookup_values(
    db: AsyncSession,
    *,
    business: Business,
    form: FormDefinition,
    field_key: str,
    search: str | None,
    limit: int,
) -> list[str]:
    """Distinct non-null values of one data column in a source form's typed table.

    Used to populate a lookup field's dropdown: a field on form A references a
    column on (published) form B, and the form-filler picks from B's submitted
    values. The column must be a real data field of the active version snapshot,
    which guards against reading arbitrary columns.
    """
    if form.submission_table_name is None:
        raise ValidationError("Source form is not published")

    version = await publish_service.get_active_version(db, form_id=form.id)
    allowed = {
        f["column_name"]
        for f in (version.schema_snapshot.get("fields", []) if version else [])
        if f.get("is_data_field")
    }
    if field_key not in allowed:
        raise ValidationError(f"'{field_key}' is not a data field on the source form")

    schema = business.schema_name
    table = form.submission_table_name
    if not is_valid_identifier(table) or not is_valid_identifier(field_key):  # defensive
        raise ValidationError("Invalid identifier")

    sql = (
        f"SELECT DISTINCT {field_key} AS v FROM {schema}.{table} "
        f"WHERE {field_key} IS NOT NULL"
    )
    params: dict[str, Any] = {"limit": limit}
    if search:
        sql += f" AND {field_key}::text ILIKE :search"
        params["search"] = f"%{search}%"
    sql += " ORDER BY v LIMIT :limit"

    rows = (await db.execute(text(sql), params)).all()
    return [str(r.v) for r in rows]


def _row_to_dict(row: Any) -> dict:
    return {
        "id": row.id,
        "form_id": row.form_id,
        "form_version": row.form_version,
        "submitted_by": row.submitted_by,
        "status": row.status,
        "data": _jsonb(row.submission_data),
        "created_at": row.created_at,
    }
