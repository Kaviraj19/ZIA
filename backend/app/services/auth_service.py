"""Authentication: login, token refresh (with rotation), logout, password change."""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit
from app.core.config import settings
from app.core.exceptions import AuthenticationError
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    refresh_token_expiry,
    verify_password,
)
from app.models.session import UserSession
from app.models.user import User
from app.schemas.auth import TokenResponse


def _issue_tokens(user: User, refresh_token: str) -> TokenResponse:
    access = create_access_token(user_id=user.id, platform_role=user.platform_role.value)
    return TokenResponse(
        access_token=access,
        refresh_token=refresh_token,
        expires_in=settings.access_token_expire_minutes * 60,
    )


async def login(
    db: AsyncSession, *, email: str, password: str, request: Request | None = None
) -> TokenResponse:
    res = await db.execute(select(User).where(User.email == email.lower()))
    user = res.scalar_one_or_none()

    # Spend comparable work when the user is absent, to blunt timing enumeration.
    if user is None or user.deleted_at is not None:
        hash_password(password)
        raise AuthenticationError("Invalid email or password")
    if not user.is_active:
        raise AuthenticationError("Account is disabled")
    if not verify_password(password, user.password_hash):
        raise AuthenticationError("Invalid email or password")

    refresh_token = generate_refresh_token()
    session = UserSession(
        user_id=user.id,
        refresh_token_hash=hash_refresh_token(refresh_token),
        ip_address=request.client.host if request and request.client else None,
        device_info={"user_agent": request.headers.get("user-agent")} if request else {},
        expires_at=refresh_token_expiry(),
    )
    db.add(session)
    user.last_login_at = datetime.now(UTC)
    await record_audit(db, action="auth.login", user_id=user.id, request=request)

    return _issue_tokens(user, refresh_token)


async def refresh(db: AsyncSession, *, refresh_token: str) -> TokenResponse:
    token_hash = hash_refresh_token(refresh_token)
    res = await db.execute(
        select(UserSession).where(UserSession.refresh_token_hash == token_hash)
    )
    session = res.scalar_one_or_none()
    if session is None or not session.is_active:
        raise AuthenticationError("Invalid or expired refresh token")

    user = await db.get(User, session.user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        raise AuthenticationError("User is inactive or no longer exists")

    # Rotate the refresh token (defends against replay of a leaked token).
    new_refresh = generate_refresh_token()
    session.refresh_token_hash = hash_refresh_token(new_refresh)
    session.last_used_at = datetime.now(UTC)
    session.expires_at = refresh_token_expiry()

    return _issue_tokens(user, new_refresh)


async def logout(db: AsyncSession, *, refresh_token: str) -> None:
    token_hash = hash_refresh_token(refresh_token)
    res = await db.execute(
        select(UserSession).where(UserSession.refresh_token_hash == token_hash)
    )
    session = res.scalar_one_or_none()
    if session is not None and session.revoked_at is None:
        session.revoked_at = datetime.now(UTC)


async def change_password(
    db: AsyncSession, *, user: User, current_password: str, new_password: str
) -> None:
    if not verify_password(current_password, user.password_hash):
        raise AuthenticationError("Current password is incorrect")
    user.password_hash = hash_password(new_password)
    user.password_changed_at = datetime.now(UTC)

    # Revoke all active sessions; the user re-authenticates everywhere.
    res = await db.execute(
        select(UserSession).where(
            UserSession.user_id == user.id, UserSession.revoked_at.is_(None)
        )
    )
    for session in res.scalars():
        session.revoked_at = datetime.now(UTC)
