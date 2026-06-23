from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession, SuperAdmin
from app.core.access import assert_can_view_business
from app.schemas.business import BusinessCreate, BusinessOut, BusinessUpdate
from app.schemas.common import Page
from app.services import business_service

router = APIRouter(prefix="/businesses", tags=["businesses"])


@router.post("", response_model=BusinessOut, status_code=status.HTTP_201_CREATED)
async def register_business(
    payload: BusinessCreate, db: DbSession, actor: SuperAdmin, request: Request
) -> BusinessOut:
    """Super admin registers a business; its Postgres schema is provisioned now."""
    business = await business_service.register_business(
        db, actor=actor, payload=payload, request=request
    )
    return BusinessOut.model_validate(business)


@router.get("", response_model=Page[BusinessOut])
async def list_businesses(
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[BusinessOut]:
    items, total = await business_service.list_businesses(
        db, actor=actor, limit=limit, offset=offset
    )
    return Page(
        items=[BusinessOut.model_validate(b) for b in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{business_id}", response_model=BusinessOut)
async def get_business(
    business_id: uuid.UUID, db: DbSession, actor: CurrentUser
) -> BusinessOut:
    business = await assert_can_view_business(db, actor, business_id)
    return BusinessOut.model_validate(business)


@router.patch("/{business_id}", response_model=BusinessOut)
async def update_business(
    business_id: uuid.UUID,
    payload: BusinessUpdate,
    db: DbSession,
    actor: SuperAdmin,
    request: Request,
) -> BusinessOut:
    business = await business_service.update_business(
        db, actor=actor, business_id=business_id, payload=payload, request=request
    )
    return BusinessOut.model_validate(business)


@router.delete("/{business_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_business(
    business_id: uuid.UUID, db: DbSession, actor: SuperAdmin, request: Request
) -> None:
    await business_service.soft_delete_business(
        db, actor=actor, business_id=business_id, request=request
    )
