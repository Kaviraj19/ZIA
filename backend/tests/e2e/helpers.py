"""Reusable API flows for E2E tests."""
from __future__ import annotations

from httpx import AsyncClient

from tests.conftest import API, auth_header


async def login(client: AsyncClient, email: str, password: str) -> dict:
    resp = await client.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


async def create_platform_user(
    client: AsyncClient, admin_headers: dict, *, email: str, password: str, **extra
) -> dict:
    body = {"email": email, "password": password, "platform_role": "platform_user", **extra}
    resp = await client.post(f"{API}/users", json=body, headers=admin_headers)
    assert resp.status_code == 201, resp.text
    return resp.json()


async def register_business(
    client: AsyncClient, admin_headers: dict, *, name: str, **extra
) -> dict:
    resp = await client.post(
        f"{API}/businesses", json={"name": name, **extra}, headers=admin_headers
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def assign_platform_user(
    client: AsyncClient,
    admin_headers: dict,
    *,
    business_id: str,
    user_id: str,
    **caps,
) -> dict:
    body = {"user_id": user_id, **caps}
    resp = await client.post(
        f"{API}/businesses/{business_id}/platform-users", json=body, headers=admin_headers
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def create_role(
    client: AsyncClient, headers: dict, *, business_id: str, name: str, **extra
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/roles",
        json={"name": name, **extra},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def create_member(
    client: AsyncClient, headers: dict, *, business_id: str, role_id: str, **extra
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/members",
        json={"role_id": role_id, **extra},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def create_form(
    client: AsyncClient, headers: dict, *, business_id: str, name: str, **extra
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/forms",
        json={"name": name, **extra},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def add_field(
    client: AsyncClient,
    headers: dict,
    *,
    business_id: str,
    form_id: str,
    label: str,
    field_type: str,
    **extra,
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/forms/{form_id}/fields",
        json={"label": label, "field_type": field_type, **extra},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def add_validation(
    client: AsyncClient,
    headers: dict,
    *,
    business_id: str,
    form_id: str,
    field_id: str,
    validation_type: str,
    error_message: str,
    validation_value: str | None = None,
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/forms/{form_id}/fields/{field_id}/validations",
        json={
            "validation_type": validation_type,
            "validation_value": validation_value,
            "error_message": error_message,
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def publish_form(
    client: AsyncClient, headers: dict, *, business_id: str, form_id: str, changelog: str | None = None
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/forms/{form_id}/publish",
        json={"changelog": changelog},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def upsert_access_rule(
    client: AsyncClient, headers: dict, *, business_id: str, form_id: str, role_id: str, **caps
) -> dict:
    resp = await client.put(
        f"{API}/businesses/{business_id}/forms/{form_id}/access-rules",
        json={"role_id": role_id, **caps},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


async def create_dashboard(
    client: AsyncClient,
    headers: dict,
    *,
    business_id: str,
    name: str,
    **extra,
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/dashboards",
        json={"name": name, **extra},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def add_widget(
    client: AsyncClient,
    headers: dict,
    *,
    business_id: str,
    dashboard_id: str,
    widget_type: str,
    **extra,
) -> dict:
    resp = await client.post(
        f"{API}/businesses/{business_id}/dashboards/{dashboard_id}/widgets",
        json={"widget_type": widget_type, **extra},
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def bootstrap_business_with_platform_user(
    client: AsyncClient, admin_headers: dict
) -> dict:
    """Admin path: create a platform user, a business, and assign one to the other.

    Returns a dict of useful ids/headers for the calling test.
    """
    pu = await create_platform_user(
        client,
        admin_headers,
        email="priya@carepoint.com",
        password="securepass123",
        first_name="Priya",
        last_name="Sharma",
    )
    business = await register_business(
        client, admin_headers, name="CarePoint Medical", industry="Healthcare"
    )
    await assign_platform_user(
        client,
        admin_headers,
        business_id=business["id"],
        user_id=pu["id"],
        can_manage_members=True,
        can_view_analytics=True,
    )
    pu_tokens = await login(client, "priya@carepoint.com", "securepass123")
    return {
        "platform_user": pu,
        "business": business,
        "pu_headers": auth_header(pu_tokens["access_token"]),
    }
