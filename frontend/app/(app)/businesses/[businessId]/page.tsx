"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import * as businessesApi from "@/lib/api/businesses";
import * as rolesApi from "@/lib/api/roles";
import * as membersApi from "@/lib/api/members";
import { formatDateTime } from "@/lib/format";

export default function WorkspaceOverviewPage() {
  const { businessId } = useParams<{ businessId: string }>();

  const businessQ = useQuery({
    queryKey: ["business", businessId],
    queryFn: () => businessesApi.getBusiness(businessId),
  });
  const rolesQ = useQuery({
    queryKey: ["roles", businessId],
    queryFn: () => rolesApi.listRoles(businessId, { limit: 1, offset: 0 }),
  });
  const membersQ = useQuery({
    queryKey: ["members", businessId],
    queryFn: () => membersApi.listMembers(businessId, { limit: 1, offset: 0 }),
  });

  const b = businessQ.data;

  return (
    <div className="space-y-6">
      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Members"
          value={membersQ.data?.total ?? "—"}
          href={`/businesses/${businessId}/members`}
        />
        <StatCard
          label="Roles"
          value={rolesQ.data?.total ?? "—"}
          href={`/businesses/${businessId}/roles`}
        />
        <StatCard label="Status" value={b ? (b.is_active ? "Active" : "Inactive") : "—"} />
        <StatCard label="Timezone" value={b?.timezone ?? "—"} />
      </div>

      {/* Business details */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Business details
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Name" value={b?.name} />
          <Detail label="Business code" value={b?.business_code} mono />
          <Detail label="Industry" value={b?.industry ?? "—"} />
          <Detail label="Country" value={b?.country ?? "—"} />
          <Detail label="Schema" value={b?.schema_name} mono />
          <Detail label="Created" value={b ? formatDateTime(b.created_at) : "—"} />
        </dl>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  href,
}: {
  label: string;
  value: string | number;
  href?: string;
}) {
  const inner = (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{value}</div>
    </div>
  );
  return href ? (
    <Link href={href} className="block transition-shadow hover:shadow-md dark:hover:shadow-slate-900">
      {inner}
    </Link>
  ) : (
    inner
  );
}

function Detail({
  label,
  value,
  mono,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-100 ${mono ? "font-mono" : ""}`}>
        {value ?? "—"}
      </dd>
    </div>
  );
}
