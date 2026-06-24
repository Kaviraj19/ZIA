"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/stores/auth-store";
import * as formsApi from "@/lib/api/forms";
import { ApiError } from "@/lib/api/client";
import type { FormStatus } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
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

const TABS: { key: FormStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "published", label: "Published" },
  { key: "archived", label: "Archived" },
];

const STATUS_TONE: Record<FormStatus, "slate" | "green" | "amber" | "red"> = {
  draft: "slate",
  published: "green",
  archived: "amber",
  deprecated: "red",
};

export default function FormsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const effectiveRole = useAuthStore((s) => s.effectiveRole);
  const isMember = effectiveRole === "business_member";

  const [tab, setTab] = useState<FormStatus | "all">(isMember ? "published" : "all");
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["forms", businessId, tab],
    queryFn: () =>
      formsApi.listForms(businessId, {
        limit: 100,
        offset: 0,
        status: tab === "all" ? undefined : tab,
      }),
  });

  return (
    <div>
      <PageHeader
        title="Forms"
        subtitle={
          isMember
            ? "Your assigned forms. Click a form to fill it out."
            : "Build forms, publish versions, and collect validated submissions."
        }
        action={
          !isMember ? (
            <Button onClick={() => setCreateOpen(true)}>New Form</Button>
          ) : undefined
        }
      />

      {/* Status tabs — hidden for members (they always see published only) */}
      {!isMember && (
        <div className="mb-4 flex gap-1 border-b border-slate-200 dark:border-slate-700">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                tab === t.key
                  ? "border-brand-600 text-brand-700 dark:text-brand-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <Table>
        <THead>
          <tr>
            <TH>Name</TH>
            <TH>Status</TH>
            <TH>Version</TH>
            <TH>Updated</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {isLoading && <EmptyRow colSpan={5} text="Loading…" />}
          {isError && <EmptyRow colSpan={5} text="Failed to load forms." />}
          {!isLoading && !isError && (data?.items.length ?? 0) === 0 && (
            <EmptyRow
              colSpan={5}
              text={isMember ? "No forms assigned to you yet." : "No forms here yet."}
            />
          )}
          {data?.items.map((f) => (
            <TR key={f.id}>
              <TD className="font-medium text-slate-900">
                {/* Members: name links directly to submit page for published forms */}
                {isMember ? (
                  f.status === "published" ? (
                    <Link
                      href={`/businesses/${businessId}/forms/${f.id}/submit`}
                      className="hover:text-brand-700 hover:underline"
                    >
                      {f.name}
                    </Link>
                  ) : (
                    <span className="text-slate-400">{f.name}</span>
                  )
                ) : (
                  <Link
                    href={`/businesses/${businessId}/forms/${f.id}`}
                    className="hover:text-brand-700 hover:underline"
                  >
                    {f.name}
                  </Link>
                )}
                {f.description && (
                  <div className="text-xs font-normal text-slate-400">
                    {f.description}
                  </div>
                )}
              </TD>
              <TD>
                <Badge tone={STATUS_TONE[f.status]}>{f.status}</Badge>
              </TD>
              <TD>{f.status === "draft" && f.current_version === 1 ? "—" : `v${f.current_version}`}</TD>
              <TD>{formatDateTime(f.updated_at)}</TD>
              <TD className="text-right">
                <div className="flex justify-end gap-3 text-sm font-medium">
                  {f.status === "published" && (
                    <>
                      <Link
                        href={`/businesses/${businessId}/forms/${f.id}/submit`}
                        className="text-brand-600 hover:underline"
                      >
                        Fill out
                      </Link>
                      <Link
                        href={`/businesses/${businessId}/forms/${f.id}/submissions`}
                        className="text-slate-600 hover:underline"
                      >
                        Submissions
                      </Link>
                    </>
                  )}
                  {/* Edit link — managers only */}
                  {!isMember && (
                    <Link
                      href={`/businesses/${businessId}/forms/${f.id}`}
                      className="text-slate-600 hover:underline"
                    >
                      Edit
                    </Link>
                  )}
                </div>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>

      {createOpen && (
        <CreateFormModal
          businessId={businessId}
          onClose={() => setCreateOpen(false)}
          onCreated={(formId) => {
            qc.invalidateQueries({ queryKey: ["forms", businessId] });
            router.push(`/businesses/${businessId}/forms/${formId}`);
          }}
        />
      )}
    </div>
  );
}

function CreateFormModal({
  businessId,
  onClose,
  onCreated,
}: {
  businessId: string;
  onClose: () => void;
  onCreated: (formId: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      formsApi.createForm(businessId, {
        name: name.trim(),
        description: description || null,
      }),
    onSuccess: (form) => onCreated(form.id),
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to create form."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="New form"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => mut.mutate()}
            loading={mut.isPending}
            disabled={!name.trim()}
          >
            Create &amp; edit
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input
          label="Form name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Patient Intake"
        />
        <Input
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
