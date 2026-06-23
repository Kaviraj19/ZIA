"""Read-only audit log queries."""
from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog


async def list_for_business(
    db: AsyncSession, *, business_id: uuid.UUID, limit: int, offset: int
) -> tuple[list[AuditLog], int]:
    base = select(AuditLog).where(AuditLog.business_id == business_id)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)


async def list_global(
    db: AsyncSession, *, limit: int, offset: int
) -> tuple[list[AuditLog], int]:
    base = select(AuditLog)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    res = await db.execute(
        base.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset)
    )
    return list(res.scalars()), int(total or 0)
