"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/stores/auth-store";
import * as businessesApi from "@/lib/api/businesses";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { FullPageSpinner } from "@/components/ui/spinner";

export default function BusinessesPage() {
  const effectiveRole = useAuthStore((s) => s.effectiveRole);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["my-businesses"],
    queryFn: () => businessesApi.listBusinesses({ limit: 100, offset: 0 }),
  });

  if (isLoading) return <FullPageSpinner />;

  const title = effectiveRole === "super_admin" ? "Businesses" : "Assigned Businesses";
  const subtitle =
    effectiveRole === "super_admin"
      ? "All registered businesses on the platform."
      : "Businesses you are assigned to. Select one to enter its workspace.";

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />

      {isError && (
        <p className="text-sm text-red-600 dark:text-red-400">Failed to load businesses.</p>
      )}

      {!isError && (data?.items.length ?? 0) === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
          You are not assigned to any businesses yet.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.items.map((b) => (
          <Link
            key={b.id}
            href={`/businesses/${b.id}`}
            className="rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-800 dark:hover:shadow-slate-900"
          >
            <div className="flex items-start justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-white">{b.name}</h3>
              <Badge tone={b.is_active ? "green" : "red"}>
                {b.is_active ? "Active" : "Inactive"}
              </Badge>
            </div>
            <p className="mt-1 font-mono text-xs text-slate-400">
              {b.business_code}
            </p>
            {b.industry && (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{b.industry}</p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
