from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import text

from tests.conftest import API, auth_header
from tests.e2e.helpers import (
    add_field,
    bootstrap_business_with_platform_user,
    create_form,
    create_member,
    create_role,
    login,
    publish_form,
)


async def _typed_columns(schema: str, table: str) -> set[str]:
    from app.core.database import get_engine

    async with get_engine().connect() as conn:
        rows = (
            await conn.execute(
                text(
                    "SELECT column_name FROM information_schema.columns "
                    "WHERE table_schema = :s AND table_name = :t"
                ),
                {"s": schema, "t": table},
            )
        ).scalars().all()
    return set(rows)


async def test_create_form_with_fields(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]

    form = await create_form(client, headers, business_id=biz, name="Patient Intake")
    assert form["slug"] == "patient-intake"
    assert form["status"] == "draft"

    f1 = await add_field(
        client, headers, business_id=biz, form_id=form["id"],
        label="Full Name", field_type="text", is_required=True,
    )
    assert f1["field_key"] == "full_name"

    # Auto-derived keys must be snake_case.
    f2 = await add_field(
        client, headers, business_id=biz, form_id=form["id"],
        label="Date of Birth", field_type="date",
    )
    assert f2["field_key"] == "date_of_birth"


async def test_invalid_field_key_rejected(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]
    form = await create_form(client, headers, business_id=biz, name="F")

    resp = await client.post(
        f"{API}/businesses/{biz}/forms/{form['id']}/fields",
        json={"label": "X", "field_type": "text", "field_key": "select"},  # reserved
        headers=headers,
    )
    assert resp.status_code == 422


async def test_cannot_publish_without_data_fields(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]
    form = await create_form(client, headers, business_id=biz, name="Empty")
    # Only a layout field — no data columns.
    await add_field(
        client, headers, business_id=biz, form_id=form["id"],
        label="Section", field_type="section_header",
    )
    resp = await client.post(
        f"{API}/businesses/{biz}/forms/{form['id']}/publish", json={}, headers=headers
    )
    assert resp.status_code == 422


async def test_publish_creates_version_and_typed_table(
    client: AsyncClient, admin_headers: dict
):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]
    schema = ctx["business"]["schema_name"]

    form = await create_form(client, headers, business_id=biz, name="Patient Intake")
    await add_field(client, headers, business_id=biz, form_id=form["id"],
                    label="Full Name", field_type="text", is_required=True)
    await add_field(client, headers, business_id=biz, form_id=form["id"],
                    label="Blood Group", field_type="select",
                    options=[{"label": "O+", "value": "O+"}, {"label": "A+", "value": "A+"}])
    await add_field(client, headers, business_id=biz, form_id=form["id"],
                    label="Symptoms", field_type="textarea")

    version = await publish_form(client, headers, business_id=biz, form_id=form["id"],
                                 changelog="Initial release")
    assert version["version_number"] == 1
    assert version["is_active"] is True
    assert len(version["schema_snapshot"]["fields"]) == 3

    # Form is now published with a typed table name.
    got = await client.get(f"{API}/businesses/{biz}/forms/{form['id']}", headers=headers)
    table = got.json()["submission_table_name"]
    assert table == "frm_patient_intake"
    assert got.json()["status"] == "published"

    cols = await _typed_columns(schema, table)
    assert {"id", "raw_submission_id", "submitted_by", "status",
            "full_name", "blood_group", "symptoms"} <= cols


async def test_versioning_adds_column(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]
    schema = ctx["business"]["schema_name"]

    form = await create_form(client, headers, business_id=biz, name="Intake")
    await add_field(client, headers, business_id=biz, form_id=form["id"],
                    label="Full Name", field_type="text", is_required=True)
    await publish_form(client, headers, business_id=biz, form_id=form["id"])

    # Add a new field and re-publish → version 2 + new column.
    await add_field(client, headers, business_id=biz, form_id=form["id"],
                    label="Emergency Contact", field_type="text")
    v2 = await publish_form(client, headers, business_id=biz, form_id=form["id"],
                            changelog="Added emergency contact")
    assert v2["version_number"] == 2

    versions = await client.get(
        f"{API}/businesses/{biz}/forms/{form['id']}/versions", headers=headers
    )
    by_num = {v["version_number"]: v for v in versions.json()}
    assert by_num[2]["is_active"] is True
    assert by_num[1]["is_active"] is False

    cols = await _typed_columns(schema, "frm_intake")
    assert "emergency_contact" in cols


async def test_cannot_delete_field_after_publish(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]

    form = await create_form(client, headers, business_id=biz, name="Locked")
    field = await add_field(client, headers, business_id=biz, form_id=form["id"],
                            label="Name", field_type="text")
    await publish_form(client, headers, business_id=biz, form_id=form["id"])

    resp = await client.delete(
        f"{API}/businesses/{biz}/forms/{form['id']}/fields/{field['id']}", headers=headers
    )
    assert resp.status_code == 422


async def test_can_delete_field_added_after_publish(client: AsyncClient, admin_headers: dict):
    """A field added since the last publish has no typed column yet, so it can
    still be deleted even though the form is published."""
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]

    form = await create_form(client, headers, business_id=biz, name="Growing")
    await add_field(client, headers, business_id=biz, form_id=form["id"],
                    label="Name", field_type="text")
    await publish_form(client, headers, business_id=biz, form_id=form["id"])

    # Added after the first publish — not part of the active version snapshot.
    fresh = await add_field(client, headers, business_id=biz, form_id=form["id"],
                            label="Nickname", field_type="text")
    resp = await client.delete(
        f"{API}/businesses/{biz}/forms/{form['id']}/fields/{fresh['id']}", headers=headers
    )
    assert resp.status_code == 204, resp.text


async def test_member_cannot_manage_forms(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, headers = ctx["business"]["id"], ctx["pu_headers"]
    role = await create_role(client, headers, business_id=biz, name="Patient")
    await create_member(client, headers, business_id=biz, role_id=role["id"],
                        email="p@example.com", password="password123")
    tokens = await login(client, "p@example.com", "password123")

    resp = await client.post(
        f"{API}/businesses/{biz}/forms",
        json={"name": "Sneaky"},
        headers=auth_header(tokens["access_token"]),
    )
    assert resp.status_code == 403
