from __future__ import annotations

import uuid

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession, SuperAdmin
from app.core.access import assert_capability
from app.core.enums import Capability
from app.schemas.audit import AuditLogOut
from app.schemas.common import Page
from app.services import audit_service

router = APIRouter(tags=["audit"])


@router.get("/businesses/{business_id}/audit-logs", response_model=Page[AuditLogOut])
async def business_audit_logs(
    business_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[AuditLogOut]:
    await assert_capability(db, actor, business_id, Capability.view_analytics)
    items, total = await audit_service.list_for_business(
        db, business_id=business_id, limit=limit, offset=offset
    )
    return Page(
        items=[AuditLogOut.model_validate(a) for a in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/audit-logs", response_model=Page[AuditLogOut])
async def global_audit_logs(
    db: DbSession,
    _: SuperAdmin,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[AuditLogOut]:
    items, total = await audit_service.list_global(db, limit=limit, offset=offset)
    return Page(
        items=[AuditLogOut.model_validate(a) for a in items],
        total=total,
        limit=limit,
        offset=offset,
    )
