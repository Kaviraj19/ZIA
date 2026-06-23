"""Pytest fixtures: a throwaway Postgres (testcontainers), app client, auth helpers.

Requires Docker to be running. The Postgres container starts once per session
(a plain sync fixture, so it isn't bound to any event loop). The async engine
uses NullPool so connections are never reused across pytest-asyncio's per-test
event loops. Each test runs against a freshly truncated + re-seeded database.
"""
from __future__ import annotations

import os
from collections.abc import AsyncIterator, Iterator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.pool import NullPool
from testcontainers.postgres import PostgresContainer

# Default super-admin creds the app seeds with (overridable via env).
SUPER_ADMIN_EMAIL = "admin@zia.io"
SUPER_ADMIN_PASSWORD = "ChangeMe123!"
API = "/api/v1"

_PUBLIC_TABLES = [
    "notifications",
    "audit_logs",
    "user_sessions",
    # Phase 3 (child → parent)
    "dashboard_widgets",
    "dashboards",
    # Phase 2 (child → parent order; CASCADE covers the rest)
    "form_field_validations",
    "form_access_rules",
    "form_fields",
    "form_versions",
    "form_definitions",
    "business_members",
    "platform_user_businesses",
    "business_roles",
    "businesses",
    "users",
]

# Set once init_db has run against the container.
_schema_ready = False


def _to_asyncpg_url(url: str) -> str:
    for prefix in ("postgresql+psycopg2://", "postgresql+psycopg://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+asyncpg://" + url[len(prefix):]
    return url


@pytest.fixture(scope="session")
def _database() -> Iterator[str]:
    """Start Postgres once and build the global engine (sync — no loop binding)."""
    os.environ.setdefault("SUPER_ADMIN_EMAIL", SUPER_ADMIN_EMAIL)
    os.environ.setdefault("SUPER_ADMIN_PASSWORD", SUPER_ADMIN_PASSWORD)
    os.environ.setdefault("SECRET_KEY", "test-secret-key-at-least-32-bytes-long-for-hs256-xx")

    with PostgresContainer("postgres:16-alpine") as pg:
        url = _to_asyncpg_url(pg.get_connection_url())
        os.environ["DATABASE_URL"] = url

        from app.core import database

        database.init_engine(url, poolclass=NullPool)
        yield url


@pytest_asyncio.fixture(autouse=True)
async def _reset_db(_database: str) -> AsyncIterator[None]:
    """Ensure schema exists (once), then truncate + re-seed before each test."""
    global _schema_ready
    from app.core.database import get_engine, get_sessionmaker, init_db
    from app.core.seed import seed_super_admin

    if not _schema_ready:
        await init_db()
        _schema_ready = True

    engine = get_engine()
    async with engine.begin() as conn:
        rows = await conn.execute(
            text(
                "SELECT schema_name FROM information_schema.schemata "
                "WHERE schema_name LIKE 'biz\\_%'"
            )
        )
        for (schema_name,) in rows.fetchall():
            await conn.execute(text(f"DROP SCHEMA IF EXISTS {schema_name} CASCADE"))

        existing = (
            await conn.execute(
                text(
                    "SELECT table_name FROM information_schema.tables "
                    "WHERE table_schema = 'public'"
                )
            )
        ).scalars().all()
        to_truncate = [t for t in _PUBLIC_TABLES if t in existing]
        if to_truncate:
            joined = ", ".join(f"public.{t}" for t in to_truncate)
            await conn.execute(text(f"TRUNCATE {joined} RESTART IDENTITY CASCADE"))

    async with get_sessionmaker()() as session:
        await seed_super_admin(session)
        await session.commit()
    yield


@pytest_asyncio.fixture
async def client(_database: str) -> AsyncIterator[AsyncClient]:
    from app.main import app

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


# --------------------------------------------------------------------------- #
# Auth helpers
# --------------------------------------------------------------------------- #
def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def admin_token(client: AsyncClient) -> str:
    resp = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest_asyncio.fixture
async def admin_headers(admin_token: str) -> dict[str, str]:
    return auth_header(admin_token)
