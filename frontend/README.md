# ZIA Frontend

Next.js (App Router) · TypeScript · Tailwind · TanStack Query · Zustand.
Consumes the ZIA backend API (see `../backend-endpoints.txt`).

## Status — F1: Foundation & Auth ✅

| Task | Where |
|---|---|
| Next.js App Router + TS + Tailwind | project root, `app/` |
| API client (fetch wrapper, bearer injection) | `lib/api/client.ts` |
| Token store (access in memory, refresh in localStorage) | `lib/stores/auth-store.ts` |
| Silent 401 → refresh → retry (single-flight) | `lib/api/client.ts` |
| Login page | `app/login/page.tsx` |
| Logout | `components/top-bar.tsx` + `lib/hooks/use-auth.ts` |
| Route guard (redirect unauthenticated) | `app/(app)/layout.tsx` |
| Session bootstrap on load + user context | `app/providers.tsx`, `lib/hooks/use-auth.ts` |

## Getting started

```bash
cp .env.local.example .env.local   # points at http://localhost:8000/api/v1
npm install
npm run dev                         # http://localhost:3000
```

The backend must be running (e.g. `cd ../backend && docker compose up`).
Default super-admin login: `admin@zia.io` / `ChangeMe123!`.

## Scripts
- `npm run dev` — dev server
- `npm run build` — production build
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — Next lint

## How auth works

1. **Login** → `POST /auth/login` returns `{access_token, refresh_token}`.
   Access token is held in memory (Zustand); the refresh token is written to
   `localStorage` so the session survives reloads.
2. **Every request** attaches `Authorization: Bearer <access>`.
3. **On 401**, the client calls `POST /auth/refresh` once (concurrent calls
   share one round-trip), stores the rotated token pair, and retries the
   original request. If refresh fails, the session is cleared → redirect to
   `/login`.
4. **On cold load**, `app/providers.tsx` calls `GET /auth/me`; if there's a
   stored refresh token, the 401 path transparently mints a new access token
   and hydrates the user. Otherwise the guard sends the user to `/login`.

## Directory layout

```
app/
├── layout.tsx              # root layout + <Providers>
├── providers.tsx           # QueryClient + one-time auth bootstrap
├── page.tsx                # "/" → routes to /dashboard or /login
├── login/page.tsx          # sign-in form
└── (app)/                  # authenticated route group
    ├── layout.tsx          # route guard + TopBar
    └── dashboard/page.tsx  # placeholder home (F2/F3 build on this)
lib/
├── api/client.ts           # fetch wrapper + refresh interceptor
├── api/auth.ts             # auth endpoint calls
├── stores/auth-store.ts    # Zustand auth state
├── hooks/use-auth.ts       # login / logout / bootstrap actions
├── types.ts                # API types (mirror backend schemas)
└── config.ts               # API base URL, storage keys
components/
├── ui/                     # Button, Input, Spinner
└── top-bar.tsx             # authed header + logout
```

## Status — F2: Super Admin Portal ✅

Super-admin-only section under `/admin` (guarded by `app/(app)/admin/layout.tsx`;
links hidden from non-admins in the sidebar).

| Task | Where |
|---|---|
| Admin layout + role-aware sidebar | `components/sidebar.tsx`, `app/(app)/layout.tsx` |
| Platform users list + search + pagination | `app/(app)/admin/users/page.tsx` |
| Create / edit / delete platform user | same (modals) |
| Businesses list + register | `app/(app)/admin/businesses/page.tsx` |
| Business detail: assign user + capability flags | `app/(app)/admin/businesses/[businessId]/page.tsx` |
| Update / revoke assignment | same |
| Global audit log viewer | `app/(app)/admin/audit/page.tsx` |

Data fetching uses **TanStack Query** (queries + mutations with cache
invalidation). Reusable UI in `components/ui/` (Modal, Table, Badge, Select,
Checkbox, Pagination, ConfirmDialog).

## Status — F3: Business Management ✅

The operator workspace at `/businesses/[businessId]` (super admins and assigned
platform users). Tabbed shell with a business switcher.

| Task | Where |
|---|---|
| Business switcher + "My Businesses" list | `app/(app)/businesses/page.tsx`, `components/workspace-nav.tsx` |
| Workspace shell + tabs (Overview/Roles/Members/Audit) | `app/(app)/businesses/[businessId]/layout.tsx` |
| Overview (stats + business details) | `app/(app)/businesses/[businessId]/page.tsx` |
| Roles list + create/edit/delete (color, default) | `…/[businessId]/roles/page.tsx` |
| Members list + search + add (inline)/edit/remove | `…/[businessId]/members/page.tsx` |
| Notifications bell (list / mark-read / mark-all) | `components/notification-bell.tsx` (in TopBar) |
| Business-scoped audit log | `…/[businessId]/audit/page.tsx` |

Members are created **inline** (a new user account is provisioned with the
member). Capability gating is enforced by the backend; the audit tab shows a
friendly message if the operator lacks the analytics capability.

## Status — F4: Form Builder ✅

The form builder under `/businesses/[businessId]/forms`.

| Task | Where |
|---|---|
| Forms list with status tabs + create | `…/forms/page.tsx` |
| 3-pane editor (palette · canvas · config) | `…/forms/[formId]/page.tsx` |
| Field palette — 22 types, grouped | `components/forms/field-palette.tsx` |
| Field config + options editor | `components/forms/field-config-panel.tsx` |
| Validation rule editor (regex/min/max/len) | same |
| Field reorder (up/down) + delete (locked post-publish) | editor page |
| Live preview (reuses the submission renderer) | `components/forms/form-preview.tsx`, `field-input.tsx` |
| Access rules matrix (per role) | `components/forms/access-rules-panel.tsx` |
| Publish + version history | `components/forms/publish-dialog.tsx`, `version-history.tsx` |

`components/forms/field-input.tsx` renders all 22 field types and is shared by
the preview now and the F5 submission form next. Field key & type lock after the
first publish; deletion is blocked once a submission table exists.

## Status — F5: Submissions ✅

| Task | Where |
|---|---|
| Forms list shows Fill out / Submissions for published forms | `…/forms/page.tsx` |
| Dynamic submission renderer (reuses field-input) | `…/forms/[formId]/submit/page.tsx` |
| Client-side validation mirroring server rules | `lib/submission-validate.ts` |
| Submit → success screen or field-level 422 errors | submit page |
| Submissions list (scoped) + detail modal | `…/forms/[formId]/submissions/page.tsx` |

The submit page runs `validateSubmission` first (required/regex/min/max/length +
email/url/number format), then POSTs; the backend's 422 `details`
(`{field_key: message}`) are mapped straight onto the offending inputs. The
submissions table shows the first two data fields as preview columns, marks the
caller's own rows with a “You” badge, and opens a label→value detail modal.

## Status — F6: Dashboards ✅

| Task | Where |
|---|---|
| Dashboard list (role-scoped by backend) + create | `…/dashboards/page.tsx` |
| Canvas with view/edit modes | `…/dashboards/[dashboardId]/page.tsx` |
| Widget palette (10 types) | `components/dashboards/widget-palette.tsx` |
| Widget config (source, form, aggregate, group, columns, period, refresh) | `components/dashboards/widget-config-modal.tsx` |
| Live widget rendering + auto-refresh | `components/dashboards/widget-card.tsx` |
| Stat card / bar / line / pie / table / recent | `widget-card.tsx`, `components/charts/charts.tsx` |
| Resize (width) + reorder, persisted to `position` | canvas page |

Charts are dependency-free SVG (`components/charts/charts.tsx`). Each widget
polls `/widgets/{id}/data` on its own `refresh_interval_s`. Widget size/order
persist to `position` ({w, y}); `form_shortcut` links to the submit page and
`calendar`/`map` show "coming soon" placeholders.

## All phases complete 🎉
F1 (auth) · F2 (super admin) · F3 (business mgmt) · F4 (form builder) ·
F5 (submissions) · F6 (dashboards). The frontend now covers the full backend.
