"""Notification reads and an internal create helper."""
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import NotificationChannel
from app.core.exceptions import NotFoundError
from app.models.notification import Notification
from app.models.user import User


async def create_notification(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    type: str,
    title: str,
    body: str | None = None,
    business_id: uuid.UUID | None = None,
    action_url: str | None = None,
    channel: NotificationChannel = NotificationChannel.in_app,
    data: dict | None = None,
) -> Notification:
    note = Notification(
        user_id=user_id,
        business_id=business_id,
        channel=channel,
        type=type,
        title=title,
        body=body,
        action_url=action_url,
        data=data or {},
    )
    db.add(note)
    return note


async def list_for_user(
    db: AsyncSession, *, user: User, unread_only: bool, limit: int, offset: int
) -> tuple[list[Notification], int]:
    base = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        base = base.where(Notification.is_read.is_(False))
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(Notification.created_at.desc()).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def mark_read(
    db: AsyncSession, *, user: User, notification_id: uuid.UUID
) -> Notification:
    note = await db.get(Notification, notification_id)
    if note is None or note.user_id != user.id:
        raise NotFoundError("Notification not found")
    if not note.is_read:
        note.is_read = True
        note.read_at = datetime.now(UTC)
    return note


async def mark_all_read(db: AsyncSession, *, user: User) -> int:
    res = await db.execute(
        select(Notification).where(
            Notification.user_id == user.id, Notification.is_read.is_(False)
        )
    )
    now = datetime.now(UTC)
    count = 0
    for note in res.scalars():
        note.is_read = True
        note.read_at = now
        count += 1
    return count
