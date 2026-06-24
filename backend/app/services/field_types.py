"""Field-type metadata: SQL column types and identifier safety.

The typed submission table (frm_*) gets one column per *data* field. This maps
each FieldType to a Postgres column type. Layout-only fields (section headers,
dividers) are skipped.
"""
from __future__ import annotations

import re

from app.core.enums import FieldType

_IDENTIFIER = re.compile(r"^[a-z][a-z0-9_]{0,62}$")

# Postgres reserved-ish words we must not allow as column names.
_RESERVED = {
    "id",
    "raw_submission_id",
    "submitted_by",
    "status",
    "created_at",
    "updated_at",
    "select",
    "from",
    "where",
    "table",
    "user",
    "order",
    "group",
}

_SQL_TYPE: dict[FieldType, str] = {
    FieldType.text: "TEXT",
    FieldType.textarea: "TEXT",
    FieldType.email: "TEXT",
    FieldType.phone: "TEXT",
    FieldType.url: "TEXT",
    FieldType.signature: "TEXT",
    FieldType.file: "TEXT",
    FieldType.image: "TEXT",
    FieldType.select: "TEXT",
    FieldType.radio: "TEXT",
    # Lookup stores the chosen display value (sourced from another form) as text.
    FieldType.lookup: "TEXT",
    FieldType.number: "NUMERIC",
    FieldType.decimal: "NUMERIC",
    FieldType.rating: "INTEGER",
    FieldType.slider: "INTEGER",
    FieldType.date: "DATE",
    FieldType.time: "TIME",
    FieldType.datetime: "TIMESTAMPTZ",
    FieldType.multiselect: "JSONB",
    FieldType.checkbox: "JSONB",
    FieldType.location: "JSONB",
}


def is_valid_field_key(key: str) -> bool:
    return bool(_IDENTIFIER.match(key)) and key not in _RESERVED


def is_valid_identifier(name: str) -> bool:
    return bool(_IDENTIFIER.match(name))


def build_submission_table_name(slug: str) -> str:
    """frm_<slug> with hyphens → underscores, clipped to Postgres' 63-char limit."""
    return ("frm_" + slug.replace("-", "_"))[:63]


def sql_type_for(field_type: FieldType) -> str:
    """SQL column type for a data field. Raises for layout-only fields."""
    if not field_type.is_data_field:
        raise ValueError(f"{field_type} is not a data field")
    return _SQL_TYPE[field_type]


def is_json_type(field_type: FieldType) -> bool:
    return field_type.is_data_field and _SQL_TYPE[field_type] == "JSONB"
