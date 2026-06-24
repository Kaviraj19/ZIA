from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import (
    assert_can_view_business,
    assert_capability,
    get_active_business,
    has_capability,
)
from app.core.enums import Capability, FormStatus
from app.schemas.common import Page
from app.schemas.form import FormCreate, FormOut, FormUpdate
from app.schemas.form_version import PublishRequest, VersionOut
from app.services import form_service, publish_service, submission_service

router = APIRouter(prefix="/businesses/{business_id}/forms", tags=["forms"])


@router.post("", response_model=FormOut, status_code=status.HTTP_201_CREATED)
async def create_form(
    business_id: uuid.UUID,
    payload: FormCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> FormOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    form = await form_service.create_form(
        db, actor=actor, business_id=business_id, payload=payload, request=request
    )
    return FormOut.model_validate(form)


@router.get("", response_model=Page[FormOut])
async def list_forms(
    business_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    status_filter: FormStatus | None = Query(default=None, alias="status"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[FormOut]:
    await assert_can_view_business(db, actor, business_id)
    # Non-managers only see published forms.
    if not await has_capability(db, actor, business_id, Capability.manage_forms):
        status_filter = FormStatus.published
    items, total = await form_service.list_forms(
        db, business_id=business_id, status=status_filter, limit=limit, offset=offset
    )
    return Page(
        items=[FormOut.model_validate(f) for f in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{form_id}", response_model=FormOut)
async def get_form(
    business_id: uuid.UUID, form_id: uuid.UUID, db: DbSession, actor: CurrentUser
) -> FormOut:
    await assert_can_view_business(db, actor, business_id)
    form = await form_service.get_form(db, business_id=business_id, form_id=form_id)
    return FormOut.model_validate(form)


@router.get("/{form_id}/lookup-values", response_model=list[str])
async def list_lookup_values(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    field_key: str = Query(..., min_length=1, max_length=100),
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(50, ge=1, le=200),
) -> list[str]:
    """Distinct values of one column on a (published) source form, for lookup fields."""
    await assert_can_view_business(db, actor, business_id)
    business = await get_active_business(db, business_id)
    form = await form_service.get_form(db, business_id=business_id, form_id=form_id)
    return await submission_service.list_lookup_values(
        db, business=business, form=form, field_key=field_key, search=search, limit=limit
    )


@router.patch("/{form_id}", response_model=FormOut)
async def update_form(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: FormUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> FormOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    form = await form_service.update_form(
        db, actor=actor, business_id=business_id, form_id=form_id, payload=payload, request=request
    )
    return FormOut.model_validate(form)


@router.delete("/{form_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_form(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await form_service.soft_delete_form(
        db, actor=actor, business_id=business_id, form_id=form_id, request=request
    )


@router.post("/{form_id}/publish", response_model=VersionOut, status_code=status.HTTP_201_CREATED)
async def publish_form(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: PublishRequest,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> VersionOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    version = await publish_service.publish_form(
        db,
        actor=actor,
        business_id=business_id,
        form_id=form_id,
        changelog=payload.changelog,
        request=request,
    )
    return VersionOut.model_validate(version)


@router.get("/{form_id}/versions", response_model=list[VersionOut])
async def list_versions(
    business_id: uuid.UUID, form_id: uuid.UUID, db: DbSession, actor: CurrentUser
) -> list[VersionOut]:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await form_service.get_form(db, business_id=business_id, form_id=form_id)
    versions = await publish_service.list_versions(db, form_id=form_id)
    return [VersionOut.model_validate(v) for v in versions]
