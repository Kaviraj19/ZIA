# ZIA Platform — Backend (Phases 1–3)

FastAPI backend for the ZIA multi-tenant business-automation platform.

- **Phase 1 — Identity & RBAC:** authentication, users, businesses (with
  per-business Postgres schema provisioning), fully dynamic roles, business
  members, platform-user assignments, audit logging and notifications.
- **Phase 2 — Dynamic Form Builder:** form definitions → fields → validation
  rules → publish (immutable version snapshots + typed `frm_*` submission tables)
  → per-role access rules → **server-validated submission capture** (dual-write to
  `raw_submissions` + the typed table, plus event/notification/audit).
- **Phase 3 — Dynamic Dashboard Builder:** role-scoped dashboards with widgets
  (stat cards, bar/line/pie charts, tables, recent-submissions, shortcuts) and a
  **live query engine** that aggregates form-submission and event data per
  business schema.

All with role-based access control and an end-to-end test suite (61 tests).

> Phase 4 (review/approve lifecycle, currently deferred) builds on this without
> changing the foundation. The relevant tables already exist in
> [`../schema.sql`](../schema.sql).

---

## Architecture

Feature-oriented, layered, async throughout:

```
app/
├── main.py                # app factory + lifespan (init DB, seed super admin)
├── core/                  # cross-cutting concerns
│   ├── config.py          #   settings (pydantic-settings / .env)
│   ├── database.py        #   async engine/session, bootstrap (extensions, enums, tables)
│   ├── security.py        #   bcrypt hashing, JWT access tokens, opaque refresh tokens
│   ├── enums.py           #   domain enums mirroring the SQL ENUM types
│   ├── access.py          #   business-scoped authorization (the 3 authority tiers)
│   ├── audit.py           #   append-only audit helper
│   ├── exceptions.py      #   typed errors + consistent JSON error shape
│   └── seed.py            #   idempotent super-admin seeding
├── models/                # SQLAlchemy 2.0 ORM (public schema)
├── schemas/               # Pydantic v2 request/response contracts
├── services/              # business logic (one module per aggregate)
│   ├── provisioning.py    #   raw-SQL per-business schema + typed table DDL
│   ├── publish_service.py #   version snapshot + frm_* table create/extend
│   ├── submission_validator.py  # enforce snapshot rules + coerce values
│   └── submission_service.py    # validated dual-write capture
└── api/
    ├── deps.py            # DB session, current-user, role guards
    ├── router.py          # aggregates all v1 routers
    └── v1/                # thin HTTP layer, one module per resource
```

**Layering rule:** `api → services → models`. Routers never touch the ORM
directly; services hold the logic and emit audit records; `core/access.py`
centralizes authorization so every endpoint enforces it the same way.

### Authorization model (three tiers)

| Tier | Source | Scope |
|---|---|---|
| `super_admin` | `users.platform_role` | Everything, all businesses |
| platform user | `platform_user_businesses` (capability flags) | Assigned businesses, gated per capability |
| business member | `business_members` → dynamic `business_roles` | Own business; read visibility in Phase 1 |

Management actions are gated by capability flags (e.g. `can_manage_members`,
`can_view_analytics`). Roles are **fully dynamic per business** — there is no
platform-wide role enum.

### Multi-tenancy

`public.*` holds platform-level data. Registering a business creates a dedicated
Postgres schema (`biz_<hex>`) and bootstraps `raw_submissions` + `events` inside
it (ready for Phase 2). Schema names are generated and validated against a strict
allowlist before any DDL — never user-supplied.

---

## Running locally

### Option A — Docker Compose (Postgres + API)

```bash
docker compose up --build
# API:   http://localhost:8000
# Docs:  http://localhost:8000/docs
```

### Option B — local Python against your own Postgres

```bash
python -m venv .venv && source .venv/Scripts/activate   # Windows Git Bash
pip install -r requirements.txt
cp .env.example .env                                     # then edit DATABASE_URL, SECRET_KEY
uvicorn app.main:app --reload
```

On boot the app creates extensions/enums/tables and seeds the super admin from
`SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`.

---

## API surface (v1, prefix `/api/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, `POST /auth/change-password` |
| Users | `POST/GET /users`, `GET/PATCH/DELETE /users/{id}` |
| Businesses | `POST/GET /businesses`, `GET/PATCH/DELETE /businesses/{id}` |
| Platform assignments | `POST/GET /businesses/{id}/platform-users`, `PATCH/DELETE …/{user_id}` |
| Roles (dynamic) | `POST/GET /businesses/{id}/roles`, `GET/PATCH/DELETE …/{role_id}` |
| Members | `POST/GET /businesses/{id}/members`, `GET/PATCH/DELETE …/{member_id}` |
| Notifications | `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all` |
| Audit | `GET /businesses/{id}/audit-logs`, `GET /audit-logs` |
| **Forms** | `POST/GET …/forms`, `GET/PATCH/DELETE …/forms/{id}`, `POST …/forms/{id}/publish`, `GET …/forms/{id}/versions` |
| **Fields** | `POST/GET …/forms/{id}/fields`, `GET/PATCH/DELETE …/fields/{fid}` |
| **Validations** | `POST/GET …/fields/{fid}/validations`, `DELETE …/validations/{vid}` |
| **Access rules** | `PUT/GET …/forms/{id}/access-rules`, `DELETE …/access-rules/{role_id}` |
| **Submissions** | `POST/GET …/forms/{id}/submissions`, `GET …/submissions/{sid}` |
| **Dashboards** | `POST/GET …/dashboards`, `GET/PATCH/DELETE …/dashboards/{id}` |
| **Widgets** | `POST/GET …/dashboards/{id}/widgets`, `GET/PATCH/DELETE …/widgets/{wid}`, `GET …/widgets/{wid}/data` |

### Phase 2 design notes

- **Publishing** freezes an immutable `form_versions.schema_snapshot` (fields +
  validation rules) and creates/extends the per-business typed table
  `frm_<slug>`. Re-publishing after adding fields bumps the version and `ALTER …
  ADD COLUMN` (additive only) — historical submissions keep their version.
- **Submissions are validated server-side** against the active snapshot
  (required / type coercion / regex / min / max / minLength / maxLength / option
  membership / unknown-key rejection), then dual-written to `raw_submissions`
  (JSONB) and the typed table, with an `events` row, an owner notification, and
  an audit entry.
- **Form access** = platform tiers (super admin / assigned platform user → full)
  + per-(form, role) `form_access_rules` for business members
  (`can_submit` / `can_view_own` / `can_view_all` / `can_export`).
- **Deferred:** anonymous public submissions (flag stored), submission
  review/approve lifecycle (Phase 4).

### Phase 3 design notes

- **Dashboards** are scoped per business; `target_role_id` controls visibility.
  Managers (super admin / assigned platform user with `can_manage_dashboards`)
  see all; a business member sees only dashboards targeting their role or global
  ones (`target_role_id IS NULL`).
- **Widgets** carry a `data_source_type` (`form_submissions` | `business_events`)
  and a JSON `data_source_config`. `GET …/widgets/{wid}/data` runs the **live
  query engine** ([`widget_query.py`](app/services/widget_query.py)), which emits
  only parameterised `SELECT`s against the business schema:
  - `stat_card` → scalar `count` / `sum` / `avg` / `min` / `max`
  - `bar_chart` / `line_chart` → `date_trunc` day/week/month buckets
  - `pie_chart` → group-by a whitelisted column
  - `table` / `recent_submissions` → selected columns, whitelisted sort, capped limit
  - `business_events` → event-type filter + time bucketing
  - `form_shortcut` / `custom_html` → return config as-is (no query)
- **SQL-injection safety:** every identifier (column, sort, table, schema) is
  validated against a strict allowlist/regex; no raw `custom_sql` path exists.

Interactive docs at `/docs`. Errors use a consistent shape:
`{"error": {"code": "...", "message": "...", "details": ...}}`.

---

## Testing

End-to-end tests run against a throwaway Postgres via **testcontainers**
(Docker must be running). They exercise the real HTTP stack with `httpx.AsyncClient`.

```bash
pip install -r requirements-dev.txt
pytest                 # spins up postgres:16-alpine automatically
pytest -k rbac -v      # just the RBAC suite
```

Coverage includes the full CarePoint onboarding flow, token rotation/logout,
capability enforcement, business isolation, and dynamic-role lifecycle.

---

## Deliberate Phase-1 scope notes

- **Row-Level Security** (`schema.sql`) is defined but authorization is enforced
  in the application layer here; enabling RLS is a hardening step that requires
  injecting `app.current_user_id` per transaction.
- **`audit_logs` partitioning** is an infrastructure concern; the ORM models an
  identical column layout as a plain table. Partition DDL lives in `schema.sql`.
- **Alembic** is not yet wired; tables are created from ORM metadata + bootstrap
  SQL. Adding Alembic is the recommended next step before production.
