"""Business-scoped access control.

Three tiers of authority:

  1. super_admin (platform_role)        — unrestricted across all businesses.
  2. platform_user with an assignment   — scoped to assigned businesses, gated
     by the capability flags on public.platform_user_businesses.
  3. business_member                     — scoped to their own business; in
     Phase 1 they have read visibility but cannot manage members/roles.
"""
from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import Capability
from app.core.exceptions import NotFoundError, PermissionDeniedError
from app.models.business import Business
from app.models.member import BusinessMember
from app.models.platform_assignment import PlatformUserBusiness
from app.models.user import User


async def get_active_business(db: AsyncSession, business_id: uuid.UUID) -> Business:
    business = await db.get(Business, business_id)
    if business is None or business.deleted_at is not None:
        raise NotFoundError("Business not found")
    return business


async def get_assignment(
    db: AsyncSession, user_id: uuid.UUID, business_id: uuid.UUID
) -> PlatformUserBusiness | None:
    res = await db.execute(
        select(PlatformUserBusiness).where(
            PlatformUserBusiness.user_id == user_id,
            PlatformUserBusiness.business_id == business_id,
        )
    )
    return res.scalar_one_or_none()


async def get_membership(
    db: AsyncSession, user_id: uuid.UUID, business_id: uuid.UUID
) -> BusinessMember | None:
    res = await db.execute(
        select(BusinessMember).where(
            BusinessMember.user_id == user_id,
            BusinessMember.business_id == business_id,
        )
    )
    return res.scalar_one_or_none()


async def assert_can_view_business(
    db: AsyncSession, user: User, business_id: uuid.UUID
) -> Business:
    """User may at least see the business (any of the three tiers)."""
    business = await get_active_business(db, business_id)
    if user.is_super_admin:
        return business
    if await get_assignment(db, user.id, business_id) is not None:
        return business
    if await get_membership(db, user.id, business_id) is not None:
        return business
    raise PermissionDeniedError("You do not have access to this business")


async def has_capability(
    db: AsyncSession, user: User, business_id: uuid.UUID, capability: Capability
) -> bool:
    """Non-raising variant of assert_capability (for conditional filtering)."""
    if user.is_super_admin:
        return True
    assignment = await get_assignment(db, user.id, business_id)
    return assignment is not None and bool(getattr(assignment, capability.value, False))


async def assert_capability(
    db: AsyncSession, user: User, business_id: uuid.UUID, capability: Capability
) -> Business:
    """User may perform a management action gated by a capability flag."""
    business = await get_active_business(db, business_id)
    if user.is_super_admin:
        return business
    assignment = await get_assignment(db, user.id, business_id)
    if assignment is not None and getattr(assignment, capability.value, False):
        return business
    raise PermissionDeniedError(
        f"Missing capability '{capability.value}' for this business"
    )
