"use client";

import { useQuery } from "@tanstack/react-query";
import * as formsApi from "@/lib/api/forms";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";

export function VersionHistory({
  businessId,
  formId,
  onClose,
}: {
  businessId: string;
  formId: string;
  onClose: () => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["versions", businessId, formId],
    queryFn: () => formsApi.listVersions(businessId, formId),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Version history"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {isLoading && <p className="text-sm text-slate-400">Loading…</p>}
      {isError && <p className="text-sm text-red-600">Failed to load versions.</p>}
      {data && data.length === 0 && (
        <p className="text-sm text-slate-400">Not published yet.</p>
      )}
      <ol className="space-y-3">
        {data?.map((v) => {
          const fieldCount = Array.isArray(
            (v.schema_snapshot as { fields?: unknown[] })?.fields,
          )
            ? (v.schema_snapshot as { fields: unknown[] }).fields.length
            : 0;
          return (
            <li
              key={v.id}
              className="rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700"
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  v{v.version_number}
                </span>
                {v.is_active && <Badge tone="green">Active</Badge>}
                <span className="ml-auto text-xs text-slate-400">
                  {formatDateTime(v.published_at)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {fieldCount} field{fieldCount === 1 ? "" : "s"}
                {v.changelog ? ` · ${v.changelog}` : ""}
              </p>
            </li>
          );
        })}
      </ol>
    </Modal>
  );
}
