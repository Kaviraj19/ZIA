"""FastAPI application factory and ASGI entrypoint."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.core.database import get_sessionmaker, init_db, init_engine
from app.core.exceptions import register_exception_handlers
from app.core.seed import seed_super_admin


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_engine()
    await init_db()
    async with get_sessionmaker()() as session:
        await seed_super_admin(session)
        await session.commit()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        summary="Multi-tenant business automation platform — Phase 1 (identity & RBAC).",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.api_v1_prefix)

    @app.get("/health", tags=["health"])
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
