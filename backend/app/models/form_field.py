from __future__ import annotations

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    Enum,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import FieldType
from app.models.base import Base, TimestampMixin, uuid_pk

if TYPE_CHECKING:
    from app.models.form_validation import FormFieldValidation


class FormField(Base, TimestampMixin):
    __tablename__ = "form_fields"
    __table_args__ = (
        UniqueConstraint("form_id", "field_key", name="uq_form_fields_form_key"),
        {"schema": "public"},
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    form_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.form_definitions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    parent_field_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("public.form_fields.id", ondelete="CASCADE")
    )
    # Snake_case. Becomes the column name in the typed submission table. Immutable after publish.
    field_key: Mapped[str] = mapped_column(String(100), nullable=False)
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    field_type: Mapped[FieldType] = mapped_column(
        Enum(FieldType, name="field_type", create_type=False, native_enum=True), nullable=False
    )
    placeholder: Mapped[str | None] = mapped_column(Text)
    help_text: Mapped[str | None] = mapped_column(Text)
    default_value: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSONB)
    options: Mapped[list | None] = mapped_column(JSONB)
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_readonly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_unique: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    column_span: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=12)
    conditional_logic: Mapped[dict | None] = mapped_column(JSONB)
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)

    validations: Mapped[list[FormFieldValidation]] = relationship(
        "FormFieldValidation",
        cascade="all, delete-orphan",
        lazy="raise_on_sql",
        order_by="FormFieldValidation.created_at",
    )
