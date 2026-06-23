"""Phase 3 — Dashboard Builder E2E tests.

Tests cover:
  - Dashboard CRUD
  - Widget CRUD
  - Role-scoped dashboard visibility
  - Live data queries: stat_card, bar_chart, table, recent_submissions, business_events
  - Access control (member cannot manage dashboards)
  - Invalid config rejection
"""
from __future__ import annotations

from httpx import AsyncClient

from tests.conftest import API, auth_header
from tests.e2e.helpers import (
    add_field,
    add_widget,
    assign_platform_user,
    bootstrap_business_with_platform_user,
    create_dashboard,
    create_member,
    create_role,
    login,
    publish_form,
    upsert_access_rule,
    create_form,
)


# ── helpers ───────────────────────────────────────────────────────────────────

async def _member_headers(client, biz, role_id, mgr_headers, email):
    await create_member(client, mgr_headers, business_id=biz, role_id=role_id,
                        email=email, password="password123")
    tokens = await login(client, email, "password123")
    return auth_header(tokens["access_token"])


async def _setup_clinic_with_submissions(client, admin_headers):
    """Full setup: business, roles, published form, two submissions."""
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    schema = ctx["business"]["schema_name"]

    doctor_role = await create_role(client, mgr, business_id=biz, name="Doctor")
    patient_role = await create_role(client, mgr, business_id=biz, name="Patient")

    form = await create_form(client, mgr, business_id=biz, name="Patient Intake")
    fid = form["id"]

    await add_field(client, mgr, business_id=biz, form_id=fid,
                    label="Full Name", field_type="text", is_required=True)
    await add_field(client, mgr, business_id=biz, form_id=fid,
                    label="Age", field_type="number")
    await add_field(client, mgr, business_id=biz, form_id=fid,
                    label="Blood Group", field_type="select",
                    options=[{"label": "O+", "value": "O+"}, {"label": "A+", "value": "A+"}])

    await publish_form(client, mgr, business_id=biz, form_id=fid)
    await upsert_access_rule(client, mgr, business_id=biz, form_id=fid,
                             role_id=patient_role["id"], can_submit=True)
    await upsert_access_rule(client, mgr, business_id=biz, form_id=fid,
                             role_id=doctor_role["id"], can_submit=False,
                             can_view_all_submissions=True)

    # Two patient submissions.
    sub_url = f"{API}/businesses/{biz}/forms/{fid}/submissions"
    for name, age, bg in [("Alice", 30, "O+"), ("Bob", 45, "A+")]:
        ph = await _member_headers(client, biz, patient_role["id"], mgr,
                                   f"{name.lower()}@test.com")
        await client.post(sub_url, json={"data": {"full_name": name, "age": age,
                                                   "blood_group": bg}}, headers=ph)

    return {
        "biz": biz, "mgr": mgr, "form_id": fid, "schema": schema,
        "roles": {"doctor": doctor_role["id"], "patient": patient_role["id"]},
    }


# ── Dashboard CRUD ────────────────────────────────────────────────────────────

async def test_create_and_get_dashboard(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]

    dash = await create_dashboard(client, mgr, business_id=biz, name="Doctor Overview",
                                  is_default=True)
    assert dash["name"] == "Doctor Overview"
    assert dash["is_default"] is True
    assert dash["target_role_id"] is None  # global

    got = await client.get(f"{API}/businesses/{biz}/dashboards/{dash['id']}", headers=mgr)
    assert got.status_code == 200
    assert got.json()["id"] == dash["id"]


async def test_dashboard_with_target_role(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    role = await create_role(client, mgr, business_id=biz, name="Receptionist")

    dash = await create_dashboard(client, mgr, business_id=biz,
                                  name="Receptionist View", target_role_id=role["id"])
    assert dash["target_role_id"] == role["id"]


async def test_update_dashboard(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    dash = await create_dashboard(client, mgr, business_id=biz, name="Old Name")

    updated = await client.patch(
        f"{API}/businesses/{biz}/dashboards/{dash['id']}",
        json={"name": "New Name", "is_active": True},
        headers=mgr,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "New Name"


async def test_delete_dashboard(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    dash = await create_dashboard(client, mgr, business_id=biz, name="Temp")

    del_resp = await client.delete(
        f"{API}/businesses/{biz}/dashboards/{dash['id']}", headers=mgr
    )
    assert del_resp.status_code == 204

    got = await client.get(f"{API}/businesses/{biz}/dashboards/{dash['id']}", headers=mgr)
    assert got.status_code == 404


async def test_target_role_must_belong_to_business(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]

    import uuid
    resp = await client.post(
        f"{API}/businesses/{biz}/dashboards",
        json={"name": "Bad", "target_role_id": str(uuid.uuid4())},
        headers=mgr,
    )
    assert resp.status_code == 403


# ── Role-scoped visibility ────────────────────────────────────────────────────

async def test_member_sees_only_their_role_dashboards(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    doctor_role = await create_role(client, mgr, business_id=biz, name="Doctor")
    patient_role = await create_role(client, mgr, business_id=biz, name="Patient")

    # Doctor-only dashboard, patient-only dashboard, global dashboard.
    await create_dashboard(client, mgr, business_id=biz, name="Doctor Dashboard",
                           target_role_id=doctor_role["id"])
    await create_dashboard(client, mgr, business_id=biz, name="Patient Dashboard",
                           target_role_id=patient_role["id"])
    await create_dashboard(client, mgr, business_id=biz, name="Global Dashboard")

    patient_headers = await _member_headers(client, biz, patient_role["id"], mgr, "pt@test.com")
    resp = await client.get(f"{API}/businesses/{biz}/dashboards", headers=patient_headers)
    assert resp.status_code == 200
    names = {d["name"] for d in resp.json()["items"]}
    assert "Patient Dashboard" in names
    assert "Global Dashboard" in names
    assert "Doctor Dashboard" not in names


async def test_manager_sees_all_dashboards(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    role = await create_role(client, mgr, business_id=biz, name="Staff")

    await create_dashboard(client, mgr, business_id=biz, name="Staff Only",
                           target_role_id=role["id"])
    await create_dashboard(client, mgr, business_id=biz, name="Global")

    resp = await client.get(f"{API}/businesses/{biz}/dashboards", headers=mgr)
    assert resp.json()["total"] == 2


# ── Widget CRUD ───────────────────────────────────────────────────────────────

async def test_widget_crud(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    dash = await create_dashboard(client, mgr, business_id=biz, name="Test")

    widget = await add_widget(
        client, mgr, business_id=biz, dashboard_id=dash["id"],
        widget_type="stat_card", title="Total Patients",
        data_source_type="form_submissions",
        data_source_config={"form_id": "00000000-0000-0000-0000-000000000001",
                            "aggregate": "count"},
        position={"x": 0, "y": 0, "w": 3, "h": 2},
    )
    assert widget["widget_type"] == "stat_card"
    assert widget["title"] == "Total Patients"

    # Update title.
    updated = await client.patch(
        f"{API}/businesses/{biz}/dashboards/{dash['id']}/widgets/{widget['id']}",
        json={"title": "Total Submissions"},
        headers=mgr,
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Total Submissions"

    # Delete.
    del_resp = await client.delete(
        f"{API}/businesses/{biz}/dashboards/{dash['id']}/widgets/{widget['id']}",
        headers=mgr,
    )
    assert del_resp.status_code == 204


async def test_invalid_data_source_type_rejected(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    dash = await create_dashboard(client, mgr, business_id=biz, name="Bad")

    resp = await client.post(
        f"{API}/businesses/{biz}/dashboards/{dash['id']}/widgets",
        json={"widget_type": "stat_card", "data_source_type": "custom_sql",
              "position": {}},
        headers=mgr,
    )
    assert resp.status_code == 422


async def test_member_cannot_manage_dashboards(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    role = await create_role(client, mgr, business_id=biz, name="Staff")
    staff_headers = await _member_headers(client, biz, role["id"], mgr, "staff@test.com")

    resp = await client.post(
        f"{API}/businesses/{biz}/dashboards",
        json={"name": "Sneaky"},
        headers=staff_headers,
    )
    assert resp.status_code == 403


# ── Live data queries ─────────────────────────────────────────────────────────

async def test_stat_card_count_query(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic_with_submissions(client, admin_headers)
    dash = await create_dashboard(client, c["mgr"], business_id=c["biz"], name="Doctor Dash")

    widget = await add_widget(
        client, c["mgr"], business_id=c["biz"], dashboard_id=dash["id"],
        widget_type="stat_card", title="Total Patients",
        data_source_type="form_submissions",
        data_source_config={"form_id": c["form_id"], "aggregate": "count"},
        position={"x": 0, "y": 0, "w": 3, "h": 2},
    )
    resp = await client.get(
        f"{API}/businesses/{c['biz']}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=c["mgr"],
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["widget_type"] == "stat_card"
    assert body["data"] == 2  # two submissions seeded


async def test_bar_chart_group_by_day(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic_with_submissions(client, admin_headers)
    dash = await create_dashboard(client, c["mgr"], business_id=c["biz"], name="Trend")

    widget = await add_widget(
        client, c["mgr"], business_id=c["biz"], dashboard_id=dash["id"],
        widget_type="bar_chart", title="Daily Submissions",
        data_source_type="form_submissions",
        data_source_config={"form_id": c["form_id"], "group_by": "day",
                            "aggregate": "count", "date_field": "created_at"},
        position={"x": 0, "y": 0, "w": 9, "h": 4},
    )
    resp = await client.get(
        f"{API}/businesses/{c['biz']}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=c["mgr"],
    )
    assert resp.status_code == 200, resp.text
    rows = resp.json()["data"]
    assert isinstance(rows, list)
    assert len(rows) >= 1
    total = sum(r["value"] for r in rows)
    assert total == 2


async def test_table_widget_columns(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic_with_submissions(client, admin_headers)
    dash = await create_dashboard(client, c["mgr"], business_id=c["biz"], name="Table")

    widget = await add_widget(
        client, c["mgr"], business_id=c["biz"], dashboard_id=dash["id"],
        widget_type="table", title="Patient List",
        data_source_type="form_submissions",
        data_source_config={"form_id": c["form_id"],
                            "columns": ["full_name", "blood_group", "created_at"],
                            "sort": "created_at DESC"},
        position={"x": 0, "y": 4, "w": 12, "h": 6},
    )
    resp = await client.get(
        f"{API}/businesses/{c['biz']}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=c["mgr"],
    )
    assert resp.status_code == 200, resp.text
    rows = resp.json()["data"]
    assert len(rows) == 2
    assert "full_name" in rows[0]
    assert "blood_group" in rows[0]
    names = {r["full_name"] for r in rows}
    assert names == {"Alice", "Bob"}


async def test_recent_submissions_widget(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic_with_submissions(client, admin_headers)
    dash = await create_dashboard(client, c["mgr"], business_id=c["biz"], name="Recent")

    widget = await add_widget(
        client, c["mgr"], business_id=c["biz"], dashboard_id=dash["id"],
        widget_type="recent_submissions", title="Recent",
        data_source_type="form_submissions",
        data_source_config={"form_id": c["form_id"], "limit": 5},
        position={"x": 4, "y": 0, "w": 8, "h": 6},
    )
    resp = await client.get(
        f"{API}/businesses/{c['biz']}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=c["mgr"],
    )
    assert resp.status_code == 200
    assert len(resp.json()["data"]) == 2


async def test_business_events_widget(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic_with_submissions(client, admin_headers)
    dash = await create_dashboard(client, c["mgr"], business_id=c["biz"], name="Events")

    widget = await add_widget(
        client, c["mgr"], business_id=c["biz"], dashboard_id=dash["id"],
        widget_type="bar_chart", title="Submission Events",
        data_source_type="business_events",
        data_source_config={"event_type": "form.submitted", "group_by": "day"},
        position={"x": 0, "y": 0, "w": 12, "h": 4},
    )
    resp = await client.get(
        f"{API}/businesses/{c['biz']}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=c["mgr"],
    )
    assert resp.status_code == 200
    total = sum(r["value"] for r in resp.json()["data"])
    assert total == 2  # one event per submission


async def test_form_shortcut_no_db_query(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    dash = await create_dashboard(client, mgr, business_id=biz, name="Shortcut")

    widget = await add_widget(
        client, mgr, business_id=biz, dashboard_id=dash["id"],
        widget_type="form_shortcut", title="Register Patient",
        data_source_config={"form_id": "some-id", "button_label": "Register"},
        position={"x": 0, "y": 0, "w": 4, "h": 3},
    )
    resp = await client.get(
        f"{API}/businesses/{biz}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=mgr,
    )
    assert resp.status_code == 200
    # form_shortcut returns config as-is, no DB query.
    assert resp.json()["data"]["button_label"] == "Register"


async def test_pie_chart_group_by_column(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic_with_submissions(client, admin_headers)
    dash = await create_dashboard(client, c["mgr"], business_id=c["biz"], name="Pie")

    widget = await add_widget(
        client, c["mgr"], business_id=c["biz"], dashboard_id=dash["id"],
        widget_type="pie_chart", title="Blood Group Distribution",
        data_source_type="form_submissions",
        data_source_config={"form_id": c["form_id"], "group_column": "blood_group"},
        position={"x": 0, "y": 0, "w": 6, "h": 4},
    )
    resp = await client.get(
        f"{API}/businesses/{c['biz']}/dashboards/{dash['id']}/widgets/{widget['id']}/data",
        headers=c["mgr"],
    )
    assert resp.status_code == 200
    buckets = {r["bucket"]: r["value"] for r in resp.json()["data"]}
    assert "O+" in buckets
    assert "A+" in buckets
