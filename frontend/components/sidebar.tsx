"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/stores/auth-store";
import * as businessesApi from "@/lib/api/businesses";

// ── Global nav (non-workspace pages) ─────────────────────────────────────────

const GLOBAL_NAV = [
  { href: "/dashboard", label: "Home", superAdminOnly: true },
  { href: "/businesses", label: "Businesses" },
  { href: "/admin/users", label: "Platform Users", superAdminOnly: true },
  { href: "/admin/businesses", label: "All Businesses", superAdminOnly: true },
  { href: "/admin/audit", label: "Audit Log", superAdminOnly: true },
];

// ── Workspace tabs (inside /businesses/:id) ───────────────────────────────────

const WORKSPACE_TABS = [
  { segment: "", label: "Overview", memberVisible: false },
  { segment: "forms", label: "Forms", memberVisible: true },
  { segment: "dashboards", label: "Dashboards", memberVisible: true },
  { segment: "roles", label: "Roles", memberVisible: false },
  { segment: "members", label: "Members", memberVisible: false },
  { segment: "audit", label: "Audit", memberVisible: false },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const effectiveRole = useAuthStore((s) => s.effectiveRole);
  const isSuperAdmin = user?.platform_role === "super_admin";
  const isMember = effectiveRole === "business_member";

  // Detect if we're inside a specific business workspace
  const workspaceMatch = pathname.match(/^\/businesses\/([^/]+)/);
  const workspaceId = workspaceMatch?.[1] ?? null;

  // Businesses list — uses the shared TanStack Query cache so no extra network
  // call if /businesses page or workspace pages already fetched it.
  const { data: bizData } = useQuery({
    queryKey: ["my-businesses"],
    queryFn: () => businessesApi.listBusinesses({ limit: 100, offset: 0 }),
    enabled: !!workspaceId,
  });

  const currentBusiness = workspaceId
    ? (bizData?.items.find((b) => b.id === workspaceId) ?? null)
    : null;

  // ── Inside a business workspace ────────────────────────────────────────────
  if (workspaceId) {
    const base = `/businesses/${workspaceId}`;
    const visibleTabs = WORKSPACE_TABS.filter(
      (t) => !isMember || t.memberVisible,
    );

    return (
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white md:flex md:flex-col">
        {/* Business header */}
        <div className="border-b border-slate-100 px-4 py-4">
          {!isMember && (
            <Link
              href="/businesses"
              className="mb-2 flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600"
            >
              ← Businesses
            </Link>
          )}
          <span className="block truncate text-base font-bold text-slate-900">
            {currentBusiness?.name ?? "Workspace"}
          </span>
          {/* Business switcher — only for admins / platform users with multiple biz */}
          {!isMember && bizData && bizData.items.length > 1 && (
            <select
              value={workspaceId}
              onChange={(e) => router.push(`/businesses/${e.target.value}`)}
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500"
              aria-label="Switch business"
            >
              {bizData.items.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Workspace tabs */}
        <nav className="flex-1 space-y-1 px-2 py-3">
          {visibleTabs.map((tab) => {
            const href = tab.segment ? `${base}/${tab.segment}` : base;
            const active = tab.segment
              ? pathname.startsWith(href)
              : pathname === base;
            return (
              <Link
                key={tab.segment || "overview"}
                href={href}
                className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-brand-50 text-brand-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </aside>
    );
  }

  // ── Global nav ─────────────────────────────────────────────────────────────
  const items = GLOBAL_NAV.filter((i) => !i.superAdminOnly || isSuperAdmin);

  return (
    <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white md:block">
      <div className="px-4 py-5">
        <span className="text-lg font-bold text-slate-900">ZIA</span>
        {isSuperAdmin && (
          <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700">
            Admin
          </span>
        )}
      </div>
      <nav className="space-y-1 px-2">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
