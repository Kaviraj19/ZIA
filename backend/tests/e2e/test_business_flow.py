from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import text

from tests.conftest import API
from tests.e2e.helpers import (
    bootstrap_business_with_platform_user,
    create_member,
    create_role,
    login,
)


async def test_register_business_provisions_schema(client: AsyncClient, admin_headers: dict):
    resp = await client.post(
        f"{API}/businesses",
        json={"name": "CarePoint Medical", "industry": "Healthcare"},
        headers=admin_headers,
    )
    assert resp.status_code == 201, resp.text
    business = resp.json()
    assert business["business_code"].startswith("BIZ-")
    assert business["slug"] == "carepoint-medical"
    schema = business["schema_name"]
    assert schema.startswith("biz_")

    # The dedicated Postgres schema + bootstrap tables must exist.
    from app.core.database import get_engine

    async with get_engine().connect() as conn:
        tables = (
            await conn.execute(
                text(
                    "SELECT table_name FROM information_schema.tables "
                    "WHERE table_schema = :s"
                ),
                {"s": schema},
            )
        ).scalars().all()
    assert "raw_submissions" in tables
    assert "events" in tables


async def test_only_super_admin_registers_business(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    resp = await client.post(
        f"{API}/businesses", json={"name": "Rogue Inc"}, headers=ctx["pu_headers"]
    )
    assert resp.status_code == 403


async def test_business_listing_is_scoped(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    # A second business the platform user is NOT assigned to.
    await client.post(
        f"{API}/businesses", json={"name": "Other Biz"}, headers=admin_headers
    )

    pu_list = await client.get(f"{API}/businesses", headers=ctx["pu_headers"])
    assert pu_list.status_code == 200
    names = {b["name"] for b in pu_list.json()["items"]}
    assert names == {"CarePoint Medical"}

    admin_list = await client.get(f"{API}/businesses", headers=admin_headers)
    admin_names = {b["name"] for b in admin_list.json()["items"]}
    assert {"CarePoint Medical", "Other Biz"} <= admin_names


async def test_platform_user_creates_roles_and_members(
    client: AsyncClient, admin_headers: dict
):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]
    headers = ctx["pu_headers"]

    doctor = await create_role(
        client, headers, business_id=biz_id, name="Doctor", color="#6b7cff"
    )
    patient = await create_role(
        client, headers, business_id=biz_id, name="Patient", is_default=True
    )
    assert doctor["slug"] == "doctor"
    assert patient["is_default"] is True

    # Create a member by inlining a brand-new user (onboarding flow).
    member = await create_member(
        client,
        headers,
        business_id=biz_id,
        role_id=patient["id"],
        email="meena@gmail.com",
        password="patientpass1",
        first_name="Meena",
        last_name="Reddy",
    )
    assert member["role_id"] == patient["id"]

    # The new member can log in and is scoped to their business.
    member_tokens = await login(client, "meena@gmail.com", "patientpass1")
    member_headers = {"Authorization": f"Bearer {member_tokens['access_token']}"}

    visible = await client.get(f"{API}/businesses", headers=member_headers)
    assert {b["id"] for b in visible.json()["items"]} == {biz_id}

    # Member detail listing includes the embedded user.
    listing = await client.get(
        f"{API}/businesses/{biz_id}/members", headers=headers
    )
    assert listing.status_code == 200
    first = listing.json()["items"][0]
    assert first["user"]["email"] == "meena@gmail.com"


async def test_duplicate_role_slug_conflicts(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]
    await create_role(client, ctx["pu_headers"], business_id=biz_id, name="Nurse")
    resp = await client.post(
        f"{API}/businesses/{biz_id}/roles",
        json={"name": "Nurse"},
        headers=ctx["pu_headers"],
    )
    assert resp.status_code == 409


async def test_cannot_delete_role_in_use(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]
    role = await create_role(client, ctx["pu_headers"], business_id=biz_id, name="Staff")
    await create_member(
        client,
        ctx["pu_headers"],
        business_id=biz_id,
        role_id=role["id"],
        email="staff@example.com",
        password="staffpass12",
    )
    resp = await client.delete(
        f"{API}/businesses/{biz_id}/roles/{role['id']}", headers=ctx["pu_headers"]
    )
    assert resp.status_code == 409


async def test_member_role_must_belong_to_business(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]

    # A role created in a different business.
    other = await client.post(
        f"{API}/businesses", json={"name": "Second Biz"}, headers=admin_headers
    )
    other_id = other.json()["id"]
    foreign_role = await create_role(
        client, admin_headers, business_id=other_id, name="Outsider"
    )

    resp = await client.post(
        f"{API}/businesses/{biz_id}/members",
        json={
            "role_id": foreign_role["id"],
            "email": "x@example.com",
            "password": "password123",
        },
        headers=ctx["pu_headers"],
    )
    assert resp.status_code == 422


async def test_audit_log_records_actions(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]

    resp = await client.get(
        f"{API}/businesses/{biz_id}/audit-logs", headers=ctx["pu_headers"]
    )
    assert resp.status_code == 200
    actions = {row["action"] for row in resp.json()["items"]}
    assert "business.create" in actions
