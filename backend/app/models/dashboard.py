from __future__ import annotations

import uuid

from sqlalchemy import Boolean, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import WidgetType
from app.models.base import Base, TimestampMixin, uuid_pk


class Dashboard(Base, TimestampMixin):
    __tablename__ = "dashboards"
    __table_args__ = {"schema": "public"}

    id: Mapped[uuid.UUID] = uuid_pk()
    business_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.businesses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    # NULL → visible to all roles in the business
    target_role_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("public.business_roles.id", ondelete="SET NULL"), index=True
    )
    layout: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("public.users.id", ondelete="SET NULL")
    )


class DashboardWidget(Base, TimestampMixin):
    __tablename__ = "dashboard_widgets"
    __table_args__ = {"schema": "public"}

    id: Mapped[uuid.UUID] = uuid_pk()
    dashboard_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.dashboards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    widget_type: Mapped[WidgetType] = mapped_column(
        Enum(WidgetType, name="widget_type", create_type=False, native_enum=True),
        nullable=False,
    )
    title: Mapped[str | None] = mapped_column(String(255))
    # 'form_submissions' | 'business_events' | None (for layout widgets)
    data_source_type: Mapped[str | None] = mapped_column(String(60))
    data_source_config: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    chart_config: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    # {x, y, w, h}
    position: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    # seconds; NULL = on page load only
    refresh_interval_s: Mapped[int | None] = mapped_column(Integer)
