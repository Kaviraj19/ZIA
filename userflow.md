# ZIA Platform — User Flows

Three-tier RBAC: **Super Admin** → **Platform User** → **Business Member**. Each role has a distinct experience through the frontend.

---

## 1. Super Admin Flow

**Entry Point:** `/login` with `admin@zia.io` / `ChangeMe123!`

### Login → Home
```
/login (email + password) → /dashboard (home placeholder)
```
- Access token stored in memory, refresh token in localStorage
- `/auth/me` returns `platform_role = "super_admin"`
- Session survives page reload via refresh-token replay

### Sidebar Navigation
Sidebar shows all sections:
- **Home**
- **My Businesses** (optional; super admins see all businesses here too)
- **Admin Portal** ✓ (hidden for non-admins)

### Admin Portal → `/admin`

#### **Platform Users** (`/admin/users`)
- List all platform users (paginated search)
- Create new platform user (email + password)
- Edit: change capabilities (6 flags: can_create_business, can_assign_to_business, can_view_audit, can_view_all_businesses, can_manage_analytics, can_export)
- Delete: revoke platform user account entirely

Data flow:
```
POST /users (email, password)
GET /users?limit=20&offset=0&search=...
PATCH /users/{id} (capabilities)
DELETE /users/{id}
```

#### **Businesses** (`/admin/businesses`)
- List all registered businesses (search + pagination)
- Create new business (name)
- Assign platform users to a business with capability flags (per-assignment)
- Revoke assignments
- View business details and current assignments

Data flow:
```
POST /businesses (name)
GET /businesses?limit=20&offset=0&search=...
GET /businesses/{id} (with assignments)
POST /businesses/{id}/members (platform_user_id, capabilities)
DELETE /businesses/{id}/members/{user_id}
```

#### **Global Audit Log** (`/admin/audit`)
- All system events (platform-level: user created, business created, assignment made, etc.)
- Color-coded by action type
- Timestamp, actor, resource, action
- No pagination limits for audit trails

Data flow:
```
GET /audit?limit=100&offset=0
```

### Business Workspace (as Super Admin)
When a super admin enters a business workspace (`/businesses/[businessId]`):
- Can see **all 6 tabs** (Overview, Forms, Dashboards, Roles, Members, Audit)
- **Forms**: sees all forms (draft + published), can edit/manage/delete, can see all submissions
- **Dashboards**: can view and edit all dashboards (no role filtering)
- **Roles**: full CRUD (create, edit, delete roles)
- **Members**: full CRUD (add, edit, remove members)
- **Audit**: full business-scoped audit log
- **Notifications**: can see all notifications (if they have the capability flag)

Data flow:
```
GET /forms?businessId={id} (all, unfiltered)
GET /dashboards?businessId={id} (all, unfiltered)
CRUD /roles, /members (full access)
GET /audit?businessId={id} (full access)
```

---

## 2. Platform User Flow

**Entry Point:** `/login` with assigned email + password

### Login → Home
```
/login (email + password) → /dashboard (home placeholder)
```
- Same token flow as super admin
- `/auth/me` returns `platform_role = "platform_user"` + assigned capabilities
- Session survives reload

### Sidebar Navigation
Sidebar shows:
- **Home**
- **My Businesses** ✓ (scoped: only businesses they are assigned to)
- **Admin Portal** ✗ (hidden; they are not super_admin)

### My Businesses → `/businesses`
```
GET /businesses (endpoint scopes to: businesses where platform_user has an assignment)
```
- See only **assigned businesses**
- Click to enter workspace

### Business Workspace (as Platform User)
When entering `/businesses/[businessId]`:
- Can see **all 6 tabs** (Overview, Forms, Dashboards, Roles, Members, Audit)
- Their access in each tab depends on **assignment-level capabilities**:

| Capability | Visible in | Can do |
|---|---|---|
| `can_manage_forms` | Forms tab | Create, edit, delete, publish forms; see all submissions |
| `can_manage_roles` | Roles tab | Create, edit, delete roles |
| `can_manage_members` | Members tab | Add, edit, remove members |
| `can_view_analytics` | Audit tab | View business-scoped audit log |
| `can_view_all_submissions` | Submissions | See all submissions (not just their own) |
| `can_export_data` | Submissions | Export submission data to CSV/JSON |

**Tab Access:**

| Tab | What they see |
|---|---|
| **Overview** | Business stats + details (always readable) |
| **Forms** | All forms (if `can_manage_forms`); otherwise 403 message |
| **Dashboards** | All dashboards (if `can_manage_dashboards`); edit/create requires capability |
| **Roles** | All roles (if `can_manage_roles`); CRUD requires capability |
| **Members** | All members (if `can_manage_members`); add/edit/remove requires capability |
| **Audit** | Business audit log (if `can_view_analytics`); otherwise 403 with friendly message |

Data flow:
```
GET /businesses/{id}/forms (if cap: can_manage_forms)
GET /businesses/{id}/dashboards (if cap: can_manage_dashboards)
GET /businesses/{id}/roles (if cap: can_manage_roles)
GET /businesses/{id}/members (if cap: can_manage_members)
GET /businesses/{id}/audit (if cap: can_view_analytics)
```

### Form & Submission Management (if capable)
If assigned `can_manage_forms`:
- **Forms tab**: view draft/published, edit form structure (add/remove fields, reorder, change config)
- **Publish**: create immutable version snapshot
- **Submissions tab**: view all submissions (not role-filtered), export if they have `can_export_data`

Data flow:
```
POST /forms/{id}/fields (add field)
PATCH /forms/{id}/fields/{fieldId} (edit)
DELETE /forms/{id}/fields/{fieldId} (remove)
POST /forms/{id}/publish (create version)
GET /submissions?formId={id} (all, unfiltered)
POST /submissions/export?formId={id} (if cap: can_export_data)
```

### Dashboard Management (if capable)
If assigned `can_manage_dashboards`:
- **Dashboards tab**: view all dashboards, create new, edit existing (no role filtering)
- Add/edit/delete widgets, configure data sources, set refresh intervals

Data flow:
```
POST /dashboards (create)
PATCH /dashboards/{id} (edit)
DELETE /dashboards/{id}
POST /widgets (add to dashboard)
PATCH /widgets/{id} (configure)
DELETE /widgets/{id}
```

### Notifications
Polls `/notifications` every 30s — shows notifications relevant to their assigned businesses (form submissions, member changes, etc.).

---

## 3. Business Member Flow

**Entry Point:** `/login` with assigned email + password

### Login → Home
```
/login (email + password) → /dashboard (home placeholder)
```
- Same token flow as other roles
- `/auth/me` returns `platform_role = "platform_user"` (members are platform_users under the hood) but they have **no platform-level capabilities**
- Their access is entirely **role-based within their business**

### Sidebar Navigation
Sidebar shows:
- **Home**
- **My Businesses** ✓ (scoped: only businesses where they are a member)
- **Admin Portal** ✗ (hidden; not super_admin)

### My Businesses → `/businesses`
```
GET /businesses (scoped to: businesses where they are a member with a role)
```
- See only **businesses they belong to**
- Click to enter workspace

### Business Workspace (as Business Member)
When entering `/businesses/[businessId]`:
- Can see **all 6 tabs** (Overview, Forms, Dashboards, Roles, Members, Audit)
- Their access in **every tab** is **role-gated** by their assigned role's access rules:

| Tab | What they see |
|---|---|
| **Overview** | Business stats + details (read-only) |
| **Forms** | Only **published** forms where their role has an access rule with `can_submit`, `can_view_own`, or `can_view_all`. Shows **"Fill out"** and **"Submissions"** links, not **"Edit"** |
| **Dashboards** | Only dashboards where `target_role_id = their role_id` OR `target_role_id IS NULL` (visible to all roles). Backend filters automatically. View-only (no Edit) |
| **Roles** | Can view the roles list (read-only). Create/edit/delete returns 403 |
| **Members** | Can view members list (read-only). Cannot add/edit/remove |
| **Audit** | Returns 403 with friendly "You don't have access" message (requires `can_view_analytics` capability, which members don't have) |

Data flow:
```
GET /forms?businessId={id}&status=published (backend filters by role access)
GET /dashboards?businessId={id} (backend filters by target_role_id)
GET /roles?businessId={id} (read-only)
GET /members?businessId={id} (read-only)
GET /audit?businessId={id} → 403 (no capability)
```

### Filling a Form → `/businesses/[businessId]/forms/[formId]/submit`
1. Form renders using the **active published version snapshot**
2. Client-side validation runs: `lib/submission-validate.ts` (required fields, regex, min/max, length, email/url/number format)
3. Backend checks:
   - Is the form published?
   - Does their role have `can_submit` on this form?
4. On success: submission stored in `raw_submissions` + typed `frm_*` table + `events` logged
5. Success screen with "Submit another response" button

Data flow:
```
GET /forms/{id}/active-version (get active snapshot)
POST /submissions (data validated client-side)
→ Backend re-validates with access rules
→ 202 Success or 422 with field-level errors (mapped to inputs)
```

**Field-level 422 error handling:**
If backend returns validation errors: `{error.details: {field_key: message}}`, the submit page maps each field error directly onto the input's `error` prop for display.

### Viewing Submissions → `/businesses/[businessId]/forms/[formId]/submissions`
Backend scopes visibility by their role's access rule:
- **`can_view_own`**: see only submissions where `submitted_by = them`
- **`can_view_all`**: see all submissions for that form
- **Neither**: no submissions tab (or 403)

List shows:
- First two data field columns (as preview)
- **"You"** badge on their own rows
- Click row → detail modal (label → value)

Data flow:
```
GET /submissions?formId={id} (backend filters by can_view_own / can_view_all)
```

### Viewing Dashboards → `/businesses/[businessId]/dashboards/[dashboardId]`
- Dashboard displays as configured (view-only)
- Widgets auto-refresh per `refresh_interval_s`
- **Edit** button is present but disabled/403 if they lack `can_manage_dashboards` (which members don't have)
- In practice, they can only view their role-scoped dashboards

Data flow:
```
GET /dashboards/{id} (if target_role_id matches their role)
GET /widgets/{id}/data (auto-fetch on interval)
```

### Notifications
Polls `/notifications` every 30s — shows **their own notifications** (e.g., form submission confirmations if an admin or automation sends them).

---

## Key Differences at a Glance

| Feature | Super Admin | Platform User | Business Member |
|---|---|---|---|
| **Can see** | All businesses | Assigned businesses | Member businesses |
| **Can manage forms** | If super_admin role | If `can_manage_forms` | No (view/submit only) |
| **Can manage dashboards** | Yes | If `can_manage_dashboards` | No (view only) |
| **Can manage members** | Yes | If `can_manage_members` | No (view only) |
| **Can manage roles** | Yes | If `can_manage_roles` | No (view only) |
| **Can manage audit** | Yes | If `can_view_analytics` | No (403) |
| **Form submission access** | All submissions | All (if capable) | By role's access rules |
| **Submission visibility** | All | All (if capable) | Own (if `can_view_own`) or all (if `can_view_all`) |
| **Admin portal** | ✓ | ✗ | ✗ |

---

## Session & Token Management (All Roles)

1. **Login**: `POST /auth/login` → `{access_token, refresh_token}`
2. **Token storage**:
   - Access token: Zustand store (in-memory, cleared on logout)
   - Refresh token: localStorage (persists across reloads)
3. **Request flow**: Every request includes `Authorization: Bearer <access_token>`
4. **Token refresh** (single-flight):
   - On 401: `POST /auth/refresh` → new token pair
   - Concurrent 401s share one round-trip via `refreshPromise` pattern
   - If refresh fails: session cleared, redirect to `/login`
5. **Cold load**: `app/providers.tsx` calls `GET /auth/me` once on mount
   - If stored refresh token exists and expired: 401 → refresh → retry → hydrate user
   - If no refresh token: guard redirects to `/login`

---

## Access Control Summary

| Layer | Enforced by | Examples |
|---|---|---|
| **Route guard** | Frontend (`app/(app)/layout.tsx`) | Redirect unauthenticated → `/login` |
| **Admin section** | Frontend sidebar (hidden) + route guard | Super admin only |
| **Business list** | Backend (scoped query) | Members see only their businesses |
| **Form visibility** | Backend (published + access rules) | Members see only published forms with role access |
| **Dashboard visibility** | Backend (target_role_id) | Members see only dashboards matching their role |
| **Submission visibility** | Backend (can_view_own / can_view_all) | Members see own or all by rule |
| **Audit access** | Backend 403 + Frontend (graceful message) | Members get amber "no access" warning |
| **Capability checks** | Backend (on every mutation) | Members cannot POST to forms/dashboards/members |

All backend responses are scoped **at the query level**, not filtered client-side. If a member tries to access a business they don't belong to, the backend returns 403 before any data reaches the frontend.
