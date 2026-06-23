"""Small pure helpers: slugs, business codes, schema names."""
from __future__ import annotations

import re
import secrets
from datetime import UTC, datetime

_SLUG_STRIP = re.compile(r"[^a-z0-9]+")
_SCHEMA_SAFE = re.compile(r"^[a-z][a-z0-9_]{0,62}$")


def slugify(value: str) -> str:
    slug = _SLUG_STRIP.sub("-", value.strip().lower()).strip("-")
    return slug or "item"


def generate_business_code() -> str:
    year = datetime.now(UTC).year
    suffix = secrets.token_hex(2).upper()  # 4 hex chars
    return f"BIZ-{year}-{suffix}"


def generate_schema_name() -> str:
    """biz_<6 hex>. Validated against _SCHEMA_SAFE before use in DDL."""
    return f"biz_{secrets.token_hex(3)}"


def is_safe_schema_name(name: str) -> bool:
    return bool(_SCHEMA_SAFE.match(name))
