"""Widget data query engine.

Translates a widget's ``data_source_config`` into a safe parameterised SQL query
executed against the per-business schema (``biz_*``). Only SELECT queries are
ever produced here — no DDL, DML, or raw ``custom_sql`` paths.

Supported data_source_type values
──────────────────────────────────
``form_submissions``
    Queries the typed ``frm_<slug>`` table (if resolved) or ``raw_submissions``.

    data_source_config keys:
        form_id      UUID          required
        aggregate    str           "count" | "sum" | "avg" | "min" | "max"
        agg_column   str           column to aggregate (required for sum/avg/min/max)
        group_by     str           "day" | "week" | "month"
        date_field   str           column to bucket by (default: created_at)
        filter       dict          {status, period, submitted_by}
        columns      list[str]     columns to select (for table/recent widgets)
        sort         str           "created_at DESC" | "created_at ASC"
        limit        int           row cap (max 500)

``business_events``
    Queries the ``events`` table in the business schema.

    data_source_config keys:
        event_type   str           filter by event_type
        group_by     str           "day" | "week" | "month"
        date_field   str           default: created_at
        limit        int           row cap (max 500)
"""
from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import WidgetType
from app.core.exceptions import ValidationError
from app.models.dashboard import DashboardWidget
from app.services.field_types import is_valid_identifier
from app.services.utils import is_safe_schema_name

_IDENTIFIER_RE = re.compile(r"^[a-z_][a-z0-9_]{0,62}$")
_AGGREGATE_FNS = {"count", "sum", "avg", "min", "max"}
_GROUP_TRUNCS = {"day": "day", "week": "week", "month": "month"}
_SORT_WHITELIST = {
    "created_at desc", "created_at asc",
    "updated_at desc", "updated_at asc",
    "submitted_by desc", "submitted_by asc",
}
_PERIOD_INTERVALS = {
    "today": "INTERVAL '1 day'",
    "this_week": "INTERVAL '7 days'",
    "this_month": "INTERVAL '30 days'",
    "last_30_days": "INTERVAL '30 days'",
    "last_90_days": "INTERVAL '90 days'",
    "last_year": "INTERVAL '365 days'",
}
_MAX_COLUMNS = 20
_MAX_LIMIT = 500


def _safe_col(name: str) -> str:
    if not _IDENTIFIER_RE.match(name):
        raise ValidationError(f"Unsafe column name in widget config: '{name}'")
    return name


def _safe_sort(sort_str: str | None) -> str:
    if not sort_str:
        return "created_at DESC"
    if sort_str.lower() not in _SORT_WHITELIST:
        raise ValidationError(f"Unsupported sort value: '{sort_str}'")
    return sort_str


def _period_clause(period: str, date_field: str) -> str:
    col = _safe_col(date_field)
    if period not in _PERIOD_INTERVALS:
        raise ValidationError(f"Unsupported period filter: '{period}'")
    return f"{col} >= NOW() - {_PERIOD_INTERVALS[period]}"


def _build_form_query(
    schema: str, widget: DashboardWidget, submission_table: str | None
) -> tuple[str, dict]:
    cfg = widget.data_source_config
    form_id = cfg.get("form_id")
    if not form_id:
        raise ValidationError("Widget data_source_config missing 'form_id'")

    # Use typed table when available; fall back to raw_submissions.
    if submission_table:
        table = f"{schema}.{_safe_col(submission_table)}"
        has_typed = True
    else:
        table = f"{schema}.raw_submissions"
        has_typed = False

    aggregate = cfg.get("aggregate", "count").lower()
    if aggregate not in _AGGREGATE_FNS:
        raise ValidationError(f"Unsupported aggregate '{aggregate}'")

    agg_col = cfg.get("agg_column")
    date_field = _safe_col(cfg.get("date_field", "created_at"))
    group_by = cfg.get("group_by")
    filt = cfg.get("filter", {})
    columns = cfg.get("columns")
    sort = _safe_sort(cfg.get("sort"))
    row_limit = min(int(cfg.get("limit", 100)), _MAX_LIMIT)

    params: dict[str, Any] = {}
    where_parts: list[str] = []

    # For raw_submissions we always filter by form_id.
    if not has_typed:
        where_parts.append("form_id = :form_id")
        params["form_id"] = str(form_id)

    if isinstance(filt, dict):
        if filt.get("status"):
            where_parts.append("status = :status_filter")
            params["status_filter"] = filt["status"]
        if filt.get("period"):
            where_parts.append(_period_clause(filt["period"], date_field))
        if filt.get("submitted_by"):
            where_parts.append("submitted_by = :sb_filter")
            params["sb_filter"] = str(filt["submitted_by"])

    where_sql = ("WHERE " + " AND ".join(where_parts)) if where_parts else ""

    # ── table / recent_submissions widget → SELECT columns ──────────────────
    if widget.widget_type in (WidgetType.table, WidgetType.recent_submissions):
        if columns:
            if len(columns) > _MAX_COLUMNS:
                raise ValidationError("Too many columns requested (max 20)")
            col_sql = ", ".join(_safe_col(c) for c in columns)
        else:
            col_sql = "id, submitted_by, status, created_at"
        sql = (
            f"SELECT {col_sql} FROM {table} {where_sql} "
            f"ORDER BY {sort} LIMIT :row_limit"
        )
        params["row_limit"] = row_limit
        return sql, params

    # ── stat_card → scalar count / aggregate ─────────────────────────────────
    if widget.widget_type == WidgetType.stat_card:
        if aggregate == "count":
            agg_expr = "COUNT(*)"
        else:
            if not agg_col:
                raise ValidationError(f"aggregate '{aggregate}' requires 'agg_column'")
            agg_expr = f"{aggregate.upper()}({_safe_col(agg_col)})"
        sql = f"SELECT {agg_expr} AS value FROM {table} {where_sql}"
        return sql, params

    # ── bar / line / pie → group-by time bucket ───────────────────────────────
    if widget.widget_type in (WidgetType.bar_chart, WidgetType.line_chart, WidgetType.pie_chart):
        if group_by and group_by in _GROUP_TRUNCS:
            trunc = _GROUP_TRUNCS[group_by]
            bucket_expr = f"date_trunc('{trunc}', {date_field})"
            agg_expr = "COUNT(*)" if aggregate == "count" else (
                f"{aggregate.upper()}({_safe_col(agg_col)})"
                if agg_col else "COUNT(*)"
            )
            sql = (
                f"SELECT {bucket_expr} AS bucket, {agg_expr} AS value "
                f"FROM {table} {where_sql} "
                f"GROUP BY 1 ORDER BY 1 LIMIT :row_limit"
            )
            params["row_limit"] = row_limit
        else:
            # Pie / ungrouped: aggregate by a text column (e.g. blood_group).
            group_col = _safe_col(cfg.get("group_column", "status"))
            agg_expr = "COUNT(*)"
            sql = (
                f"SELECT {group_col} AS bucket, {agg_expr} AS value "
                f"FROM {table} {where_sql} "
                f"GROUP BY 1 ORDER BY 2 DESC LIMIT :row_limit"
            )
            params["row_limit"] = row_limit
        return sql, params

    raise ValidationError(f"Widget type '{widget.widget_type}' does not support form_submissions")


def _build_events_query(schema: str, widget: DashboardWidget) -> tuple[str, dict]:
    cfg = widget.data_source_config
    table = f"{schema}.events"
    event_type = cfg.get("event_type")
    date_field = _safe_col(cfg.get("date_field", "created_at"))
    group_by = cfg.get("group_by")
    row_limit = min(int(cfg.get("limit", 100)), _MAX_LIMIT)
    params: dict[str, Any] = {}

    where_parts: list[str] = []
    if event_type:
        where_parts.append("event_type = :event_type")
        params["event_type"] = event_type
    where_sql = ("WHERE " + " AND ".join(where_parts)) if where_parts else ""

    if group_by and group_by in _GROUP_TRUNCS:
        trunc = _GROUP_TRUNCS[group_by]
        sql = (
            f"SELECT date_trunc('{trunc}', {date_field}) AS bucket, COUNT(*) AS value "
            f"FROM {table} {where_sql} GROUP BY 1 ORDER BY 1 LIMIT :row_limit"
        )
    else:
        sql = (
            f"SELECT event_type AS bucket, COUNT(*) AS value "
            f"FROM {table} {where_sql} GROUP BY 1 ORDER BY 2 DESC LIMIT :row_limit"
        )
    params["row_limit"] = row_limit
    return sql, params


async def execute_widget_data(
    db: AsyncSession,
    *,
    widget: DashboardWidget,
    schema: str,
    submission_table: str | None = None,
) -> Any:
    """Run the widget's query and return serialisable data."""
    if not widget.widget_type.needs_data_source:
        # form_shortcut / custom_html → return config as-is (no DB query).
        return widget.data_source_config

    if not is_safe_schema_name(schema):
        raise ValidationError("Invalid business schema")

    dst = widget.data_source_type
    if dst == "form_submissions":
        sql, params = _build_form_query(schema, widget, submission_table)
    elif dst == "business_events":
        sql, params = _build_events_query(schema, widget)
    elif not dst:
        raise ValidationError("data_source_type is required for this widget type")
    else:
        raise ValidationError(f"Unsupported data_source_type '{dst}'")

    rows = (await db.execute(text(sql), params)).mappings().all()

    # Stat card → unwrap scalar.
    if widget.widget_type == WidgetType.stat_card:
        return rows[0]["value"] if rows else 0

    # Serialize rows (handle UUID / datetime / Decimal).
    return [_serialize_row(r) for r in rows]


def _serialize_row(row: Any) -> dict:
    result: dict[str, Any] = {}
    for k, v in dict(row).items():
        if isinstance(v, uuid.UUID):
            result[k] = str(v)
        elif isinstance(v, datetime):
            result[k] = v.isoformat()
        elif hasattr(v, "__float__"):  # Decimal
            result[k] = float(v)
        else:
            result[k] = v
    return result
