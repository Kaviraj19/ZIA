from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import assert_can_view_business, assert_capability
from app.core.enums import Capability
from app.schemas.common import Page
from app.schemas.field import (
    FieldCreate,
    FieldDetail,
    FieldOut,
    FieldUpdate,
    ValidationCreate,
    ValidationOut,
)
from app.services import field_service, validation_service

router = APIRouter(
    prefix="/businesses/{business_id}/forms/{form_id}/fields", tags=["form-fields"]
)


@router.post("", response_model=FieldOut, status_code=status.HTTP_201_CREATED)
async def add_field(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: FieldCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> FieldOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    field = await field_service.create_field(
        db, actor=actor, business_id=business_id, form_id=form_id, payload=payload, request=request
    )
    return FieldOut.model_validate(field)


@router.get("", response_model=Page[FieldDetail])
async def list_fields(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> Page[FieldDetail]:
    await assert_can_view_business(db, actor, business_id)
    items, total = await field_service.list_fields(
        db, form_id=form_id, limit=limit, offset=offset
    )
    return Page(
        items=[FieldDetail.model_validate(f) for f in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{field_id}", response_model=FieldDetail)
async def get_field(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> FieldDetail:
    await assert_can_view_business(db, actor, business_id)
    field = await field_service.get_field(db, form_id=form_id, field_id=field_id)
    return FieldDetail.model_validate(field)


@router.patch("/{field_id}", response_model=FieldOut)
async def update_field(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    payload: FieldUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> FieldOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    field = await field_service.update_field(
        db,
        actor=actor,
        business_id=business_id,
        form_id=form_id,
        field_id=field_id,
        payload=payload,
        request=request,
    )
    return FieldOut.model_validate(field)


@router.delete("/{field_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_field(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await field_service.delete_field(
        db,
        actor=actor,
        business_id=business_id,
        form_id=form_id,
        field_id=field_id,
        request=request,
    )


# --- Field validation rules (nested) ---
@router.post(
    "/{field_id}/validations",
    response_model=ValidationOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_validation(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    payload: ValidationCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> ValidationOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    rule = await validation_service.add_validation(
        db,
        actor=actor,
        business_id=business_id,
        form_id=form_id,
        field_id=field_id,
        payload=payload,
        request=request,
    )
    return ValidationOut.model_validate(rule)


@router.get("/{field_id}/validations", response_model=list[ValidationOut])
async def list_validations(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> list[ValidationOut]:
    await assert_can_view_business(db, actor, business_id)
    rules = await validation_service.list_validations(db, field_id=field_id)
    return [ValidationOut.model_validate(r) for r in rules]


@router.delete(
    "/{field_id}/validations/{validation_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def delete_validation(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    field_id: uuid.UUID,
    validation_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await validation_service.delete_validation(
        db,
        actor=actor,
        business_id=business_id,
        field_id=field_id,
        validation_id=validation_id,
        request=request,
    )
