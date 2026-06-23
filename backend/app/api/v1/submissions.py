from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request, status

from app.api.deps import CurrentUser, DbSession
from app.core.access import get_active_business
from app.schemas.common import Page
from app.schemas.submission import SubmissionCreate, SubmissionOut
from app.services import form_service, submission_service

router = APIRouter(
    prefix="/businesses/{business_id}/forms/{form_id}/submissions", tags=["submissions"]
)


@router.post("", response_model=SubmissionOut, status_code=status.HTTP_201_CREATED)
async def submit_form(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    payload: SubmissionCreate,
    db: DbSession,
    actor: CurrentUser,
    request: Request,
) -> SubmissionOut:
    business = await get_active_business(db, business_id)
    form = await form_service.get_form(db, business_id=business_id, form_id=form_id)
    result = await submission_service.submit(
        db, actor=actor, business=business, form=form, data=payload.data, request=request
    )
    return SubmissionOut(**result)


@router.get("", response_model=Page[SubmissionOut])
async def list_submissions(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> Page[SubmissionOut]:
    business = await get_active_business(db, business_id)
    form = await form_service.get_form(db, business_id=business_id, form_id=form_id)
    items, total = await submission_service.list_submissions(
        db, actor=actor, business=business, form=form, limit=limit, offset=offset
    )
    return Page(
        items=[SubmissionOut(**i) for i in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{submission_id}", response_model=SubmissionOut)
async def get_submission(
    business_id: uuid.UUID,
    form_id: uuid.UUID,
    submission_id: uuid.UUID,
    db: DbSession,
    actor: CurrentUser,
) -> SubmissionOut:
    business = await get_active_business(db, business_id)
    form = await form_service.get_form(db, business_id=business_id, form_id=form_id)
    result = await submission_service.get_submission(
        db, actor=actor, business=business, form=form, submission_id=submission_id
    )
    return SubmissionOut(**result)
