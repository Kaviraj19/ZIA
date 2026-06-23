from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import text

from tests.conftest import API, auth_header
from tests.e2e.helpers import (
    add_field,
    add_validation,
    bootstrap_business_with_platform_user,
    create_form,
    create_member,
    create_role,
    login,
    publish_form,
    upsert_access_rule,
)


async def _member_headers(client, biz, role_id, manager_headers, email):
    await create_member(
        client, manager_headers, business_id=biz, role_id=role_id,
        email=email, password="password123",
    )
    tokens = await login(client, email, "password123")
    return auth_header(tokens["access_token"])


async def _setup_clinic(client: AsyncClient, admin_headers: dict) -> dict:
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz, mgr = ctx["business"]["id"], ctx["pu_headers"]
    schema = ctx["business"]["schema_name"]

    receptionist = await create_role(client, mgr, business_id=biz, name="Receptionist")
    patient = await create_role(client, mgr, business_id=biz, name="Patient")
    doctor = await create_role(client, mgr, business_id=biz, name="Doctor")

    form = await create_form(client, mgr, business_id=biz, name="Patient Intake")
    fid = form["id"]
    name_f = await add_field(client, mgr, business_id=biz, form_id=fid,
                             label="Full Name", field_type="text", is_required=True)
    phone_f = await add_field(client, mgr, business_id=biz, form_id=fid,
                              label="Phone", field_type="phone", is_required=True)
    await add_field(client, mgr, business_id=biz, form_id=fid,
                    label="Blood Group", field_type="select",
                    options=[{"label": "O+", "value": "O+"}, {"label": "A+", "value": "A+"}])
    await add_field(client, mgr, business_id=biz, form_id=fid,
                    label="Symptoms", field_type="textarea", is_required=True)
    age_f = await add_field(client, mgr, business_id=biz, form_id=fid,
                            label="Age", field_type="number")

    await add_validation(client, mgr, business_id=biz, form_id=fid, field_id=name_f["id"],
                         validation_type="regex", validation_value=r"^[A-Za-z ]+$",
                         error_message="Letters only")
    await add_validation(client, mgr, business_id=biz, form_id=fid, field_id=phone_f["id"],
                         validation_type="regex", validation_value=r"^[6-9][0-9]{9}$",
                         error_message="Invalid mobile number")
    await add_validation(client, mgr, business_id=biz, form_id=fid, field_id=age_f["id"],
                         validation_type="max", validation_value="120",
                         error_message="Age too high")

    await publish_form(client, mgr, business_id=biz, form_id=fid)

    # Access rules per role.
    await upsert_access_rule(client, mgr, business_id=biz, form_id=fid,
                             role_id=receptionist["id"], can_submit=True,
                             can_view_all_submissions=True)
    await upsert_access_rule(client, mgr, business_id=biz, form_id=fid,
                             role_id=patient["id"], can_submit=True,
                             can_view_own_submissions=True, can_view_all_submissions=False)
    await upsert_access_rule(client, mgr, business_id=biz, form_id=fid,
                             role_id=doctor["id"], can_submit=False,
                             can_view_all_submissions=True)

    return {
        "biz": biz, "schema": schema, "form_id": fid, "mgr": mgr,
        "roles": {"receptionist": receptionist["id"], "patient": patient["id"],
                  "doctor": doctor["id"]},
    }


def _valid_payload(**overrides) -> dict:
    data = {
        "full_name": "Meena Reddy",
        "phone": "9876543210",
        "blood_group": "O+",
        "symptoms": "Recurring headache",
        "age": 33,
    }
    data.update(overrides)
    return {"data": data}


async def test_valid_submission_dual_writes(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic(client, admin_headers)
    patient_headers = await _member_headers(
        client, c["biz"], c["roles"]["patient"], c["mgr"], "meena@example.com"
    )

    resp = await client.post(
        f"{API}/businesses/{c['biz']}/forms/{c['form_id']}/submissions",
        json=_valid_payload(), headers=patient_headers,
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "submitted"
    assert body["form_version"] == 1
    assert body["data"]["full_name"] == "Meena Reddy"

    # Verify dual-write into the business schema.
    from app.core.database import get_engine

    async with get_engine().connect() as conn:
        raw_count = (
            await conn.execute(text(f"SELECT COUNT(*) FROM {c['schema']}.raw_submissions"))
        ).scalar_one()
        typed = (
            await conn.execute(
                text(f"SELECT full_name, age, blood_group FROM {c['schema']}.frm_patient_intake")
            )
        ).one()
        events = (
            await conn.execute(
                text(f"SELECT event_type FROM {c['schema']}.events "
                     "WHERE event_type = 'form.submitted'")
            )
        ).all()
    assert raw_count == 1
    assert typed.full_name == "Meena Reddy"
    assert int(typed.age) == 33
    assert typed.blood_group == "O+"
    assert len(events) == 1


async def test_submission_validation_errors(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic(client, admin_headers)
    patient_headers = await _member_headers(
        client, c["biz"], c["roles"]["patient"], c["mgr"], "bad@example.com"
    )

    resp = await client.post(
        f"{API}/businesses/{c['biz']}/forms/{c['form_id']}/submissions",
        json={"data": {
            "full_name": "Meena123",      # digits → regex fail
            "phone": "12345",             # not a mobile → regex fail
            "blood_group": "Z+",          # not an option
            # symptoms missing → required
            "age": 200,                   # > max 120
        }},
        headers=patient_headers,
    )
    assert resp.status_code == 422, resp.text
    details = resp.json()["error"]["details"]
    assert set(details) >= {"full_name", "phone", "blood_group", "symptoms", "age"}


async def test_unknown_field_rejected(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic(client, admin_headers)
    patient_headers = await _member_headers(
        client, c["biz"], c["roles"]["patient"], c["mgr"], "u@example.com"
    )
    resp = await client.post(
        f"{API}/businesses/{c['biz']}/forms/{c['form_id']}/submissions",
        json=_valid_payload(surprise="boo"), headers=patient_headers,
    )
    assert resp.status_code == 422
    assert "surprise" in resp.json()["error"]["details"]


async def test_role_without_submit_is_denied(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic(client, admin_headers)
    doctor_headers = await _member_headers(
        client, c["biz"], c["roles"]["doctor"], c["mgr"], "doc@example.com"
    )
    resp = await client.post(
        f"{API}/businesses/{c['biz']}/forms/{c['form_id']}/submissions",
        json=_valid_payload(), headers=doctor_headers,
    )
    assert resp.status_code == 403


async def test_view_scoping_own_vs_all(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic(client, admin_headers)
    p1 = await _member_headers(client, c["biz"], c["roles"]["patient"], c["mgr"], "p1@example.com")
    p2 = await _member_headers(client, c["biz"], c["roles"]["patient"], c["mgr"], "p2@example.com")
    doc = await _member_headers(client, c["biz"], c["roles"]["doctor"], c["mgr"], "doc2@example.com")
    url = f"{API}/businesses/{c['biz']}/forms/{c['form_id']}/submissions"

    await client.post(url, json=_valid_payload(full_name="Patient One"), headers=p1)
    await client.post(url, json=_valid_payload(full_name="Patient Two"), headers=p2)

    # Each patient sees only their own submission.
    p1_list = await client.get(url, headers=p1)
    assert p1_list.json()["total"] == 1
    assert p1_list.json()["items"][0]["data"]["full_name"] == "Patient One"

    # Doctor (view_all) sees both.
    doc_list = await client.get(url, headers=doc)
    assert doc_list.json()["total"] == 2


async def test_submission_notifies_form_owner(client: AsyncClient, admin_headers: dict):
    c = await _setup_clinic(client, admin_headers)
    patient_headers = await _member_headers(
        client, c["biz"], c["roles"]["patient"], c["mgr"], "notify@example.com"
    )
    await client.post(
        f"{API}/businesses/{c['biz']}/forms/{c['form_id']}/submissions",
        json=_valid_payload(), headers=patient_headers,
    )
    # The form owner (the platform user who created it) gets a notification.
    notes = await client.get(f"{API}/notifications", headers=c["mgr"])
    assert notes.status_code == 200
    types = {n["type"] for n in notes.json()["items"]}
    assert "form.submitted" in types
