from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import assert_can_view_business, assert_capability
from app.core.enums import Capability
from app.schemas.common import Page
from app.schemas.role import RoleCreate, RoleOut, RoleUpdate
from app.services import role_service

router = APIRouter(prefix="/businesses/{business_id}/roles", tags=["roles"])


@router.post("", response_model=RoleOut, status_code=status.HTTP_201_CREATED)
async def create_role(
    business_id: uuid.UUID,
    payload: RoleCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> RoleOut:
    await assert_capability(db, actor, business_id, Capability.manage_members)
    role = await role_service.create_role(
        db, actor=actor, business_id=business_id, payload=payload, request=request
    )
    return RoleOut.model_validate(role)


@router.get("", response_model=Page[RoleOut])
async def list_roles(
    business_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[RoleOut]:
    await assert_can_view_business(db, actor, business_id)
    items, total = await role_service.list_roles(
        db, business_id=business_id, limit=limit, offset=offset
    )
    return Page(
        items=[RoleOut.model_validate(r) for r in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{role_id}", response_model=RoleOut)
async def get_role(
    business_id: uuid.UUID, role_id: uuid.UUID, db: DbSession, actor: CurrentUser
) -> RoleOut:
    await assert_can_view_business(db, actor, business_id)
    role = await role_service.get_role(db, business_id=business_id, role_id=role_id)
    return RoleOut.model_validate(role)


@router.patch("/{role_id}", response_model=RoleOut)
async def update_role(
    business_id: uuid.UUID,
    role_id: uuid.UUID,
    payload: RoleUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> RoleOut:
    await assert_capability(db, actor, business_id, Capability.manage_members)
    role = await role_service.update_role(
        db,
        actor=actor,
        business_id=business_id,
        role_id=role_id,
        payload=payload,
        request=request,
    )
    return RoleOut.model_validate(role)


@router.delete("/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_role(
    business_id: uuid.UUID,
    role_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_members)
    await role_service.delete_role(
        db, actor=actor, business_id=business_id, role_id=role_id, request=request
    )
