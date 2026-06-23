from __future__ import annotations

import uuid

from sqlalchemy import Boolean, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, uuid_pk


class FormAccessRule(Base, TimestampMixin):
    """Per-(form, dynamic role) permission set (public.form_access_rules)."""

    __tablename__ = "form_access_rules"
    __table_args__ = (
        UniqueConstraint("form_id", "role_id", name="uq_form_access_rules_form_role"),
        {"schema": "public"},
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    form_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.form_definitions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.business_roles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    can_submit: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_view_own_submissions: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_view_all_submissions: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_edit_own_submissions: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_delete_own_submissions: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    can_export: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
