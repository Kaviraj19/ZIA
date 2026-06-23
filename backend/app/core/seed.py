"""Idempotent super-admin seeding from environment configuration."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.enums import PlatformRole
from app.core.security import hash_password
from app.models.user import User


async def seed_super_admin(db: AsyncSession) -> User:
    """Create the super admin if it doesn't exist. Safe to call on every boot."""
    email = settings.super_admin_email.lower()
    res = await db.execute(select(User).where(User.email == email))
    existing = res.scalar_one_or_none()
    if existing is not None:
        return existing

    admin = User(
        email=email,
        password_hash=hash_password(settings.super_admin_password),
        first_name=settings.super_admin_first_name,
        last_name=settings.super_admin_last_name,
        platform_role=PlatformRole.super_admin,
        email_verified=True,
        is_active=True,
    )
    db.add(admin)
    await db.flush()
    return admin
