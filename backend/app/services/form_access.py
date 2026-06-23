"""Resolve a user's effective permissions on a specific form.

Combines the platform tiers (super admin / assigned platform user) with the
per-(form, role) rules in form_access_rules for business members.
"""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.access import get_assignment, get_membership
from app.core.exceptions import PermissionDeniedError
from app.models.business import Business
from app.models.form import FormDefinition
from app.models.form_access_rule import FormAccessRule
from app.models.user import User


@dataclass(frozen=True)
class FormAccess:
    can_submit: bool
    can_view_own: bool
    can_view_all: bool
    can_export: bool
    is_manager: bool


_FULL = FormAccess(True, True, True, True, True)
_NONE = FormAccess(False, False, False, False, False)


async def resolve_form_access(
    db: AsyncSession, *, user: User, business: Business, form: FormDefinition
) -> FormAccess:
    if user.is_super_admin:
        return _FULL
    if await get_assignment(db, user.id, business.id) is not None:
        return _FULL  # platform user managing this business

    membership = await get_membership(db, user.id, business.id)
    if membership is None:
        raise PermissionDeniedError("You do not have access to this business")

    res = await db.execute(
        select(FormAccessRule).where(
            FormAccessRule.form_id == form.id,
            FormAccessRule.role_id == membership.role_id,
        )
    )
    rule = res.scalar_one_or_none()
    if rule is None:
        return _NONE  # role has no rule for this form → no access
    return FormAccess(
        can_submit=rule.can_submit,
        can_view_own=rule.can_view_own_submissions,
        can_view_all=rule.can_view_all_submissions,
        can_export=rule.can_export,
        is_manager=False,
    )
