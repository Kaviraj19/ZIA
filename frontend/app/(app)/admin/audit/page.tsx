"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as auditApi from "@/lib/api/audit";
import * as usersApi from "@/lib/api/users";
import type { User } from "@/lib/types";
import { formatDateTime, fullName } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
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

// Color the action badge by its verb suffix.
function actionTone(action: string): "green" | "amber" | "red" | "slate" | "blue" {
  if (action.endsWith(".create") || action.endsWith(".publish")) return "green";
  if (action.endsWith(".update")) return "amber";
  if (action.endsWith(".delete")) return "red";
  if (action.startsWith("auth.")) return "blue";
  return "slate";
}

export default function AuditPage() {
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["audit", offset],
    queryFn: () => auditApi.listGlobalAudit({ limit: LIMIT, offset }),
  });

  const usersQ = useQuery({
    queryKey: ["users", "all"],
    queryFn: () => usersApi.listUsers({ limit: 200, offset: 0 }),
  });

  const usersById = useMemo(() => {
    const map = new Map<string, User>();
    usersQ.data?.items.forEach((u) => map.set(u.id, u));
    return map;
  }, [usersQ.data]);

  const rows = useMemo(() => {
    const items = data?.items ?? [];
    const q = filter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        (a.entity_type ?? "").toLowerCase().includes(q),
    );
  }, [data, filter]);

  return (
    <div>
      <PageHeader
        title="Audit Log"
        subtitle="Every state change across the platform, newest first."
      />

      <div className="mb-4 max-w-xs">
        <Input
          placeholder="Filter by action or entity…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <Table>
        <THead>
          <tr>
            <TH>Time</TH>
            <TH>Action</TH>
            <TH>Entity</TH>
            <TH>Actor</TH>
          </tr>
        </THead>
        <TBody>
          {isLoading && <EmptyRow colSpan={4} text="Loading…" />}
          {isError && <EmptyRow colSpan={4} text="Failed to load audit log." />}
          {!isLoading && !isError && rows.length === 0 && (
            <EmptyRow colSpan={4} text="No audit entries." />
          )}
          {rows.map((a) => {
            const actor = a.user_id ? usersById.get(a.user_id) : null;
            return (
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
                <TD className="text-sm">
                  {actor
                    ? fullName(actor.first_name, actor.last_name, actor.email)
                    : a.user_id
                      ? a.user_id.slice(0, 8) + "…"
                      : "system"}
                </TD>
              </TR>
            );
          })}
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
    </div>
  );
}
