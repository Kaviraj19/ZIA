from __future__ import annotations

import uuid

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.schemas.common import MessageResponse, Page
from app.schemas.notification import NotificationOut
from app.services import notification_service

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=Page[NotificationOut])
async def list_notifications(
    db: DbSession,
    user: CurrentUser,
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[NotificationOut]:
    items, total = await notification_service.list_for_user(
        db, user=user, unread_only=unread_only, limit=limit, offset=offset
    )
    return Page(
        items=[NotificationOut.model_validate(n) for n in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("/{notification_id}/read", response_model=NotificationOut)
async def mark_read(
    notification_id: uuid.UUID, db: DbSession, user: CurrentUser
) -> NotificationOut:
    note = await notification_service.mark_read(
        db, user=user, notification_id=notification_id
    )
    return NotificationOut.model_validate(note)


@router.post("/read-all", response_model=MessageResponse)
async def mark_all_read(db: DbSession, user: CurrentUser) -> MessageResponse:
    count = await notification_service.mark_all_read(db, user=user)
    return MessageResponse(message=f"Marked {count} notification(s) as read")
