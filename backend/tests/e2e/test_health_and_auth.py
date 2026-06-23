from __future__ import annotations

from httpx import AsyncClient

from tests.conftest import (
    API,
    SUPER_ADMIN_EMAIL,
    SUPER_ADMIN_PASSWORD,
    auth_header,
)


async def test_health(client: AsyncClient):
    resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


async def test_super_admin_can_login(client: AsyncClient):
    resp = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["access_token"]
    assert body["refresh_token"]
    assert body["token_type"] == "bearer"
    assert body["expires_in"] > 0


async def test_login_wrong_password_is_401(client: AsyncClient):
    resp = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": "wrong"},
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "authentication_failed"


async def test_login_unknown_user_is_401(client: AsyncClient):
    resp = await client.post(
        f"{API}/auth/login",
        json={"email": "nobody@example.com", "password": "whatever12"},
    )
    assert resp.status_code == 401


async def test_me_requires_token(client: AsyncClient):
    resp = await client.get(f"{API}/auth/me")
    assert resp.status_code == 401


async def test_me_returns_current_user(client: AsyncClient, admin_headers: dict):
    resp = await client.get(f"{API}/auth/me", headers=admin_headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["email"] == SUPER_ADMIN_EMAIL
    assert body["platform_role"] == "super_admin"


async def test_invalid_token_rejected(client: AsyncClient):
    resp = await client.get(f"{API}/auth/me", headers=auth_header("not-a-jwt"))
    assert resp.status_code == 401


async def test_refresh_rotates_and_old_token_is_invalid(
    client: AsyncClient,
):
    login = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
    )
    first = login.json()

    refreshed = await client.post(
        f"{API}/auth/refresh", json={"refresh_token": first["refresh_token"]}
    )
    assert refreshed.status_code == 200, refreshed.text
    second = refreshed.json()
    assert second["refresh_token"] != first["refresh_token"]

    # The old (rotated) refresh token must no longer work.
    reused = await client.post(
        f"{API}/auth/refresh", json={"refresh_token": first["refresh_token"]}
    )
    assert reused.status_code == 401


async def test_logout_revokes_refresh_token(client: AsyncClient):
    login = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
    )
    tokens = login.json()

    out = await client.post(f"{API}/auth/logout", json={"refresh_token": tokens["refresh_token"]})
    assert out.status_code == 200

    after = await client.post(
        f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert after.status_code == 401


async def test_change_password_revokes_sessions(client: AsyncClient, admin_headers: dict):
    login = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": SUPER_ADMIN_PASSWORD},
    )
    tokens = login.json()

    changed = await client.post(
        f"{API}/auth/change-password",
        json={"current_password": SUPER_ADMIN_PASSWORD, "new_password": "BrandNewPass123"},
        headers=auth_header(tokens["access_token"]),
    )
    assert changed.status_code == 200

    # Old refresh token is revoked.
    old = await client.post(
        f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert old.status_code == 401

    # New password works.
    relogin = await client.post(
        f"{API}/auth/login",
        json={"email": SUPER_ADMIN_EMAIL, "password": "BrandNewPass123"},
    )
    assert relogin.status_code == 200
