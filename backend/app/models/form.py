from __future__ import annotations

import uuid

from sqlalchemy import Boolean, Enum, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import FormStatus
from app.models.base import Base, SoftDeleteMixin, TimestampMixin, uuid_pk


class FormDefinition(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "form_definitions"
    __table_args__ = (
        UniqueConstraint("business_id", "slug", name="uq_form_definitions_business_slug"),
        {"schema": "public"},
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    business_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.businesses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[FormStatus] = mapped_column(
        Enum(FormStatus, name="form_status", create_type=False, native_enum=True),
        nullable=False,
        default=FormStatus.draft,
    )
    current_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    # Set when the form is first published. E.g. "frm_patient_intake". Never mutated.
    submission_table_name: Mapped[str | None] = mapped_column(String(63))
    allow_anonymous: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    allow_multiple_submissions: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, nullable=False, default=dict)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("public.users.id", ondelete="SET NULL")
    )
