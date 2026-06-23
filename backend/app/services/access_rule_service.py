"""Per-(form, role) access rule CRUD (public.form_access_rules)."""
from __future__ import annotations

import uuid

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.exceptions import NotFoundError, ValidationError
from app.models.form_access_rule import FormAccessRule
from app.models.role import BusinessRole
from app.models.user import User
from app.schemas.access_rule import AccessRuleUpsert


async def _validate_role(
    db: AsyncSession, business_id: uuid.UUID, role_id: uuid.UUID
) -> BusinessRole:
    role = await db.get(BusinessRole, role_id)
    if role is None or role.business_id != business_id:
        raise ValidationError("Role does not belong to this business")
    return role


async def upsert_rule(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: AccessRuleUpsert,
    request: Request | None = None,
) -> FormAccessRule:
    """Create or update the rule for a (form, role) pair."""
    await _validate_role(db, business_id, payload.role_id)

    res = await db.execute(
        select(FormAccessRule).where(
            FormAccessRule.form_id == form_id,
            FormAccessRule.role_id == payload.role_id,
        )
    )
    rule = res.scalar_one_or_none()
    fields = payload.model_dump(exclude={"role_id"})

    if rule is None:
        rule = FormAccessRule(form_id=form_id, role_id=payload.role_id, **fields)
        db.add(rule)
        action = "form_access_rule.create"
    else:
        for k, v in fields.items():
            setattr(rule, k, v)
        action = "form_access_rule.update"

    await db.flush()
    await record_audit(
        db,
        action=action,
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_access_rules",
        entity_id=rule.id,
        new_values={"role_id": str(payload.role_id)},
        request=request,
    )
    return rule


async def list_rules(db: AsyncSession, *, form_id: uuid.UUID) -> list[FormAccessRule]:
    res = await db.execute(
        select(FormAccessRule).where(FormAccessRule.form_id == form_id)
    )
    return list(res.scalars())


async def delete_rule(
    db: AsyncSession,
    *,
    actor: User,
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    role_id: uuid.UUID,
    request: Request | None = None,
) -> None:
    res = await db.execute(
        select(FormAccessRule).where(
            FormAccessRule.form_id == form_id, FormAccessRule.role_id == role_id
        )
    )
    rule = res.scalar_one_or_none()
    if rule is None:
        raise NotFoundError("Access rule not found")
    rule_id = rule.id
    await db.delete(rule)
    await record_audit(
        db,
        action="form_access_rule.delete",
        user_id=actor.id,
        business_id=business_id,
        entity_type="form_access_rules",
        entity_id=rule_id,
        request=request,
    )
