# ZIA Platform — User Flows

Three-tier RBAC: **Super Admin** → **Platform User** → **Business Member**. Each role has a distinct experience through the frontend. All access control is enforced at the **backend query level** — the frontend reflects what the API returns.

---

## Role Overview

```mermaid
graph TD
    SA[👑 Super Admin]
    PU[🧑‍💼 Platform User]
    BM[👤 Business Member]

    SA -->|"assigns capabilities to"| PU
    PU -->|"manages members in"| BIZ[🏢 Business]
    BM -->|"belongs to"| BIZ
    SA -->|"has full access to"| BIZ

    style SA fill:#7c3aed,color:#fff
    style PU fill:#2563eb,color:#fff
    style BM fill:#059669,color:#fff
    style BIZ fill:#f59e0b,color:#fff
```

---

## Authentication Flow (All Roles)

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as Backend API

    U->>FE: Enter email + password at /login
    FE->>API: POST /auth/login
    API-->>FE: { access_token, refresh_token }
    FE->>FE: Store access_token in memory (Zustand)
    FE->>FE: Store refresh_token in localStorage
    FE->>API: GET /auth/me (with Bearer token)
    API-->>FE: User profile + role
    FE->>U: Redirect to /dashboard

    Note over FE,API: On every API request
    FE->>API: Request + Authorization: Bearer <access_token>
    alt Token expired (401)
        FE->>API: POST /auth/refresh (single-flight)
        API-->>FE: New token pair
        FE->>API: Retry original request
    end
    alt Refresh fails
        FE->>U: Redirect to /login
    end
```

---

## 1. Super Admin Flow

> Full system access — manages users, businesses, assignments, and all workspace data.

### Navigation

```mermaid
graph LR
    LOGIN[/login] --> HOME[/dashboard]
    HOME --> ADMIN[/admin]
    HOME --> BIZ_LIST[/businesses]

    ADMIN --> USERS[/admin/users\nPlatform Users CRUD]
    ADMIN --> BIZ_ADMIN[/admin/businesses\nBusinesses CRUD + Assignments]
    ADMIN --> AUDIT_GLOBAL[/admin/audit\nGlobal Audit Log]

    BIZ_LIST --> WORKSPACE[/businesses/:id]
    WORKSPACE --> OVERVIEW[Overview\nStats + Details]
    WORKSPACE --> FORMS[Forms\nAll drafts + published]
    WORKSPACE --> DASH[Dashboards\nAll, unfiltered]
    WORKSPACE --> ROLES[Roles\nFull CRUD]
    WORKSPACE --> MEMBERS[Members\nFull CRUD]
    WORKSPACE --> AUDIT_BIZ[Audit\nFull access]

    style LOGIN fill:#1e293b,color:#fff
    style ADMIN fill:#7c3aed,color:#fff
    style USERS fill:#7c3aed,color:#fff
    style BIZ_ADMIN fill:#7c3aed,color:#fff
    style AUDIT_GLOBAL fill:#7c3aed,color:#fff
```

### Admin Portal Actions

```mermaid
flowchart TD
    PORTAL[Admin Portal]

    PORTAL --> U[Platform Users]
    U --> U1[List + Search + Paginate]
    U --> U2[Create User\nemail + password]
    U --> U3[Edit Capabilities\n6 flags]
    U --> U4[Delete User]

    PORTAL --> B[Businesses]
    B --> B1[List + Search + Paginate]
    B --> B2[Register Business]
    B --> B3[Assign Platform User\nwith capability flags]
    B --> B4[Revoke Assignment]

    PORTAL --> A[Global Audit Log]
    A --> A1[All system events\ncolor-coded by action]

    style PORTAL fill:#7c3aed,color:#fff
```

### Workspace Access (Super Admin)

| Tab | Access Level |
|---|---|
| Overview | ✅ Full read |
| Forms | ✅ All forms (draft + published), edit, delete, all submissions |
| Dashboards | ✅ All dashboards, create / edit / delete |
| Roles | ✅ Full CRUD |
| Members | ✅ Full CRUD |
| Audit | ✅ Full business-scoped log |

---

## 2. Platform User Flow

> Assigned to specific businesses with capability flags that control what they can do in each workspace.

### Navigation

```mermaid
graph LR
    LOGIN[/login] --> HOME[/dashboard]
    HOME --> MY_BIZ[/businesses\nAssigned only]

    MY_BIZ --> WORKSPACE[/businesses/:id]

    WORKSPACE --> OV[Overview ✅]
    WORKSPACE --> F{can_manage_forms?}
    WORKSPACE --> D{can_manage_dashboards?}
    WORKSPACE --> R{can_manage_roles?}
    WORKSPACE --> M{can_manage_members?}
    WORKSPACE --> AN{can_view_analytics?}

    F -->|Yes| F_YES[Forms: Full CRUD\n+ All Submissions]
    F -->|No| F_NO[403 Message]

    D -->|Yes| D_YES[Dashboards: Create\nEdit + Delete]
    D -->|No| D_NO[View Only or 403]

    R -->|Yes| R_YES[Roles: Create\nEdit + Delete]
    R -->|No| R_NO[View Only]

    M -->|Yes| M_YES[Members: Add\nEdit + Remove]
    M -->|No| M_NO[View Only]

    AN -->|Yes| AN_YES[Audit Log: Full]
    AN -->|No| AN_NO[403 Friendly\nMessage]

    style LOGIN fill:#1e293b,color:#fff
    style WORKSPACE fill:#2563eb,color:#fff
```

### Capability Flag Matrix

```mermaid
block-beta
    columns 3
    block:flags["Assignment Capabilities"]:3
        A["can_manage_forms"]
        B["can_manage_roles"]
        C["can_manage_members"]
        D["can_view_analytics"]
        E["can_view_all_submissions"]
        F["can_export_data"]
    end
```

| Capability | Unlocks |
|---|---|
| `can_manage_forms` | Create, edit, delete, publish forms; view all submissions |
| `can_manage_roles` | Create, edit, delete roles |
| `can_manage_members` | Add, edit, remove members |
| `can_view_analytics` | Business-scoped audit log |
| `can_view_all_submissions` | See submissions from all members |
| `can_export_data` | Export submission data to CSV/JSON |

### Form Management Flow (if capable)

```mermaid
flowchart LR
    FT[Forms Tab] --> CREATE[Create Form]
    FT --> EDIT[Edit Form\n3-pane editor]

    EDIT --> FIELDS[Add / Edit / Delete Fields\n22 types]
    EDIT --> CONFIG[Configure Validation\n+ Access Rules]
    EDIT --> PREVIEW[Live Preview]

    FIELDS --> PUBLISH{Publish?}
    CONFIG --> PUBLISH
    PUBLISH -->|Yes| SNAP[Immutable Version\nSnapshot created]
    SNAP --> SUBS[View All Submissions\nUnfiltered]

    style FT fill:#2563eb,color:#fff
    style SNAP fill:#059669,color:#fff
```

---

## 3. Business Member Flow

> Role-based access within their assigned business — can fill forms and view dashboards scoped to their role.

### Navigation

```mermaid
graph LR
    LOGIN[/login] --> HOME[/dashboard]
    HOME --> MY_BIZ[/businesses\nMember businesses only]

    MY_BIZ --> WORKSPACE[/businesses/:id]

    WORKSPACE --> OV[Overview\n✅ Read-only]
    WORKSPACE --> FORMS[Forms\n✅ Published + role-allowed only]
    WORKSPACE --> DASH[Dashboards\n✅ Role-scoped only]
    WORKSPACE --> ROLES[Roles\n👁️ View-only]
    WORKSPACE --> MEMBERS[Members\n👁️ View-only]
    WORKSPACE --> AUDIT[Audit\n🚫 403 Friendly msg]

    FORMS --> FILL[Fill out\n/submit]
    FORMS --> SUBS[My Submissions\n/submissions]

    style LOGIN fill:#1e293b,color:#fff
    style WORKSPACE fill:#059669,color:#fff
    style AUDIT fill:#dc2626,color:#fff
```

### Form Submission Flow

```mermaid
sequenceDiagram
    participant M as Member
    participant FE as Frontend
    participant API as Backend

    M->>FE: Open /forms/:id/submit
    FE->>API: GET /forms/:id/active-version
    API-->>FE: Active version snapshot (field definitions)
    FE->>M: Render form fields

    M->>FE: Fill in + Submit

    FE->>FE: Client-side validation\n(required, regex, min/max, email/url)

    alt Validation fails
        FE->>M: Show field-level errors inline
    end

    FE->>API: POST /submissions { data }
    API->>API: Check role has can_submit\nRe-validate all fields

    alt Success
        API-->>FE: 202 Accepted
        FE->>M: ✅ Success screen
    end
    alt Validation error
        API-->>FE: 422 { details: {field_key: message} }
        FE->>M: Map errors onto each input field
    end
    alt Unauthorized
        API-->>FE: 403 Forbidden
        FE->>M: "You don't have permission to submit this form"
    end
```

### Submission Visibility Rules

```mermaid
flowchart TD
    SUBS[View Submissions Tab]

    SUBS --> CHECK{Role access rule}
    CHECK -->|can_view_all| ALL[See all submissions\nfrom all members]
    CHECK -->|can_view_own| OWN[See only own rows\n+ 'You' badge]
    CHECK -->|neither| NONE[403 / hidden tab]

    ALL --> MODAL[Click row → Detail modal\nlabel → value]
    OWN --> MODAL

    style SUBS fill:#059669,color:#fff
    style NONE fill:#dc2626,color:#fff
```

### Dashboard Scoping

```mermaid
flowchart LR
    DB_API[GET /dashboards] --> FILTER{Backend filter}

    FILTER -->|target_role_id = member's role| SHOW[✅ Show dashboard]
    FILTER -->|target_role_id IS NULL\nall roles| SHOW
    FILTER -->|target_role_id = other role| HIDE[🚫 Not returned]

    SHOW --> VIEW[View-only canvas\nAuto-refresh widgets]

    style SHOW fill:#059669,color:#fff
    style HIDE fill:#dc2626,color:#fff
```

### Workspace Access (Business Member)

| Tab | Access | Notes |
|---|---|---|
| Overview | ✅ Read-only | Stats + business details |
| Forms | ✅ Filtered | Published forms with role access rule only. **Fill out** + **Submissions** links (no Edit) |
| Dashboards | ✅ Filtered | Only dashboards targeted to their role or all roles. View-only |
| Roles | 👁️ Read-only | Can list; cannot create/edit/delete |
| Members | 👁️ Read-only | Can list; cannot add/edit/remove |
| Audit | 🚫 403 | Friendly amber "no access" message shown |

---

## Role Comparison at a Glance

```mermaid
graph TD
    subgraph SA ["👑 Super Admin"]
        SA1[All businesses visible]
        SA2[Admin portal access]
        SA3[Full CRUD everywhere]
        SA4[All submissions + audit]
    end

    subgraph PU ["🧑‍💼 Platform User"]
        PU1[Assigned businesses only]
        PU2[No admin portal]
        PU3[Capability-gated CRUD]
        PU4[Submissions if capable]
    end

    subgraph BM ["👤 Business Member"]
        BM1[Member businesses only]
        BM2[No admin portal]
        BM3[View-only on Roles/Members]
        BM4[Role-scoped forms + dashboards]
        BM5[Submit + view own submissions]
    end

    style SA fill:#7c3aed,color:#fff
    style PU fill:#2563eb,color:#fff
    style BM fill:#059669,color:#fff
```

| Feature | Super Admin | Platform User | Business Member |
|---|---|---|---|
| **Businesses visible** | All | Assigned only | Member businesses only |
| **Admin portal** | ✅ | ✗ | ✗ |
| **Manage forms** | ✅ | If `can_manage_forms` | ✗ |
| **Manage dashboards** | ✅ | If `can_manage_dashboards` | ✗ (view only) |
| **Manage members** | ✅ | If `can_manage_members` | ✗ (view only) |
| **Manage roles** | ✅ | If `can_manage_roles` | ✗ (view only) |
| **View audit log** | ✅ | If `can_view_analytics` | ✗ (403) |
| **Submit forms** | ✅ | ✅ | If role has `can_submit` |
| **View submissions** | All | All (if capable) | Own or all by role rule |

---

## Session & Token Management

```mermaid
flowchart TD
    L[Login\nPOST /auth/login] --> AT[Access Token\nin Zustand memory]
    L --> RT[Refresh Token\nin localStorage]

    AT -->|"Bearer header\non every request"| REQ[API Request]
    REQ -->|200 OK| DATA[Response Data]
    REQ -->|401 Expired| REFRESH[POST /auth/refresh\nsingle-flight]

    REFRESH -->|Success| NEW[New token pair\nretry original request]
    REFRESH -->|Fail| LOGOUT[Clear session\nRedirect /login]

    RT -->|"Cold load\n(page reload)"| BOOT[GET /auth/me\n→ 401 → refresh → hydrate]
    BOOT -->|No refresh token| GUARD[Route guard\nRedirect /login]

    style L fill:#1e293b,color:#fff
    style LOGOUT fill:#dc2626,color:#fff
    style GUARD fill:#dc2626,color:#fff
    style NEW fill:#059669,color:#fff
```

---

## Access Control Enforcement Layers

```mermaid
flowchart TD
    REQ[Incoming Request]

    REQ --> L1{Route Guard\nFrontend}
    L1 -->|Not authenticated| LOGIN_REDIRECT[Redirect to /login]
    L1 -->|Authenticated| L2{Admin Guard\nFrontend}

    L2 -->|Not super_admin| HIDE_ADMIN[Admin section hidden]
    L2 -->|super_admin| ADMIN_ROUTES[Admin routes unlocked]

    L2 --> L3{Business Scope\nBackend query}
    L3 -->|Member/assigned| SCOPED[Scoped result set]
    L3 -->|Not member| 403A[403 Forbidden]

    SCOPED --> L4{Capability Check\nBackend}
    L4 -->|Has capability| ACTION[Action allowed]
    L4 -->|Missing capability| 403B[403 + Friendly UI message]

    ACTION --> L5{Role Access Rule\nBackend — members only}
    L5 -->|Rule exists| DATA[Data returned]
    L5 -->|No rule| 403C[403 / Empty result]

    style LOGIN_REDIRECT fill:#dc2626,color:#fff
    style 403A fill:#dc2626,color:#fff
    style 403B fill:#dc2626,color:#fff
    style 403C fill:#dc2626,color:#fff
    style DATA fill:#059669,color:#fff
    style ACTION fill:#059669,color:#fff
```

> All enforcement happens at the **backend query level**. The frontend hides buttons and links as a UX convenience, but every mutation and query is independently validated on the server. A member calling an API endpoint directly without the right role/capability/access-rule gets a 403 — no data leaks.
