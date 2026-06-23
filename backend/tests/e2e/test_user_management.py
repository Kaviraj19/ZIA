from __future__ import annotations

from httpx import AsyncClient

from tests.conftest import API, auth_header
from tests.e2e.helpers import create_platform_user, login


async def test_admin_creates_platform_user(client: AsyncClient, admin_headers: dict):
    user = await create_platform_user(
        client, admin_headers, email="pu@example.com", password="password123"
    )
    assert user["platform_role"] == "platform_user"
    assert user["email"] == "pu@example.com"


async def test_duplicate_email_conflicts(client: AsyncClient, admin_headers: dict):
    await create_platform_user(client, admin_headers, email="dup@example.com", password="password123")
    resp = await client.post(
        f"{API}/users",
        json={"email": "dup@example.com", "password": "password123"},
        headers=admin_headers,
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "conflict"


async def test_non_admin_cannot_create_users(client: AsyncClient, admin_headers: dict):
    await create_platform_user(client, admin_headers, email="pu2@example.com", password="password123")
    tokens = await login(client, "pu2@example.com", "password123")
    resp = await client.post(
        f"{API}/users",
        json={"email": "x@example.com", "password": "password123"},
        headers=auth_header(tokens["access_token"]),
    )
    assert resp.status_code == 403


async def test_admin_lists_users(client: AsyncClient, admin_headers: dict):
    await create_platform_user(client, admin_headers, email="a@example.com", password="password123")
    await create_platform_user(client, admin_headers, email="b@example.com", password="password123")
    resp = await client.get(f"{API}/users", headers=admin_headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] >= 3  # 2 + super admin
    emails = {u["email"] for u in body["items"]}
    assert {"a@example.com", "b@example.com"} <= emails


async def test_user_can_update_own_profile_but_not_activation(
    client: AsyncClient, admin_headers: dict
):
    user = await create_platform_user(
        client, admin_headers, email="self@example.com", password="password123"
    )
    tokens = await login(client, "self@example.com", "password123")
    headers = auth_header(tokens["access_token"])

    ok = await client.patch(
        f"{API}/users/{user['id']}", json={"first_name": "Updated"}, headers=headers
    )
    assert ok.status_code == 200
    assert ok.json()["first_name"] == "Updated"

    denied = await client.patch(
        f"{API}/users/{user['id']}", json={"is_active": False}, headers=headers
    )
    assert denied.status_code == 403


async def test_user_cannot_view_other_profile(client: AsyncClient, admin_headers: dict):
    a = await create_platform_user(client, admin_headers, email="aa@example.com", password="password123")
    await create_platform_user(client, admin_headers, email="bb@example.com", password="password123")
    tokens = await login(client, "bb@example.com", "password123")
    resp = await client.get(
        f"{API}/users/{a['id']}", headers=auth_header(tokens["access_token"])
    )
    assert resp.status_code == 403


async def test_admin_soft_deletes_user_and_login_blocked(
    client: AsyncClient, admin_headers: dict
):
    user = await create_platform_user(
        client, admin_headers, email="gone@example.com", password="password123"
    )
    resp = await client.delete(f"{API}/users/{user['id']}", headers=admin_headers)
    assert resp.status_code == 204

    blocked = await client.post(
        f"{API}/auth/login", json={"email": "gone@example.com", "password": "password123"}
    )
    assert blocked.status_code == 401


async def test_admin_cannot_delete_self(client: AsyncClient, admin_headers: dict):
    me = await client.get(f"{API}/auth/me", headers=admin_headers)
    my_id = me.json()["id"]
    resp = await client.delete(f"{API}/users/{my_id}", headers=admin_headers)
    assert resp.status_code == 403
