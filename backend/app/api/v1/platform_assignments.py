from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import DbSession, SuperAdmin
from app.core.access import get_active_business
from app.schemas.common import Page
from app.schemas.platform_assignment import (
    PlatformAssignmentCreate,
    PlatformAssignmentOut,
    PlatformAssignmentUpdate,
)
from app.services import platform_assignment_service as svc

router = APIRouter(
    prefix="/businesses/{business_id}/platform-users", tags=["platform-assignments"]
)


@router.post("", response_model=PlatformAssignmentOut, status_code=status.HTTP_201_CREATED)
async def assign_platform_user(
    business_id: uuid.UUID,
    payload: PlatformAssignmentCreate,
    db: DbSession,
    actor: SuperAdmin,
    request: Request,
) -> PlatformAssignmentOut:
    await get_active_business(db, business_id)
    assignment = await svc.assign(
        db, actor=actor, business_id=business_id, payload=payload, request=request
    )
    return PlatformAssignmentOut.model_validate(assignment)


@router.get("", response_model=Page[PlatformAssignmentOut])
async def list_assignments(
    business_id: uuid.UUID,
    db: DbSession,
    _: SuperAdmin,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[PlatformAssignmentOut]:
    await get_active_business(db, business_id)
    items, total = await svc.list_for_business(
        db, business_id=business_id, limit=limit, offset=offset
    )
    return Page(
        items=[PlatformAssignmentOut.model_validate(a) for a in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.patch("/{user_id}", response_model=PlatformAssignmentOut)
async def update_assignment(
    business_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: PlatformAssignmentUpdate,
    db: DbSession,
    actor: SuperAdmin,
    request: Request,
) -> PlatformAssignmentOut:
    assignment = await svc.update_assignment(
        db,
        actor=actor,
        business_id=business_id,
        user_id=user_id,
        payload=payload,
        request=request,
    )
    return PlatformAssignmentOut.model_validate(assignment)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_assignment(
    business_id: uuid.UUID,
    user_id: uuid.UUID,
    db: DbSession,
    actor: SuperAdmin,
    request: Request,
) -> None:
    await svc.revoke(
        db, actor=actor, business_id=business_id, user_id=user_id, request=request
    )
