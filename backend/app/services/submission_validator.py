"""Validate + coerce a submission against an active form-version snapshot.

Returns a dict of ``column_name -> coerced value`` for the data fields that were
supplied (absent optional fields are simply omitted → NULL). Raises a
ValidationError whose ``details`` is a ``{field_key: message}`` map.
"""
from __future__ import annotations

import datetime as dt
import re
from typing import Any

from app.core.exceptions import ValidationError

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_URL_RE = re.compile(r"^https?://", re.IGNORECASE)


def _is_empty(value: Any) -> bool:
    return value is None or value == "" or value == [] or value == {}


def _coerce_scalar(field_type: str, value: Any) -> Any:
    """Coerce a non-empty value to the Python type the column expects."""
    if field_type in ("number", "decimal"):
        return float(value)
    if field_type in ("rating", "slider"):
        return int(value)
    if field_type == "date":
        return dt.date.fromisoformat(str(value))
    if field_type == "time":
        return dt.time.fromisoformat(str(value))
    if field_type == "datetime":
        return dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if field_type in ("multiselect", "checkbox"):
        if not isinstance(value, list):
            raise ValueError("expected a list")
        return value
    if field_type == "location":
        if not isinstance(value, dict):
            raise ValueError("expected an object")
        return value
    # text-like and select/radio/file/image/signature/email/phone/url
    return str(value)


def _apply_format(field_type: str, value: Any) -> str | None:
    if field_type == "email" and not _EMAIL_RE.match(str(value)):
        return "Enter a valid email address"
    if field_type == "url" and not _URL_RE.match(str(value)):
        return "Enter a valid URL (http:// or https://)"
    return None


def _check_options(field: dict, value: Any) -> str | None:
    options = field.get("options")
    if not options:
        return None
    allowed = {o.get("value") for o in options if isinstance(o, dict)}
    values = value if isinstance(value, list) else [value]
    for v in values:
        if v not in allowed:
            return f"'{v}' is not an allowed option"
    return None


def _apply_rules(value: Any, rules: list[dict]) -> str | None:
    sval = value if isinstance(value, str) else str(value)
    for rule in rules:
        rtype = rule["validation_type"].lower()
        rval = rule.get("validation_value")
        msg = rule.get("error_message") or "Validation failed"
        if rtype == "regex" and rval and not re.search(rval, sval):
            return msg
        if rtype in ("minlength",) and rval is not None and len(sval) < int(float(rval)):
            return msg
        if rtype in ("maxlength",) and rval is not None and len(sval) > int(float(rval)):
            return msg
        if rtype in ("min", "max") and rval is not None:
            try:
                num = float(value)
            except (TypeError, ValueError):
                return msg
            if rtype == "min" and num < float(rval):
                return msg
            if rtype == "max" and num > float(rval):
                return msg
    return None


def validate_submission(snapshot: dict, data: dict) -> dict[str, Any]:
    errors: dict[str, str] = {}
    cleaned: dict[str, Any] = {}

    for field in snapshot.get("fields", []):
        if not field.get("is_data_field"):
            continue
        key = field["field_key"]
        ftype = field["field_type"]
        raw = data.get(key)

        if _is_empty(raw):
            if field.get("is_required"):
                errors[key] = "This field is required"
            continue

        try:
            value = _coerce_scalar(ftype, raw)
        except (ValueError, TypeError):
            errors[key] = f"Invalid value for type '{ftype}'"
            continue

        fmt_error = _apply_format(ftype, value)
        if fmt_error:
            errors[key] = fmt_error
            continue

        opt_error = _check_options(field, value)
        if opt_error:
            errors[key] = opt_error
            continue

        rule_error = _apply_rules(value, field.get("validations", []))
        if rule_error:
            errors[key] = rule_error
            continue

        cleaned[field["column_name"]] = value

    # Reject unknown keys to catch typos / stale clients early.
    known = {f["field_key"] for f in snapshot.get("fields", []) if f.get("is_data_field")}
    for key in data:
        if key not in known:
            errors[key] = "Unknown field"

    if errors:
        raise ValidationError("Submission validation failed", details=errors)
    return cleaned
