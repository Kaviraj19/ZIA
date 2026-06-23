# ZIA Backend — Complete Documentation

> Multi-tenant business-automation platform. FastAPI + SQLAlchemy 2.0 (async) +
> PostgreSQL (asyncpg). Phases 1–3 implemented, 61 E2E tests passing.

---

## Table of contents

1. [The big picture](#1-the-big-picture)
2. [What is implemented (by phase)](#2-what-is-implemented-by-phase)
3. [The core user flow, end to end](#3-the-core-user-flow-end-to-end)
4. [How data is inserted — table by table](#4-how-data-is-inserted--table-by-table)
5. [Multi-tenancy & the per-business schema](#5-multi-tenancy--the-per-business-schema)
6. [Authorization model](#6-authorization-model)
7. [Full API reference](#7-full-api-reference)
8. [Project layout](#8-project-layout)
9. [Running & testing](#9-running--testing)

---

## 1. The big picture

ZIA lets a **platform operator** onboard many **businesses**. Each business gets
an isolated Postgres schema, defines its own **roles**, invites **members**,
builds **forms**, collects **submissions**, and visualizes them on **dashboards**.

```
Platform (public schema)                 Per-business (biz_<hex> schema)
┌───────────────────────────┐            ┌────────────────────────────┐
│ users                     │            │ raw_submissions  (JSONB)   │
│ businesses ───────────────┼───────────▶│ frm_<slug>       (typed)   │
│ business_roles            │            │ events           (analytics)│
│ business_members          │            └────────────────────────────┘
│ platform_user_businesses  │
│ form_definitions          │   Registering a business provisions its
│ form_versions             │   own schema. Publishing a form creates a
│ form_fields               │   typed table inside that schema.
│ form_field_validations    │
│ form_access_rules         │
│ dashboards / widgets      │
│ audit_logs / notifications│
└───────────────────────────┘
```

**Key idea:** platform-level *definitions* live in `public.*`; business-level
*data* (the actual submissions) lives in each business's private schema. This is
what makes the system genuinely multi-tenant rather than one big shared table.

---

## 2. What is implemented (by phase)

### Phase 1 — Identity & RBAC
| Capability | Detail |
|---|---|
| **Auth** | Login → JWT access token + opaque refresh token; refresh with rotation; logout (revokes session); change-password (revokes all sessions) |
| **Users** | Super-admin seeded from env; platform-user CRUD; soft delete |
| **Businesses** | Register (auto-provisions a private schema), list/get/update, soft delete |
| **Roles** | Fully **dynamic per business** — no hard-coded role enum |
| **Members** | Attach a user to a business with a role + optional permission overrides |
| **Platform assignments** | Grant a platform user scoped access to a business via capability flags |
| **Audit logs** | Every state change appends an immutable row |
| **Notifications** | In-app notifications (email/sms/push channels modeled, not yet sent) |

### Phase 2 — Dynamic Form Builder
| Capability | Detail |
|---|---|
| **Forms** | CRUD with draft → published lifecycle |
| **Fields** | 22 field types; auto-derived `field_key`; reserved-word protection |
| **Validations** | regex / min / max / minLength / maxLength, checked at definition time |
| **Publish** | Freezes an **immutable version snapshot** + creates/extends the typed `frm_*` table |
| **Versioning** | Re-publish after adding fields → new version + additive `ALTER TABLE` |
| **Access rules** | Per-(form, role): `can_submit` / `can_view_own` / `can_view_all` / `can_export` |
| **Submissions** | Server-validated against the snapshot; **dual-write** to JSONB + typed table |

### Phase 3 — Dynamic Dashboard Builder
| Capability | Detail |
|---|---|
| **Dashboards** | CRUD, role-scoped visibility (`target_role_id`) |
| **Widgets** | 10 types (stat_card, bar/line/pie, table, recent_submissions, shortcuts, …) |
| **Live data** | `GET …/widgets/{id}/data` runs a safe, parameterised query against the business schema |

### Deferred (not built)
- **Phase 4** — submission review/approve lifecycle (the `submitted → approved`
  columns already exist on `raw_submissions`, unused for now).
- Anonymous public submissions, workflow automation, Row-Level Security, Alembic.

---

## 3. The core user flow, end to end

This is the full happy path, from empty database to a populated dashboard.

```
STEP 1 — Platform boots
  App starts → seeds super admin (admin@zia.io) into public.users.

STEP 2 — Super admin creates a platform user (the business operator)
  POST /users  → INSERT public.users (platform_role = platform_user)

STEP 3 — Super admin registers a business
  POST /businesses
    → INSERT public.businesses (allocates schema_name = biz_<hex>)
    → CREATE SCHEMA biz_<hex>
    → CREATE TABLE biz_<hex>.raw_submissions, biz_<hex>.events
    → INSERT public.audit_logs

STEP 4 — Super admin assigns the platform user to the business
  POST /businesses/{id}/platform-users
    → INSERT public.platform_user_businesses (with capability flags)

STEP 5 — Platform user defines roles for the business
  POST /businesses/{id}/roles        (e.g. "Doctor", "Patient")
    → INSERT public.business_roles

STEP 6 — Platform user builds a form
  POST   …/forms                     → INSERT public.form_definitions (status=draft)
  POST   …/forms/{id}/fields         → INSERT public.form_fields (×N)
  POST   …/fields/{id}/validations   → INSERT public.form_field_validations

STEP 7 — Platform user publishes the form
  POST …/forms/{id}/publish
    → INSERT public.form_versions (immutable schema_snapshot, is_active=true)
    → CREATE TABLE biz_<hex>.frm_<slug> (typed columns from the snapshot)
    → UPDATE public.form_definitions (status=published, current_version=N)

STEP 8 — Platform user grants submit/view rights to roles
  PUT …/forms/{id}/access-rules
    → UPSERT public.form_access_rules (e.g. Patient can_submit, Doctor can_view_all)

STEP 9 — A member submits the form
  POST …/forms/{id}/submissions
    → validate against the active snapshot
    → INSERT biz_<hex>.raw_submissions   (full JSONB payload)
    → INSERT biz_<hex>.frm_<slug>        (typed, queryable row)
    → INSERT biz_<hex>.events            (event_type='form.submitted')
    → INSERT public.notifications        (to the form owner)
    → INSERT public.audit_logs

STEP 10 — Platform user builds a dashboard
  POST …/dashboards                  → INSERT public.dashboards
  POST …/dashboards/{id}/widgets     → INSERT public.dashboard_widgets

STEP 11 — Dashboard renders live data
  GET …/widgets/{id}/data
    → SELECT … FROM biz_<hex>.frm_<slug>  (aggregated per widget config)
    → returns JSON the frontend charts
```

---

## 4. How data is inserted — table by table

### `public.users`
- **When:** super-admin seeding on boot; `POST /users`.
- **What:** email (lowercased), bcrypt `password_hash`, `platform_role`.
- **Notes:** never hard-deleted — `deleted_at` set instead. Login spends a dummy
  hash when the user is absent to blunt timing enumeration.

### `public.user_sessions`
- **When:** every successful `login`.
- **What:** `refresh_token_hash` (the raw token is returned once, never stored),
  `ip_address`, `device_info`, `expires_at`.
- **Lifecycle:** `refresh` rotates the hash; `logout` and `change-password` set
  `revoked_at`.

### `public.businesses`
- **When:** `POST /businesses`.
- **What:** generated `business_code`, unique `slug`, generated `schema_name`
  (`biz_<hex>`). After the row is flushed, the private schema is provisioned in
  the **same transaction**.

### `public.business_roles`
- **When:** `POST /businesses/{id}/roles`.
- **What:** `name`, `slug`, `permissions` (JSONB map), `color`, `is_default`.
  Roles are arbitrary per business — there is no platform role enum.

### `public.business_members`
- **When:** `POST /businesses/{id}/members`.
- **What:** links a `user_id` to a `business_id` with a `role_id` and optional
  per-member `permissions` overrides. If the email doesn't exist yet, the member
  flow creates the user first.

### `public.platform_user_businesses`
- **When:** `POST /businesses/{id}/platform-users`.
- **What:** the assignment row carrying capability booleans
  (`can_manage_members`, `can_manage_forms`, `can_manage_dashboards`, …).
  This is what elevates a platform user to "manager" of a specific business.

### `public.form_definitions`
- **When:** `POST …/forms` (status `draft`).
- **Mutated by:** `publish` sets `status=published`, `current_version`, and — on
  the **first** publish only — the immutable `submission_table_name` (`frm_<slug>`).

### `public.form_fields` / `public.form_field_validations`
- **When:** field/validation CRUD while the form is editable.
- **What:** `field_key` (auto-derived from label, snake_case, reserved-word
  checked — becomes the SQL column name), `field_type`, `options`, ordering;
  validations carry `validation_type` + `validation_value` + `error_message`.

### `public.form_versions`
- **When:** every `publish`.
- **What:** `schema_snapshot` — a **frozen JSONB copy** of all fields +
  validations at that moment. Old submissions always validate/read against the
  version they were created under. Publishing deactivates prior versions
  (`is_active=false`) and activates the new one.

### `public.form_access_rules`
- **When:** `PUT …/forms/{id}/access-rules` (upsert).
- **What:** one row per (form, role) with the four boolean grants. Absence of a
  rule = no access for that role.

### `public.dashboards` / `public.dashboard_widgets`
- **When:** dashboard/widget CRUD.
- **What:** dashboard carries `target_role_id` (NULL = visible to all roles);
  widget carries `widget_type`, `data_source_type`, and JSONB
  `data_source_config` / `chart_config` / `position`.

### `public.audit_logs`
- **When:** **every** create/update/delete and auth event, via `record_audit`.
- **What:** `user_id`, `action` (e.g. `form.publish`), `entity_type`,
  `entity_id`, `new_values`, IP, user-agent. Append-only.

### `public.notifications`
- **When:** events that should alert a user (e.g. a new submission notifies the
  form owner).
- **What:** `user_id`, `business_id`, `type`, `title`, `body`, `action_url`,
  `data`, channel flags.

### `biz_<hex>.raw_submissions` *(per-business)*
- **When:** step 1 of every submission.
- **What:** the **complete original payload** as JSONB (`submission_data`), plus
  `form_id`, `form_version`, `submitted_by`, `ip_address`, `user_agent`,
  `status` (defaults `submitted`). This is the immutable source of truth.

### `biz_<hex>.frm_<slug>` *(per-business, per-form)*
- **When:** step 2 of every submission.
- **What:** one **typed column per data field** (text/numeric/date/jsonb…), plus
  `raw_submission_id` (FK → raw_submissions), `submitted_by`, `status`. This is
  the queryable table dashboards read from.

### `biz_<hex>.events` *(per-business)*
- **When:** step 3 of every submission (`event_type='form.submitted'`), and
  available for any future analytics events.
- **What:** `event_type`, `user_id`, `entity_type`, `entity_id`, `metadata`.

---

## 5. Multi-tenancy & the per-business schema

- Registering a business allocates `schema_name = biz_<random hex>`. The name is
  **generated by the server and validated against a strict allowlist** before any
  DDL — it is never user-supplied, so it is not an injection vector.
- `provision_business_schema()` creates the schema and bootstraps
  `raw_submissions` + `events`.
- Publishing a form calls `ensure_submission_table()`, which:
  - `CREATE TABLE IF NOT EXISTS biz_<hex>.frm_<slug>` (base columns) on first publish, then
  - `ALTER TABLE … ADD COLUMN IF NOT EXISTS` for each data field — **additive
    only**. Existing columns are never dropped or retyped, so historical
    submissions stay intact across versions.
- Each DDL statement is executed separately (asyncpg forbids multiple commands in
  one prepared statement).

---

## 6. Authorization model

Three tiers, resolved in [`app/core/access.py`](app/core/access.py):

| Tier | Source | Scope |
|---|---|---|
| **super_admin** | `users.platform_role` | Everything, all businesses |
| **platform user** | `platform_user_businesses` (capability flags) | Only assigned businesses, gated per capability |
| **business member** | `business_members` → dynamic `business_roles` | Own business; form-level access via `form_access_rules` |

- **Management actions** (create form, build dashboard, …) require a **capability
  flag** — e.g. `Capability.manage_forms` → `can_manage_forms` on the assignment.
- **Form-level actions** for members go through `resolve_form_access()`, which
  combines the platform tiers with the per-(form, role) rules.
- **Dashboard visibility**: managers see all; a member sees only dashboards whose
  `target_role_id` matches their role or is `NULL` (global).
- **Submission read scoping**: `can_view_all` → all rows; `can_view_own` →
  `submitted_by = me`.

---

## 7. Full API reference

Base prefix: `/api/v1`. Interactive docs at `/docs`. Errors use a consistent
shape: `{"error": {"code": "...", "message": "...", "details": ...}}`.

### Auth
| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Email+password → access + refresh tokens |
| POST | `/auth/refresh` | Rotate refresh token → new token pair |
| POST | `/auth/logout` | Revoke the session |
| GET | `/auth/me` | Current user profile |
| POST | `/auth/change-password` | Change password (revokes all sessions) |

### Users (super admin)
`POST/GET /users` · `GET/PATCH/DELETE /users/{id}`

### Businesses
`POST/GET /businesses` · `GET/PATCH/DELETE /businesses/{id}`

### Platform assignments
`POST/GET /businesses/{id}/platform-users` · `PATCH/DELETE …/{user_id}`

### Roles (dynamic)
`POST/GET /businesses/{id}/roles` · `GET/PATCH/DELETE …/{role_id}`

### Members
`POST/GET /businesses/{id}/members` · `GET/PATCH/DELETE …/{member_id}`

### Forms
| Method | Path | Purpose |
|---|---|---|
| POST/GET | `…/forms` | Create / list forms |
| GET/PATCH/DELETE | `…/forms/{id}` | Read / update / soft-delete |
| POST | `…/forms/{id}/publish` | Freeze version + provision typed table |
| GET | `…/forms/{id}/versions` | List versions |

### Fields & validations
`POST/GET …/forms/{id}/fields` · `GET/PATCH/DELETE …/fields/{fid}`
`POST/GET …/fields/{fid}/validations` · `DELETE …/validations/{vid}`

### Access rules
`PUT/GET …/forms/{id}/access-rules` · `DELETE …/access-rules/{role_id}`

### Submissions
`POST/GET …/forms/{id}/submissions` · `GET …/submissions/{sid}`

### Dashboards & widgets
| Method | Path | Purpose |
|---|---|---|
| POST/GET | `…/dashboards` | Create / list dashboards |
| GET/PATCH/DELETE | `…/dashboards/{id}` | Read / update / delete |
| POST/GET | `…/dashboards/{id}/widgets` | Create / list widgets |
| GET/PATCH/DELETE | `…/widgets/{wid}` | Read / update / delete |
| GET | `…/widgets/{wid}/data` | **Run the live query** |

### Notifications & audit
`GET /notifications` · `POST /notifications/{id}/read` · `POST /notifications/read-all`
`GET /businesses/{id}/audit-logs` · `GET /audit-logs`

---

## 8. Project layout

```
app/
├── main.py                # app factory + lifespan (init DB, seed super admin)
├── core/
│   ├── config.py          # settings (pydantic-settings / .env)
│   ├── database.py        # async engine/session, bootstrap (extensions, enums, tables)
│   ├── security.py        # bcrypt, JWT access tokens, opaque refresh tokens
│   ├── enums.py           # domain enums mirroring the SQL ENUM types
│   ├── access.py          # the 3 authority tiers
│   ├── audit.py           # append-only audit helper
│   ├── exceptions.py      # typed errors + consistent JSON error shape
│   └── seed.py            # idempotent super-admin seeding
├── models/                # SQLAlchemy 2.0 ORM (public schema)
├── schemas/               # Pydantic v2 request/response contracts
├── services/              # business logic (one module per aggregate)
│   ├── provisioning.py    #   per-business schema + typed-table DDL
│   ├── publish_service.py #   version snapshot + frm_* create/extend
│   ├── submission_validator.py  # enforce snapshot rules + coerce values
│   ├── submission_service.py    # validated dual-write capture
│   ├── dashboard_service.py     # dashboard CRUD + role scoping
│   ├── widget_service.py        # widget CRUD
│   └── widget_query.py          # the live query engine (safe SELECTs)
└── api/
    ├── deps.py            # DB session, current-user, guards
    ├── router.py          # aggregates all v1 routers
    └── v1/                # thin HTTP layer, one module per resource
```

**Layering rule:** `api → services → models`. Routers never touch the ORM
directly; services hold logic and emit audit records; `core/access.py`
centralizes authorization.

---

## 9. Running & testing

### Run with Docker Compose (Postgres + API)
```bash
docker compose up --build
# API:  http://localhost:8000   ·   Docs: http://localhost:8000/docs
```

### Run locally against your own Postgres
```bash
python -m venv .venv && source .venv/Scripts/activate
pip install -r requirements.txt
cp .env.example .env            # set DATABASE_URL, SECRET_KEY
uvicorn app.main:app --reload
```

### Tests (require Docker — testcontainers spins up postgres:16-alpine)
```bash
pip install -r requirements-dev.txt
pytest                 # full suite (61 tests, all phases)
pytest tests/e2e/test_dashboards.py -v   # Phase 3 only
```

| Suite | Tests |
|---|---|
| `test_health_and_auth.py` | 10 |
| `test_user_management.py` | 8 |
| `test_business_flow.py` | 8 |
| `test_rbac.py` | 5 |
| `test_form_builder.py` | 7 |
| `test_submissions.py` | 6 |
| `test_dashboards.py` | 17 |
| **Total** | **61** |
