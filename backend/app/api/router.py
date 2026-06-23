"""Aggregate all v1 routers under a single APIRouter."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    access_rules,
    audit,
    auth,
    businesses,
    dashboards,
    fields,
    forms,
    members,
    notifications,
    platform_assignments,
    roles,
    submissions,
    users,
    widgets,
)

api_router = APIRouter()
# Phase 1 — identity & RBAC
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(businesses.router)
api_router.include_router(platform_assignments.router)
api_router.include_router(roles.router)
api_router.include_router(members.router)
api_router.include_router(notifications.router)
api_router.include_router(audit.router)
# Phase 2 — form builder
api_router.include_router(forms.router)
# Phase 3 — dashboard builder
api_router.include_router(dashboards.router)
api_router.include_router(widgets.router)
api_router.include_router(fields.router)
api_router.include_router(access_rules.router)
api_router.include_router(submissions.router)
