from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import assert_can_view_business, assert_capability
from app.core.enums import Capability
from app.schemas.common import Page
from app.schemas.member import MemberCreate, MemberDetail, MemberOut, MemberUpdate
from app.services import member_service

router = APIRouter(prefix="/businesses/{business_id}/members", tags=["members"])


@router.post("", response_model=MemberOut, status_code=status.HTTP_201_CREATED)
async def add_member(
    business_id: uuid.UUID,
    payload: MemberCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> MemberOut:
    await assert_capability(db, actor, business_id, Capability.manage_members)
    member = await member_service.create_member(
        db, actor=actor, business_id=business_id, payload=payload, request=request
    )
    return MemberOut.model_validate(member)


@router.get("", response_model=Page[MemberDetail])
async def list_members(
    business_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[MemberDetail]:
    await assert_can_view_business(db, actor, business_id)
    items, total = await member_service.list_members(
        db, business_id=business_id, limit=limit, offset=offset
    )
    return Page(
        items=[MemberDetail.model_validate(m) for m in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{member_id}", response_model=MemberDetail)
async def get_member(
    business_id: uuid.UUID, member_id: uuid.UUID, db: DbSession, actor: CurrentUser
) -> MemberDetail:
    await assert_can_view_business(db, actor, business_id)
    member = await member_service.get_member(
        db, business_id=business_id, member_id=member_id
    )
    return MemberDetail.model_validate(member)


@router.patch("/{member_id}", response_model=MemberOut)
async def update_member(
    business_id: uuid.UUID,
    member_id: uuid.UUID,
    payload: MemberUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> MemberOut:
    await assert_capability(db, actor, business_id, Capability.manage_members)
    member = await member_service.update_member(
        db,
        actor=actor,
        business_id=business_id,
        member_id=member_id,
        payload=payload,
        request=request,
    )
    return MemberOut.model_validate(member)


@router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    business_id: uuid.UUID,
    member_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_members)
    await member_service.delete_member(
        db, actor=actor, business_id=business_id, member_id=member_id, request=request
    )
