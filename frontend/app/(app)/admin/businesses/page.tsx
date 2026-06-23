"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as businessesApi from "@/lib/api/businesses";
import { ApiError } from "@/lib/api/client";
import type { BusinessCreate } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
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

const LIMIT = 20;

export default function BusinessesPage() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["businesses", offset],
    queryFn: () => businessesApi.listBusinesses({ limit: LIMIT, offset }),
  });

  return (
    <div>
      <PageHeader
        title="Businesses"
        subtitle="Each business gets an isolated Postgres schema on registration."
        action={<Button onClick={() => setCreateOpen(true)}>Register Business</Button>}
      />

      <Table>
        <THead>
          <tr>
            <TH>Name</TH>
            <TH>Code</TH>
            <TH>Industry</TH>
            <TH>Status</TH>
            <TH>Created</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {isLoading && <EmptyRow colSpan={6} text="Loading…" />}
          {isError && <EmptyRow colSpan={6} text="Failed to load businesses." />}
          {!isLoading && !isError && (data?.items.length ?? 0) === 0 && (
            <EmptyRow colSpan={6} text="No businesses yet." />
          )}
          {data?.items.map((b) => (
            <TR key={b.id}>
              <TD className="font-medium text-slate-900">
                <Link
                  href={`/admin/businesses/${b.id}`}
                  className="hover:text-brand-700 hover:underline"
                >
                  {b.name}
                </Link>
                <div className="text-xs font-normal text-slate-400">{b.slug}</div>
              </TD>
              <TD className="font-mono text-xs">{b.business_code}</TD>
              <TD>{b.industry ?? "—"}</TD>
              <TD>
                <Badge tone={b.is_active ? "green" : "red"}>
                  {b.is_active ? "Active" : "Inactive"}
                </Badge>
              </TD>
              <TD>{formatDateTime(b.created_at)}</TD>
              <TD className="text-right">
                <Link
                  href={`/admin/businesses/${b.id}`}
                  className="text-sm font-medium text-brand-600 hover:underline"
                >
                  Manage
                </Link>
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

      {createOpen && (
        <CreateBusinessModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            qc.invalidateQueries({ queryKey: ["businesses"] });
            setCreateOpen(false);
          }}
        />
      )}
    </div>
  );
}

function CreateBusinessModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState<BusinessCreate>({
    name: "",
    industry: "",
    country: "",
    timezone: "UTC",
  });
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      businessesApi.createBusiness({
        name: form.name.trim(),
        industry: form.industry || null,
        country: form.country || null,
        timezone: form.timezone || "UTC",
      }),
    onSuccess: onCreated,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to register business."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Register business"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => mut.mutate()}
            loading={mut.isPending}
            disabled={!form.name.trim()}
          >
            Register
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input
          label="Business name"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="CarePoint Medical"
        />
        <Input
          label="Industry"
          value={form.industry ?? ""}
          onChange={(e) => setForm({ ...form, industry: e.target.value })}
          placeholder="Healthcare"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Country"
            value={form.country ?? ""}
            onChange={(e) => setForm({ ...form, country: e.target.value })}
          />
          <Input
            label="Timezone"
            value={form.timezone ?? ""}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
