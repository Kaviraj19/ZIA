from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.core.enums import FieldType
from app.schemas.common import ORMModel


class ValidationCreate(BaseModel):
    validation_type: str = Field(
        description="regex | min | max | minLength | maxLength", max_length=60
    )
    validation_value: str | None = None
    error_message: str = Field(min_length=1)


class ValidationOut(ORMModel):
    id: uuid.UUID
    field_id: uuid.UUID
    validation_type: str
    validation_value: str | None
    error_message: str


class FieldCreate(BaseModel):
    label: str = Field(min_length=1, max_length=255)
    field_type: FieldType
    field_key: str | None = Field(
        default=None,
        max_length=100,
        description="snake_case column key. Auto-derived from label if omitted.",
    )
    placeholder: str | None = None
    help_text: str | None = None
    default_value: Any | None = None
    options: list[dict] | None = Field(
        default=None, description="[{label, value, ...}] for select/radio/checkbox/multiselect"
    )
    is_required: bool = False
    is_hidden: bool = False
    is_readonly: bool = False
    is_unique: bool = False
    display_order: int = 0
    column_span: int = Field(default=12, ge=1, le=12)
    conditional_logic: dict | None = None
    settings: dict = Field(default_factory=dict)


class FieldUpdate(BaseModel):
    label: str | None = Field(default=None, max_length=255)
    placeholder: str | None = None
    help_text: str | None = None
    default_value: Any | None = None
    options: list[dict] | None = None
    is_required: bool | None = None
    is_hidden: bool | None = None
    is_readonly: bool | None = None
    is_unique: bool | None = None
    display_order: int | None = None
    column_span: int | None = Field(default=None, ge=1, le=12)
    conditional_logic: dict | None = None
    settings: dict | None = None
    # field_key / field_type intentionally omitted — immutable after first publish.


class FieldOut(ORMModel):
    id: uuid.UUID
    form_id: uuid.UUID
    parent_field_id: uuid.UUID | None
    field_key: str
    label: str
    field_type: FieldType
    placeholder: str | None
    help_text: str | None
    default_value: Any | None
    options: list[dict] | None
    is_required: bool
    is_hidden: bool
    is_readonly: bool
    is_unique: bool
    display_order: int
    column_span: int
    conditional_logic: dict | None
    settings: dict
    created_at: datetime


class FieldDetail(FieldOut):
    validations: list[ValidationOut]
