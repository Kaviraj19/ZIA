from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession, SuperAdmin
from app.core.exceptions import PermissionDeniedError
from app.schemas.common import Page
from app.schemas.user import UserCreate, UserOut, UserUpdate
from app.services import user_service

router = APIRouter(prefix="/users", tags=["users"])


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(
    payload: UserCreate, db: DbSession, actor: SuperAdmin, request: Request
) -> UserOut:
    """Super admin creates a platform user (or another global user)."""
    user = await user_service.create_user(db, actor=actor, payload=payload, request=request)
    return UserOut.model_validate(user)


@router.get("", response_model=Page[UserOut])
async def list_users(
    db: DbSession,
    _: SuperAdmin,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[UserOut]:
    items, total = await user_service.list_users(db, limit=limit, offset=offset)
    return Page(
        items=[UserOut.model_validate(u) for u in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{user_id}", response_model=UserOut)
async def get_user(user_id: uuid.UUID, db: DbSession, actor: CurrentUser) -> UserOut:
    if not actor.is_super_admin and actor.id != user_id:
        raise PermissionDeniedError("You can only view your own profile")
    user = await user_service.get_user(db, user_id)
    return UserOut.model_validate(user)


@router.patch("/{user_id}", response_model=UserOut)
async def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> UserOut:
    user = await user_service.update_user(
        db, actor=actor, user_id=user_id, payload=payload, request=request
    )
    return UserOut.model_validate(user)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: uuid.UUID, db: DbSession, actor: SuperAdmin, request: Request
) -> None:
    await user_service.soft_delete_user(db, actor=actor, user_id=user_id, request=request)
