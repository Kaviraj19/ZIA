# ZIA — Automate Your Business Operations, Seamlessly

ZIA is a **multi-tenant business automation platform** that lets you digitise your business operations without writing a single line of code. Build custom forms, collect submissions, assign role-based dashboards, and manage every team member's access — all from one place.

---

## The Problem It Solves

Most small and medium businesses still run on WhatsApp messages, Excel sheets, and paper forms. ZIA replaces that chaos with a structured, role-aware digital workspace — one platform, many businesses, zero overlap.

---

## How It Works — A Real Business Scenario

Imagine you run **three businesses**: a clinic, a retail store, and a logistics company.

```mermaid
graph TD
    ZIA["ZIA Platform"]

    ZIA --> C["Clinic"]
    ZIA --> R["Retail Store"]
    ZIA --> L["Logistics Company"]

    C --> C1["Doctors — fill patient intake forms"]
    C --> C2["Receptionist — view appointments dashboard"]
    C --> C3["Owner — see analytics + all submissions"]

    R --> R1["Staff — log daily stock updates"]
    R --> R2["Manager — view sales dashboard"]
    R --> R3["Customer — check order status"]

    L --> L1["Driver — submit delivery reports"]
    L --> L2["Ops team — track live delivery dashboard"]

    style ZIA fill:#7c3aed,color:#fff
    style C fill:#2563eb,color:#fff
    style R fill:#059669,color:#fff
    style L fill:#f59e0b,color:#000
```

Each business is **isolated** — the clinic team never sees the retail store's data. Each role inside a business sees **only what they need**. Everything is configurable without touching code.

---

## Who Uses ZIA

```mermaid
graph LR
    SA["Super Admin\nZIA Operator"]
    PU["Platform User\nBusiness Manager"]
    BM["Business Member\nEnd User"]

    SA -->|"onboards + assigns"| PU
    PU -->|"creates + manages"| BM
    SA -->|"registers"| BIZ["Business"]
    PU -->|"builds forms + dashboards for"| BIZ
    BM -->|"fills forms + views dashboards in"| BIZ

    style SA fill:#7c3aed,color:#fff
    style PU fill:#2563eb,color:#fff
    style BM fill:#059669,color:#fff
    style BIZ fill:#f59e0b,color:#000
```

| Who | Role | What they do |
|---|---|---|
| **Super Admin** | ZIA operator | Registers businesses, creates platform users, sets capabilities |
| **Platform User** | Business manager | Builds forms, dashboards, manages members and roles inside a business |
| **Business Member** | End user (employee / customer) | Fills forms, views their dashboard, checks their own submissions |

---

## Why Businesses Should Use ZIA

### Without ZIA
```mermaid
flowchart LR
    E["Employee"] -->|"WhatsApp message"| M["Manager"]
    M -->|"manually types into"| XL["Excel Sheet"]
    XL -->|"emailed to"| O["Owner"]
    O -->|"no real-time view\ndata is always stale"| PAIN["Manual errors\nDelays\nNo audit trail"]

    style PAIN fill:#dc2626,color:#fff
```

### With ZIA
```mermaid
flowchart LR
    E["Employee"] -->|"fills digital form"| ZIA["ZIA Platform"]
    ZIA -->|"stores submission instantly"| DB["Database"]
    DB -->|"powers live dashboard"| O["Owner"]
    O -->|"sees real-time data"| WIN["Accurate data\nRole-scoped views\nFull audit trail"]

    style ZIA fill:#7c3aed,color:#fff
    style WIN fill:#059669,color:#fff
```

**Key benefits:**
- **No IT team needed** — forms and dashboards are built visually by the manager
- **Role-based access** — every team member sees only what they should
- **Audit trail** — every action is logged with who did it and when
- **Multi-business** — one platform login manages all your businesses
- **Real-time dashboards** — live data from form submissions, auto-refreshing widgets
- **Version-controlled forms** — publishing a new form version never breaks old submission data

---

## Core Concepts

### Forms
```mermaid
flowchart TD
    PM["Platform Manager\ncreates form"] --> FB["Form Builder\n22 field types"]
    FB --> PUB["Publish\ncreates immutable snapshot"]
    PUB --> ACCESS["Set access rules\nper role: submit / view own / view all"]
    ACCESS --> MEM["Business Member\nfills the form"]
    MEM --> SUB["Submission stored\nraw + typed table"]
    SUB --> DASH["Appears in\nDashboard widget"]

    style PM fill:#2563eb,color:#fff
    style PUB fill:#059669,color:#fff
    style DASH fill:#f59e0b,color:#000
```

### Roles & Access Rules
Every business has custom roles (e.g. Owner, Employee, Customer). Each role can be granted:

| Permission | What it allows |
|---|---|
| `can_submit` | Fill and submit the form |
| `can_view_own` | See only their own submissions |
| `can_view_all` | See all submissions from every member |

### Dashboards
```mermaid
flowchart LR
    MGR["Manager\nbuilds dashboard"] --> W1["Stat Card\ntotal submissions this month"]
    MGR --> W2["Bar Chart\nsubmissions by week"]
    MGR --> W3["Pie Chart\nstatus breakdown"]
    MGR --> W4["Table\nrecent submissions"]
    MGR --> W5["Form Shortcut\nquick-fill button"]

    W1 & W2 & W3 & W4 & W5 --> ROLE["Assign to a Role\nor all roles"]
    ROLE --> VIEW["Members see\nonly their role's dashboard"]

    style MGR fill:#2563eb,color:#fff
    style VIEW fill:#059669,color:#fff
```

Dashboards are **role-scoped** — the Owner's dashboard shows total sales, while the Employee's dashboard only shows their own task submissions.

---

## A Day in the Life — Clinic Example

```mermaid
sequenceDiagram
    participant O as Owner (Super Admin)
    participant M as Manager (Platform User)
    participant D as Doctor (Business Member)

    O->>ZIA: Register "City Clinic" as a business
    O->>ZIA: Create Manager account + assign to City Clinic
    M->>ZIA: Create "Doctor" and "Receptionist" roles
    M->>ZIA: Build "Patient Intake Form" (name, age, symptoms, doctor assigned)
    M->>ZIA: Publish form + set Doctor role: can_submit + can_view_own
    M->>ZIA: Build "Daily Summary Dashboard" visible to Owner role only
    D->>ZIA: Login → sees City Clinic workspace
    D->>ZIA: Opens Patient Intake Form → fills and submits
    ZIA->>DB: Stores submission instantly
    DB->>Dashboard: Live widget updates for Owner
```

---

## What Is Built So Far

### Backend (FastAPI + PostgreSQL)

```mermaid
graph TD
    BE["FastAPI Backend"]

    BE --> AUTH["Auth\nJWT access + opaque refresh tokens\nsingle-flight 401 refresh"]
    BE --> USERS["User Management\nCRUD + capability flags"]
    BE --> BIZ["Business Management\nMulti-tenant per-business schemas"]
    BE --> ROLES["Roles + Members\nRole CRUD + inline member creation"]
    BE --> FORMS["Form Builder\n22 field types + version snapshots"]
    BE --> VAL["Validation Engine\nregex, min/max, length, required, unique"]
    BE --> SUBS["Submissions\nDual-write: raw JSONB + typed frm_* table"]
    BE --> DASH["Dashboards + Widgets\n10 widget types + live query engine"]
    BE --> AUDIT["Audit Log\nEvery action logged with actor + timestamp"]
    BE --> NOTIF["Notifications\nPer-user notification feed"]

    style BE fill:#1e293b,color:#fff
```

**61 end-to-end tests passing** across auth, user management, business flow, RBAC, form builder, submissions, and dashboards.

### Frontend (Next.js 15 + TypeScript + Tailwind)

```mermaid
graph TD
    FE["Next.js Frontend"]

    FE --> F1["Auth\nLogin, session bootstrap, silent refresh"]
    FE --> F2["Super Admin Portal\nUsers, Businesses, Global Audit"]
    FE --> F3["Business Workspace\nOverview, Roles, Members, Notifications"]
    FE --> F4["Form Builder\n3-pane editor, 22 fields, publish, version history"]
    FE --> F5["Submissions\nFill form, field-level errors, view submissions"]
    FE --> F6["Dashboards\nWidget canvas, live data, auto-refresh"]

    style FE fill:#0f172a,color:#fff
```

### Tech Stack

| Layer | Technology |
|---|---|
| Backend | FastAPI, SQLAlchemy 2.0 async, asyncpg |
| Database | PostgreSQL (per-business schemas) |
| Auth | JWT access tokens + opaque refresh tokens |
| Frontend | Next.js 15 App Router, TypeScript strict |
| State | TanStack Query (server state) + Zustand (auth) |
| Styling | Tailwind CSS |
| Charts | Dependency-free SVG (no library) |
| Tests | pytest + httpx (61 E2E tests) |

---

## What's Coming Next

| Feature | Description |
|---|---|
| **Workflow / Automation Builder** | Visual builder to run scheduled queries (e.g. "alert owner when stock < 10"), generate reports, trigger notifications |
| **Export** | Download submissions as CSV / PDF |
| **Calendar & Map Widgets** | Calendar view for appointments, map view for delivery tracking |
| **Email / SMS Notifications** | Notify members when a form is assigned or a submission is reviewed |
| **Public Forms** | Share a form link publicly (no login required) for customer-facing use |

---

## Getting Started

### Prerequisites
- Docker Desktop (for PostgreSQL)
- Node.js 18+
- Python 3.11+

### Backend
```bash
cd backend
cp .env.example .env          # configure DB + secret key
docker compose up -d          # start PostgreSQL
pip install -r requirements.txt
uvicorn app.main:app --reload  # runs on http://localhost:8000
```

### Frontend
```bash
cd frontend
cp .env.local.example .env.local   # points to http://localhost:8000/api/v1
npm install
npm run dev                         # runs on http://localhost:3000
```

### Default Login
```
Email:    admin@zia.io
Password: ChangeMe123!
```

---

## Project Structure

```
ZIA/
├── backend/          # FastAPI app
│   ├── app/
│   │   ├── api/      # 38 REST endpoints
│   │   ├── models/   # SQLAlchemy models (16 public + per-business tables)
│   │   ├── schemas/  # Pydantic request/response schemas
│   │   └── services/ # Business logic + widget query engine
│   └── tests/        # 61 E2E tests
├── frontend/         # Next.js app
│   ├── app/          # App Router pages (login, admin, businesses, forms, dashboards)
│   ├── components/   # UI components, form builder, dashboard widgets, charts
│   └── lib/          # API client, auth store, types, validation
├── userflow.md       # Detailed user flow + Mermaid diagrams for all 3 roles
├── schema.sql        # Full PostgreSQL schema
└── backend-endpoints.txt  # All 38 API endpoints reference
```

---

> **ZIA** turns any business operation — from patient intake to stock logging to delivery tracking — into a structured, auditable, role-aware digital workflow. No code. No spreadsheets. No chaos.
