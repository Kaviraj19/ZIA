"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as dashboardsApi from "@/lib/api/dashboards";
import * as rolesApi from "@/lib/api/roles";
import type { Dashboard } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  THead,
  TH,
  TBody,
  TR,
  TD,
  EmptyRow,
} from "@/components/ui/table";
import { DashboardFormModal } from "@/components/dashboards/dashboard-form-modal";

export default function DashboardsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["dashboards", businessId],
    queryFn: () => dashboardsApi.listDashboards(businessId, { limit: 100, offset: 0 }),
  });

  const rolesQ = useQuery({
    queryKey: ["roles", businessId, "list"],
    queryFn: () => rolesApi.listRoles(businessId, { limit: 100, offset: 0 }),
  });
  const roleName = (id: string | null) =>
    id ? rolesQ.data?.items.find((r) => r.id === id)?.name ?? "—" : "All roles";

  return (
    <div>
      <PageHeader
        title="Dashboards"
        subtitle="Build dashboards from live form-submission data, scoped per role."
        action={<Button onClick={() => setCreateOpen(true)}>New Dashboard</Button>}
      />

      <Table>
        <THead>
          <tr>
            <TH>Name</TH>
            <TH>Visible to</TH>
            <TH>Default</TH>
            <TH>Updated</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {isLoading && <EmptyRow colSpan={5} text="Loading…" />}
          {isError && <EmptyRow colSpan={5} text="Failed to load dashboards." />}
          {!isLoading && !isError && (data?.items.length ?? 0) === 0 && (
            <EmptyRow colSpan={5} text="No dashboards yet." />
          )}
          {data?.items.map((d: Dashboard) => (
            <TR key={d.id}>
              <TD className="font-medium text-slate-900">
                <Link
                  href={`/businesses/${businessId}/dashboards/${d.id}`}
                  className="hover:text-brand-700 hover:underline"
                >
                  {d.name}
                </Link>
                {d.description && (
                  <div className="text-xs font-normal text-slate-400">{d.description}</div>
                )}
              </TD>
              <TD>{roleName(d.target_role_id)}</TD>
              <TD>{d.is_default ? <Badge tone="blue">Default</Badge> : "—"}</TD>
              <TD>{formatDateTime(d.updated_at)}</TD>
              <TD className="text-right">
                <Link
                  href={`/businesses/${businessId}/dashboards/${d.id}`}
                  className="text-sm font-medium text-brand-600 hover:underline"
                >
                  Open
                </Link>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>

      {createOpen && (
        <DashboardFormModal
          businessId={businessId}
          onClose={() => setCreateOpen(false)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["dashboards", businessId] });
            setCreateOpen(false);
          }}
        />
      )}
    </div>
  );
}
