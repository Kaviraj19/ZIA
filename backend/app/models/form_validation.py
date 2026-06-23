from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, uuid_pk


class FormFieldValidation(Base):
    __tablename__ = "form_field_validations"
    __table_args__ = {"schema": "public"}

    id: Mapped[uuid.UUID] = uuid_pk()
    field_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("public.form_fields.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # 'regex', 'min', 'max', 'minLength', 'maxLength', 'custom_fn'
    validation_type: Mapped[str] = mapped_column(String(60), nullable=False)
    validation_value: Mapped[str | None] = mapped_column(Text)
    error_message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
