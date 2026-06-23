"""Async SQLAlchemy engine/session management and DB bootstrap.

The public-schema tables are managed via the ORM metadata. Postgres-specific
objects that the ORM cannot express cleanly (extensions, ENUM types, and the
per-business dynamic schemas) are created via raw SQL here.
"""
from __future__ import annotations

from collections.abc import AsyncIterator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import settings

_engine: AsyncEngine | None = None
_sessionmaker: async_sessionmaker[AsyncSession] | None = None


def init_engine(url: str | None = None, *, echo: bool = False, **engine_kwargs) -> AsyncEngine:
    """(Re)build the global engine. Call once at startup, or in tests with a URL.

    Extra keyword args pass through to ``create_async_engine`` (e.g. tests pass
    ``poolclass=NullPool`` so connections aren't reused across event loops).
    """
    global _engine, _sessionmaker
    engine_kwargs.setdefault("pool_pre_ping", True)
    _engine = create_async_engine(
        url or settings.database_url,
        echo=echo,
        future=True,
        **engine_kwargs,
    )
    _sessionmaker = async_sessionmaker(_engine, expire_on_commit=False, autoflush=False)
    return _engine


def get_engine() -> AsyncEngine:
    if _engine is None:
        init_engine()
    assert _engine is not None
    return _engine


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    if _sessionmaker is None:
        init_engine()
    assert _sessionmaker is not None
    return _sessionmaker


async def get_db() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency: a session with commit-on-success, rollback-on-error."""
    async with get_sessionmaker()() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# --------------------------------------------------------------------------- #
# Bootstrap
# --------------------------------------------------------------------------- #
_EXTENSIONS = ("uuid-ossp", "pgcrypto", "pg_trgm")

# Created up-front so per-business DDL (raw_submissions) can reference them.
_ENUMS: dict[str, tuple[str, ...]] = {
    "platform_role": ("super_admin", "platform_user"),
    "notification_channel": ("in_app", "email", "sms", "push"),
    "submission_status": (
        "draft",
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "archived",
    ),
    "form_status": ("draft", "published", "archived", "deprecated"),
    "widget_type": (
        "stat_card", "bar_chart", "line_chart", "pie_chart", "table",
        "form_shortcut", "recent_submissions", "calendar", "map", "custom_html",
    ),
    "field_type": (
        "text",
        "textarea",
        "number",
        "decimal",
        "email",
        "phone",
        "url",
        "date",
        "time",
        "datetime",
        "select",
        "multiselect",
        "radio",
        "checkbox",
        "file",
        "image",
        "signature",
        "rating",
        "slider",
        "location",
        "section_header",
        "divider",
    ),
}


async def _create_extensions_and_enums(conn) -> None:
    for ext in _EXTENSIONS:
        await conn.execute(text(f'CREATE EXTENSION IF NOT EXISTS "{ext}"'))

    for name, values in _ENUMS.items():
        labels = ", ".join(f"'{v}'" for v in values)
        # CREATE TYPE has no IF NOT EXISTS; swallow duplicate_object.
        await conn.execute(
            text(
                f"""
                DO $$ BEGIN
                    CREATE TYPE {name} AS ENUM ({labels});
                EXCEPTION WHEN duplicate_object THEN NULL;
                END $$;
                """
            )
        )


async def init_db() -> None:
    """Create extensions, enums, then all public-schema tables. Idempotent."""
    from app.models.base import Base  # local import avoids circulars

    engine = get_engine()
    async with engine.begin() as conn:
        await _create_extensions_and_enums(conn)
        await conn.run_sync(Base.metadata.create_all)


async def drop_all() -> None:
    """Test helper: drop every public table (keeps enums/extensions)."""
    from app.models.base import Base

    engine = get_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
