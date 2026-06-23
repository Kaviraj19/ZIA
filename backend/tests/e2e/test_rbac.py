"""Focused negative-path RBAC tests across the three authority tiers."""
from __future__ import annotations

from httpx import AsyncClient

from tests.conftest import API, auth_header
from tests.e2e.helpers import (
    assign_platform_user,
    bootstrap_business_with_platform_user,
    create_member,
    create_platform_user,
    create_role,
    login,
    register_business,
)


async def test_platform_user_cannot_touch_unassigned_business(
    client: AsyncClient, admin_headers: dict
):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    other = await register_business(client, admin_headers, name="Unrelated Co")

    # Reading an unassigned business → 403.
    read = await client.get(
        f"{API}/businesses/{other['id']}", headers=ctx["pu_headers"]
    )
    assert read.status_code == 403

    # Creating a role in an unassigned business → 403.
    role = await client.post(
        f"{API}/businesses/{other['id']}/roles",
        json={"name": "Ghost"},
        headers=ctx["pu_headers"],
    )
    assert role.status_code == 403


async def test_capability_flag_is_enforced(client: AsyncClient, admin_headers: dict):
    """A platform user assigned WITHOUT can_manage_members can view but not manage."""
    pu = await create_platform_user(
        client, admin_headers, email="viewer@example.com", password="password123"
    )
    business = await register_business(client, admin_headers, name="ReadOnly Biz")
    await assign_platform_user(
        client,
        admin_headers,
        business_id=business["id"],
        user_id=pu["id"],
        can_manage_members=False,
        can_view_analytics=True,
    )
    tokens = await login(client, "viewer@example.com", "password123")
    headers = auth_header(tokens["access_token"])

    # Can view roles...
    view = await client.get(f"{API}/businesses/{business['id']}/roles", headers=headers)
    assert view.status_code == 200

    # ...but cannot create one (missing can_manage_members).
    create = await client.post(
        f"{API}/businesses/{business['id']}/roles",
        json={"name": "Manager"},
        headers=headers,
    )
    assert create.status_code == 403


async def test_business_member_cannot_manage(client: AsyncClient, admin_headers: dict):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]
    role = await create_role(client, ctx["pu_headers"], business_id=biz_id, name="Patient")
    await create_member(
        client,
        ctx["pu_headers"],
        business_id=biz_id,
        role_id=role["id"],
        email="member@example.com",
        password="password123",
    )
    tokens = await login(client, "member@example.com", "password123")
    member_headers = auth_header(tokens["access_token"])

    # Members can view their business...
    view = await client.get(f"{API}/businesses/{biz_id}", headers=member_headers)
    assert view.status_code == 200

    # ...but cannot create roles or members.
    role_attempt = await client.post(
        f"{API}/businesses/{biz_id}/roles",
        json={"name": "SelfPromote"},
        headers=member_headers,
    )
    assert role_attempt.status_code == 403


async def test_only_super_admin_assigns_platform_users(
    client: AsyncClient, admin_headers: dict
):
    ctx = await bootstrap_business_with_platform_user(client, admin_headers)
    biz_id = ctx["business"]["id"]
    other_pu = await create_platform_user(
        client, admin_headers, email="other@example.com", password="password123"
    )
    resp = await client.post(
        f"{API}/businesses/{biz_id}/platform-users",
        json={"user_id": other_pu["id"]},
        headers=ctx["pu_headers"],  # platform user, not super admin
    )
    assert resp.status_code == 403


async def test_cannot_assign_non_platform_user(client: AsyncClient, admin_headers: dict):
    """Only platform_user accounts may be assigned to manage a business."""
    business = await register_business(client, admin_headers, name="Biz X")
    me = await client.get(f"{API}/auth/me", headers=admin_headers)
    super_admin_id = me.json()["id"]
    resp = await client.post(
        f"{API}/businesses/{business['id']}/platform-users",
        json={"user_id": super_admin_id},
        headers=admin_headers,
    )
    assert resp.status_code == 422
