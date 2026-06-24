"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/stores/auth-store";
import * as businessesApi from "@/lib/api/businesses";
import * as usersApi from "@/lib/api/users";
import * as auditApi from "@/lib/api/audit";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { FullPageSpinner } from "@/components/ui/spinner";

const ACTION_TONE: Record<string, "green" | "red" | "blue" | "slate"> = {
  create: "green",
  delete: "red",
  update: "blue",
};

function actionTone(action: string): "green" | "red" | "blue" | "slate" {
  for (const [key, tone] of Object.entries(ACTION_TONE)) {
    if (action.toLowerCase().includes(key)) return tone;
  }
  return "slate";
}

export default function DashboardPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const effectiveRole = useAuthStore((s) => s.effectiveRole);

  const bizQ = useQuery({
    queryKey: ["my-businesses"],
    queryFn: () => businessesApi.listBusinesses({ limit: 100, offset: 0 }),
    enabled: effectiveRole === "business_member" || effectiveRole === "platform_user",
  });

  useEffect(() => {
    if (effectiveRole === "platform_user") {
      router.replace("/businesses");
    }
    if (effectiveRole === "business_member" && bizQ.data?.items[0]) {
      router.replace(`/businesses/${bizQ.data.items[0].id}/forms`);
    }
  }, [effectiveRole, bizQ.data, router]);

  if (effectiveRole === null) return <FullPageSpinner />;
  if (effectiveRole !== "super_admin") return <FullPageSpinner />;

  return <SuperAdminDashboard userName={user?.first_name ?? null} />;
}

function SuperAdminDashboard({ userName }: { userName: string | null }) {
  const bizQ = useQuery({
    queryKey: ["my-businesses"],
    queryFn: () => businessesApi.listBusinesses({ limit: 100, offset: 0 }),
  });
  const usersQ = useQuery({
    queryKey: ["users-count"],
    queryFn: () => usersApi.listUsers({ limit: 1, offset: 0 }),
  });
  const auditQ = useQuery({
    queryKey: ["global-audit-recent"],
    queryFn: () => auditApi.listGlobalAudit({ limit: 10, offset: 0 }),
  });

  const businesses = bizQ.data?.items ?? [];
  const totalBiz = bizQ.data?.total ?? 0;
  const activeBiz = businesses.filter((b) => b.is_active).length;
  const totalUsers = usersQ.data?.total ?? 0;
  const totalEvents = auditQ.data?.total ?? 0;

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Welcome back{userName ? `, ${userName}` : ""}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Platform overview — all businesses and recent activity.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Businesses" value={totalBiz} loading={bizQ.isLoading} />
        <StatCard label="Active Businesses" value={activeBiz} loading={bizQ.isLoading} />
        <StatCard label="Platform Users" value={totalUsers} loading={usersQ.isLoading} />
        <StatCard label="Total Events" value={totalEvents} loading={auditQ.isLoading} />
      </div>

      {/* Businesses grid */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Businesses
        </h2>
        {bizQ.isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {!bizQ.isLoading && businesses.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-800">
            No businesses registered yet.{" "}
            <Link href="/admin/businesses" className="text-brand-600 hover:underline">
              Register one
            </Link>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {businesses.map((b) => (
            <Link
              key={b.id}
              href={`/businesses/${b.id}`}
              className="rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-800 dark:hover:shadow-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">{b.name}</h3>
                <Badge tone={b.is_active ? "green" : "red"}>
                  {b.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-400">{b.business_code}</p>
              {b.industry && (
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{b.industry}</p>
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* Recent audit events */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Recent Events
          </h2>
          <Link
            href="/admin/audit"
            className="text-xs font-medium text-brand-600 hover:underline"
          >
            View all →
          </Link>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
          {auditQ.isLoading && (
            <p className="px-5 py-4 text-sm text-slate-400">Loading…</p>
          )}
          {!auditQ.isLoading && (auditQ.data?.items.length ?? 0) === 0 && (
            <p className="px-5 py-4 text-sm text-slate-400">No events yet.</p>
          )}
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {auditQ.data?.items.map((a) => (
              <li key={a.id} className="flex items-center gap-4 px-5 py-3">
                <Badge tone={actionTone(a.action)} className="shrink-0 capitalize">
                  {a.action}
                </Badge>
                <span className="min-w-0 flex-1 truncate text-sm text-slate-700 dark:text-slate-300">
                  {a.entity_type ?? "system"}
                  {a.entity_id ? (
                    <span className="ml-1 font-mono text-xs text-slate-400">
                      {a.entity_id.slice(0, 8)}…
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs text-slate-400">
                  {formatDateTime(a.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  loading,
}: {
  label: string;
  value: number;
  loading: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
        {loading ? "—" : value}
      </div>
    </div>
  );
}
