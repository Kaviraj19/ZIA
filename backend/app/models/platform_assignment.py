from __future__ import annotations

import uuid

from sqlalchemy import Boolean, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, uuid_pk


class PlatformUserBusiness(Base, TimestampMixin):
    """Platform-user → business assignment with capability flags."""

    __tablename__ = "platform_user_businesses"
    __table_args__ = (
        UniqueConstraint("user_id", "business_id", name="uq_platform_user_businesses_user_business"),
        {"schema": "public"},
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    business_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.businesses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    can_manage_members: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_manage_forms: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_manage_dashboards: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_manage_workflows: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_view_analytics: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_manage_settings: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    assigned_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("public.users.id", ondelete="SET NULL")
    )
