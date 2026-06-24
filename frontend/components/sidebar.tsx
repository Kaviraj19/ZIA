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
    const visibleTabs = WORKSPACE_TABS.filter((t) => !isMember || t.memberVisible);
    const bizInitial = (currentBusiness?.name?.[0] ?? "B").toUpperCase();
    const hasMultipleBiz = !isMember && !!bizData && bizData.items.length > 1;

    return (
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 md:flex md:flex-col">

        {/* Back link — non-members only */}
        {!isMember && (
          <Link
            href="/businesses"
            className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-3 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            All Businesses
          </Link>
        )}

        {/* Business identity — switcher if multiple, static if single */}
        <div className="px-3 py-3">
          {hasMultipleBiz ? (
            <div className="relative">
              <select
                value={workspaceId ?? ""}
                onChange={(e) => router.push(`/businesses/${e.target.value}`)}
                className="w-full cursor-pointer appearance-none rounded-lg bg-slate-50 py-2.5 pl-10 pr-8 text-sm font-semibold text-slate-800 ring-1 ring-slate-200 transition-shadow focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600"
                aria-label="Switch business"
              >
                {bizData!.items.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-brand-600 text-[10px] font-bold text-white">
                  {bizInitial}
                </span>
              </span>
              <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 px-2.5 py-2.5 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand-600 text-[10px] font-bold text-white">
                {bizInitial}
              </span>
              <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                {currentBusiness?.name ?? "Workspace"}
              </span>
            </div>
          )}
        </div>

        {/* Workspace nav */}
        <nav className="flex-1 space-y-0.5 px-2 pb-4">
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
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-400"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
    <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 md:block">
      <div className="px-4 py-5">
        <span className="text-lg font-bold text-slate-900 dark:text-white">ZIA</span>
        {isSuperAdmin && (
          <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700 dark:bg-brand-600/20 dark:text-brand-400">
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
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-400"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
