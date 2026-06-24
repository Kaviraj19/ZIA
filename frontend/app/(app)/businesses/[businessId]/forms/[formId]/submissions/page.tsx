"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import * as formsApi from "@/lib/api/forms";
import * as fieldsApi from "@/lib/api/fields";
import * as submissionsApi from "@/lib/api/submissions";
import { ApiError } from "@/lib/api/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { FieldDetail, Submission } from "@/lib/types";
import { FIELD_TYPE_MAP } from "@/lib/field-types";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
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

const LIMIT = 20;

function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

const STATUS_TONE: Record<string, "slate" | "green" | "amber" | "red" | "blue"> = {
  submitted: "blue",
  under_review: "amber",
  approved: "green",
  rejected: "red",
  archived: "slate",
};

export default function SubmissionsPage() {
  const { businessId, formId } = useParams<{ businessId: string; formId: string }>();
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [offset, setOffset] = useState(0);
  const [viewing, setViewing] = useState<Submission | null>(null);

  const formQ = useQuery({
    queryKey: ["form", businessId, formId],
    queryFn: () => formsApi.getForm(businessId, formId),
  });
  const fieldsQ = useQuery({
    queryKey: ["fields", businessId, formId],
    queryFn: () => fieldsApi.listFields(businessId, formId),
  });
  const subsQ = useQuery({
    queryKey: ["submissions", businessId, formId, offset],
    queryFn: () => submissionsApi.listSubmissions(businessId, formId, { limit: LIMIT, offset }),
  });

  const dataFields: FieldDetail[] = useMemo(
    () =>
      [...(fieldsQ.data?.items ?? [])]
        .filter((f) => !FIELD_TYPE_MAP[f.field_type].isLayout)
        .sort((a, b) => a.display_order - b.display_order),
    [fieldsQ.data],
  );

  // First two data fields become preview columns in the table.
  const previewCols = dataFields.slice(0, 2);

  const labelByKey = useMemo(() => {
    const m = new Map<string, string>();
    dataFields.forEach((f) => m.set(f.field_key, f.label));
    return m;
  }, [dataFields]);

  const forbidden = subsQ.error instanceof ApiError && subsQ.error.status === 403;

  return (
    <div>
      <Link
        href={`/businesses/${businessId}/forms`}
        className="mb-4 inline-block text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
      >
        ← Forms
      </Link>

      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {formQ.data?.name ?? "Submissions"}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Form responses</p>
        </div>
        <Link href={`/businesses/${businessId}/forms/${formId}/submit`}>
          <Button>Fill out</Button>
        </Link>
      </div>

      {forbidden ? (
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          You don&apos;t have permission to view submissions for this form.
        </div>
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <TH>Submitted</TH>
                {previewCols.map((f) => (
                  <TH key={f.id}>{f.label}</TH>
                ))}
                <TH>By</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {subsQ.isLoading && <EmptyRow colSpan={previewCols.length + 4} text="Loading…" />}
              {subsQ.error && !forbidden && (
                <EmptyRow colSpan={previewCols.length + 4} text="Failed to load submissions." />
              )}
              {!subsQ.isLoading && !subsQ.error && (subsQ.data?.items.length ?? 0) === 0 && (
                <EmptyRow colSpan={previewCols.length + 4} text="No submissions yet." />
              )}
              {subsQ.data?.items.map((s) => (
                <TR key={s.id}>
                  <TD className="whitespace-nowrap text-xs text-slate-500">
                    {formatDateTime(s.created_at)}
                  </TD>
                  {previewCols.map((f) => (
                    <TD key={f.id} className="max-w-[200px] truncate">
                      {formatValue(s.data[f.field_key])}
                    </TD>
                  ))}
                  <TD className="text-xs">
                    {s.submitted_by && s.submitted_by === currentUserId ? (
                      <Badge tone="blue">You</Badge>
                    ) : (
                      <span className="text-slate-400">
                        {s.submitted_by ? s.submitted_by.slice(0, 8) + "…" : "—"}
                      </span>
                    )}
                  </TD>
                  <TD>
                    <Badge tone={STATUS_TONE[s.status] ?? "slate"}>{s.status}</Badge>
                  </TD>
                  <TD className="text-right">
                    <Button variant="ghost" onClick={() => setViewing(s)}>
                      View
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>

          {subsQ.data && (
            <Pagination
              total={subsQ.data.total}
              limit={LIMIT}
              offset={offset}
              onChange={setOffset}
            />
          )}
        </>
      )}

      {viewing && (
        <Modal
          open
          onClose={() => setViewing(null)}
          title="Submission detail"
          footer={
            <Button variant="secondary" onClick={() => setViewing(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Badge tone={STATUS_TONE[viewing.status] ?? "slate"}>
                {viewing.status}
              </Badge>
              <span>v{viewing.form_version}</span>
              <span>· {formatDateTime(viewing.created_at)}</span>
            </div>
            <dl className="divide-y divide-slate-100 dark:divide-slate-700">
              {Object.entries(viewing.data).map(([key, value]) => (
                <div key={key} className="grid grid-cols-3 gap-2 py-2">
                  <dt className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    {labelByKey.get(key) ?? key}
                  </dt>
                  <dd className="col-span-2 text-sm text-slate-800 dark:text-slate-200">
                    {formatValue(value)}
                  </dd>
                </div>
              ))}
              {Object.keys(viewing.data).length === 0 && (
                <p className="py-2 text-sm text-slate-400">No data.</p>
              )}
            </dl>
          </div>
        </Modal>
      )}
    </div>
  );
}
