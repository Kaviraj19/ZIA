"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import * as auditApi from "@/lib/api/audit";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  THead,
  TH,
  TBody,
  TR,
  TD,
  EmptyRow,
} from "@/components/ui/table";

const LIMIT = 30;

function actionTone(action: string): "green" | "amber" | "red" | "slate" | "blue" {
  if (action.endsWith(".create") || action.endsWith(".publish")) return "green";
  if (action.endsWith(".update")) return "amber";
  if (action.endsWith(".delete")) return "red";
  if (action.startsWith("auth.") || action.endsWith(".submitted")) return "blue";
  return "slate";
}

export default function BusinessAuditPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [offset, setOffset] = useState(0);

  const { data, isLoading, error } = useQuery({
    queryKey: ["business-audit", businessId, offset],
    queryFn: () => auditApi.listBusinessAudit(businessId, { limit: LIMIT, offset }),
  });

  const forbidden = error instanceof ApiError && error.status === 403;

  return (
    <div>
      <PageHeader
        title="Activity Log"
        subtitle="State changes within this business, newest first."
      />

      {forbidden ? (
        <div className=”rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-300”>
          You need the “View analytics &amp; audit” capability to see this log.
        </div>
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <TH>Time</TH>
                <TH>Action</TH>
                <TH>Entity</TH>
              </tr>
            </THead>
            <TBody>
              {isLoading && <EmptyRow colSpan={3} text="Loading…" />}
              {error && !forbidden && (
                <EmptyRow colSpan={3} text="Failed to load activity." />
              )}
              {!isLoading && !error && (data?.items.length ?? 0) === 0 && (
                <EmptyRow colSpan={3} text="No activity yet." />
              )}
              {data?.items.map((a) => (
                <TR key={a.id}>
                  <TD className="whitespace-nowrap text-xs text-slate-500">
                    {formatDateTime(a.created_at)}
                  </TD>
                  <TD>
                    <Badge tone={actionTone(a.action)}>{a.action}</Badge>
                  </TD>
                  <TD className="text-xs">
                    {a.entity_type ?? "—"}
                    {a.entity_id && (
                      <span className="block font-mono text-[10px] text-slate-400">
                        {a.entity_id.slice(0, 8)}…
                      </span>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>

          {data && (
            <Pagination
              total={data.total}
              limit={LIMIT}
              offset={offset}
              onChange={setOffset}
            />
          )}
        </>
      )}
    </div>
  );
}
