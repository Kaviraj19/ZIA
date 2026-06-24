"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as rolesApi from "@/lib/api/roles";
import { ApiError } from "@/lib/api/client";
import type { Role, RoleCreate } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Table,
  THead,
  TH,
  TBody,
  TR,
  TD,
  EmptyRow,
} from "@/components/ui/table";

const COLORS = ["#2563eb", "#16a34a", "#dc2626", "#d97706", "#7c3aed", "#0891b2"];

export default function RolesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["roles", businessId, "list"],
    queryFn: () => rolesApi.listRoles(businessId, { limit: 100, offset: 0 }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["roles", businessId] });
  };

  const deleteMut = useMutation({
    mutationFn: (id: string) => rolesApi.deleteRole(businessId, id),
    onSuccess: () => {
      invalidate();
      setDeleting(null);
    },
  });

  return (
    <div>
      <PageHeader
        title="Roles"
        subtitle="Roles are fully custom per business. Members are assigned a role."
        action={<Button onClick={() => setCreateOpen(true)}>New Role</Button>}
      />

      <Table>
        <THead>
          <tr>
            <TH>Role</TH>
            <TH>Description</TH>
            <TH>Default</TH>
            <TH>Status</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {isLoading && <EmptyRow colSpan={5} text="Loading…" />}
          {isError && <EmptyRow colSpan={5} text="Failed to load roles." />}
          {!isLoading && !isError && (data?.items.length ?? 0) === 0 && (
            <EmptyRow colSpan={5} text="No roles yet. Create one to get started." />
          )}
          {data?.items.map((r) => (
            <TR key={r.id}>
              <TD>
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ background: r.color ?? "#94a3b8" }}
                  />
                  <span className="font-medium text-slate-900 dark:text-white">{r.name}</span>
                  <span className="text-xs text-slate-400">{r.slug}</span>
                </div>
              </TD>
              <TD className="max-w-xs truncate">{r.description ?? "—"}</TD>
              <TD>{r.is_default ? <Badge tone="blue">Default</Badge> : "—"}</TD>
              <TD>
                <Badge tone={r.is_active ? "green" : "slate"}>
                  {r.is_active ? "Active" : "Inactive"}
                </Badge>
              </TD>
              <TD className="text-right">
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setEditing(r)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => setDeleting(r)}
                  >
                    Delete
                  </Button>
                </div>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>

      {createOpen && (
        <RoleModal
          businessId={businessId}
          onClose={() => setCreateOpen(false)}
          onDone={() => {
            invalidate();
            setCreateOpen(false);
          }}
        />
      )}

      {editing && (
        <RoleModal
          businessId={businessId}
          role={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            invalidate();
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete role"
        message={`Delete the "${deleting?.name}" role? Members using it must be reassigned first.`}
        loading={deleteMut.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMut.mutate(deleting.id)}
      />
    </div>
  );
}

function RoleModal({
  businessId,
  role,
  onClose,
  onDone,
}: {
  businessId: string;
  role?: Role;
  onClose: () => void;
  onDone: () => void;
}) {
  const isEdit = !!role;
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [color, setColor] = useState(role?.color ?? COLORS[0]);
  const [isDefault, setIsDefault] = useState(role?.is_default ?? false);
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () => {
      if (isEdit) {
        return rolesApi.updateRole(businessId, role.id, {
          name,
          description,
          color,
          is_default: isDefault,
        });
      }
      const body: RoleCreate = {
        name,
        description: description || null,
        color,
        is_default: isDefault,
      };
      return rolesApi.createRole(businessId, body);
    },
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to save role."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? `Edit ${role.name}` : "New role"}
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
            {isEdit ? "Save" : "Create"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input
          label="Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Doctor"
        />
        <Input
          label="Description"
          value={description ?? ""}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Color</p>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-7 w-7 rounded-full border-2 ${
                  color === c ? "border-slate-800 dark:border-white" : "border-transparent"
                }`}
                style={{ background: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span className="text-sm text-slate-700 dark:text-slate-300">
            Default role for new members
          </span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
