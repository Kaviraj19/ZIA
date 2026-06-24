"""Domain enums. Mirror the Postgres ENUM types defined in schema.sql."""
from __future__ import annotations

import enum


class PlatformRole(str, enum.Enum):
    """Platform-wide role on public.users."""

    super_admin = "super_admin"
    platform_user = "platform_user"


class NotificationChannel(str, enum.Enum):
    in_app = "in_app"
    email = "email"
    sms = "sms"
    push = "push"


class SubmissionStatus(str, enum.Enum):
    """Used by per-business raw_submissions (provisioned for Phase 2)."""

    draft = "draft"
    submitted = "submitted"
    under_review = "under_review"
    approved = "approved"
    rejected = "rejected"
    archived = "archived"


class FormStatus(str, enum.Enum):
    draft = "draft"
    published = "published"
    archived = "archived"
    deprecated = "deprecated"


class FieldType(str, enum.Enum):
    text = "text"
    textarea = "textarea"
    number = "number"
    decimal = "decimal"
    email = "email"
    phone = "phone"
    url = "url"
    date = "date"
    time = "time"
    datetime = "datetime"
    select = "select"
    multiselect = "multiselect"
    radio = "radio"
    checkbox = "checkbox"
    file = "file"
    image = "image"
    signature = "signature"
    rating = "rating"
    slider = "slider"
    location = "location"
    lookup = "lookup"
    section_header = "section_header"
    divider = "divider"

    @property
    def is_data_field(self) -> bool:
        """Layout-only fields don't get a column in the typed submission table."""
        return self not in {FieldType.section_header, FieldType.divider}


class WidgetType(str, enum.Enum):
    stat_card = "stat_card"
    bar_chart = "bar_chart"
    line_chart = "line_chart"
    pie_chart = "pie_chart"
    table = "table"
    form_shortcut = "form_shortcut"
    recent_submissions = "recent_submissions"
    calendar = "calendar"
    map = "map"
    custom_html = "custom_html"

    @property
    def needs_data_source(self) -> bool:
        """Layout/shortcut widgets don't execute a DB query."""
        return self not in {WidgetType.form_shortcut, WidgetType.custom_html}


# Capability flags on public.platform_user_businesses. Used by the access layer.
class Capability(str, enum.Enum):
    manage_members = "can_manage_members"
    manage_forms = "can_manage_forms"
    manage_dashboards = "can_manage_dashboards"
    manage_workflows = "can_manage_workflows"
    view_analytics = "can_view_analytics"
    manage_settings = "can_manage_settings"
