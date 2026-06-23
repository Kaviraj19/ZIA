from __future__ import annotations

import uuid

from fastapi import APIRouter, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import assert_capability
from app.core.enums import Capability
from app.schemas.access_rule import AccessRuleOut, AccessRuleUpsert
from app.services import access_rule_service, form_service

router = APIRouter(
    prefix="/businesses/{business_id}/forms/{form_id}/access-rules", tags=["form-access-rules"]
)


@router.put("", response_model=AccessRuleOut)
async def upsert_access_rule(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: AccessRuleUpsert,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> AccessRuleOut:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await form_service.get_form(db, business_id=business_id, form_id=form_id)
    rule = await access_rule_service.upsert_rule(
        db, actor=actor, business_id=business_id, form_id=form_id, payload=payload, request=request
    )
    return AccessRuleOut.model_validate(rule)


@router.get("", response_model=list[AccessRuleOut])
async def list_access_rules(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> list[AccessRuleOut]:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await form_service.get_form(db, business_id=business_id, form_id=form_id)
    rules = await access_rule_service.list_rules(db, form_id=form_id)
    return [AccessRuleOut.model_validate(r) for r in rules]


@router.delete("/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_access_rule(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    role_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> None:
    await assert_capability(db, actor, business_id, Capability.manage_forms)
    await access_rule_service.delete_rule(
        db, actor=actor, business_id=business_id, form_id=form_id, role_id=role_id, request=request
    )
