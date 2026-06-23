"use client";

import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import * as businessesApi from "@/lib/api/businesses";

const TABS = [
  { segment: "", label: "Overview" },
  { segment: "forms", label: "Forms" },
  { segment: "dashboards", label: "Dashboards" },
  { segment: "roles", label: "Roles" },
  { segment: "members", label: "Members" },
  { segment: "audit", label: "Audit" },
];

export function WorkspaceNav({ businessId }: { businessId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;

  const { data } = useQuery({
    queryKey: ["my-businesses"],
    queryFn: () => businessesApi.listBusinesses({ limit: 100, offset: 0 }),
  });

  const current = data?.items.find((b) => b.id === businessId);

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-4">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-slate-900">
            {current?.name ?? "Workspace"}
          </h1>
          {data && data.items.length > 1 && (
            <select
              value={businessId}
              onChange={(e) => router.push(`/businesses/${e.target.value}`)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500"
              aria-label="Switch business"
            >
              {data.items.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <nav className="flex gap-1">
          {TABS.map((tab) => {
            const href = tab.segment ? `${base}/${tab.segment}` : base;
            const active = tab.segment
              ? pathname.startsWith(href)
              : pathname === base;
            return (
              <Link
                key={tab.segment || "overview"}
                href={href}
                className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "border-brand-600 text-brand-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
