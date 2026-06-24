"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as membersApi from "@/lib/api/members";
import * as rolesApi from "@/lib/api/roles";
import { ApiError } from "@/lib/api/client";
import type { MemberDetail, Role } from "@/lib/types";
import { fullName, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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

export default function MembersPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const qc = useQueryClient();

  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<MemberDetail | null>(null);
  const [removing, setRemoving] = useState<MemberDetail | null>(null);

  const membersQ = useQuery({
    queryKey: ["members", businessId, "list", offset],
    queryFn: () => membersApi.listMembers(businessId, { limit: LIMIT, offset }),
  });

  const rolesQ = useQuery({
    queryKey: ["roles", businessId, "list"],
    queryFn: () => rolesApi.listRoles(businessId, { limit: 100, offset: 0 }),
  });

  const rolesById = useMemo(() => {
    const map = new Map<string, Role>();
    rolesQ.data?.items.forEach((r) => map.set(r.id, r));
    return map;
  }, [rolesQ.data]);

  const roleOptions = useMemo(
    () => (rolesQ.data?.items ?? []).map((r) => ({ value: r.id, label: r.name })),
    [rolesQ.data],
  );

  const filtered = useMemo(() => {
    const items = membersQ.data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (m) =>
        m.user.email.toLowerCase().includes(q) ||
        fullName(m.user.first_name, m.user.last_name, "").toLowerCase().includes(q),
    );
  }, [membersQ.data, search]);

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["members", businessId] });

  const removeMut = useMutation({
    mutationFn: (id: string) => membersApi.deleteMember(businessId, id),
    onSuccess: () => {
      invalidate();
      setRemoving(null);
    },
  });

  const noRoles = (rolesQ.data?.items.length ?? 0) === 0;

  return (
    <div>
      <PageHeader
        title="Members"
        subtitle="People who belong to this business, each with an assigned role."
        action={
          <Button onClick={() => setAddOpen(true)} disabled={noRoles}>
            Add Member
          </Button>
        }
      />

      {noRoles && !rolesQ.isLoading && (
        <div className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          Create at least one role before adding members.
        </div>
      )}

      <div className="mb-4 max-w-xs">
        <Input
          placeholder="Search email or name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Table>
        <THead>
          <tr>
            <TH>Name</TH>
            <TH>Email</TH>
            <TH>Role</TH>
            <TH>Status</TH>
            <TH>Added</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {membersQ.isLoading && <EmptyRow colSpan={6} text="Loading…" />}
          {membersQ.isError && <EmptyRow colSpan={6} text="Failed to load members." />}
          {!membersQ.isLoading && filtered.length === 0 && (
            <EmptyRow colSpan={6} text="No members found." />
          )}
          {filtered.map((m) => {
            const role = rolesById.get(m.role_id);
            return (
              <TR key={m.id}>
                <TD className="font-medium text-slate-900">
                  {fullName(m.user.first_name, m.user.last_name)}
                </TD>
                <TD>{m.user.email}</TD>
                <TD>
                  {role ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: role.color ?? "#94a3b8" }}
                      />
                      {role.name}
                    </span>
                  ) : (
                    "—"
                  )}
                </TD>
                <TD>
                  <Badge tone={m.is_active ? "green" : "red"}>
                    {m.is_active ? "Active" : "Inactive"}
                  </Badge>
                </TD>
                <TD>{formatDateTime(m.created_at)}</TD>
                <TD className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setEditing(m)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => setRemoving(m)}
                    >
                      Remove
                    </Button>
                  </div>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>

      {membersQ.data && (
        <Pagination
          total={membersQ.data.total}
          limit={LIMIT}
          offset={offset}
          onChange={setOffset}
        />
      )}

      {addOpen && (
        <AddMemberModal
          businessId={businessId}
          roleOptions={roleOptions}
          onClose={() => setAddOpen(false)}
          onDone={() => {
            invalidate();
            setAddOpen(false);
          }}
        />
      )}

      {editing && (
        <EditMemberModal
          businessId={businessId}
          member={editing}
          roleOptions={roleOptions}
          onClose={() => setEditing(null)}
          onDone={() => {
            invalidate();
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        title="Remove member"
        message={`Remove ${removing?.user.email} from this business?`}
        confirmLabel="Remove"
        loading={removeMut.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && removeMut.mutate(removing.id)}
      />
    </div>
  );
}

function AddMemberModal({
  businessId,
  roleOptions,
  onClose,
  onDone,
}: {
  businessId: string;
  roleOptions: { value: string; label: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [roleId, setRoleId] = useState(roleOptions[0]?.value ?? "");
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      membersApi.createMember(businessId, {
        role_id: roleId,
        email: email.trim(),
        password,
        first_name: firstName || null,
        last_name: lastName || null,
      }),
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to add member."),
  });

  const valid = email.trim() && password.length >= 8 && roleId;

  return (
    <Modal
      open
      onClose={onClose}
      title="Add member"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => mut.mutate()}
            loading={mut.isPending}
            disabled={!valid}
          >
            Add
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          A new user account is created for this member.
        </p>
        <Input
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="Temporary password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min. 8 characters"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <Input
            label="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>
        <Select
          label="Role"
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          options={roleOptions}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}

function EditMemberModal({
  businessId,
  member,
  roleOptions,
  onClose,
  onDone,
}: {
  businessId: string;
  member: MemberDetail;
  roleOptions: { value: string; label: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [roleId, setRoleId] = useState(member.role_id);
  const [isActive, setIsActive] = useState(member.is_active);
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      membersApi.updateMember(businessId, member.id, {
        role_id: roleId,
        is_active: isActive,
      }),
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to update member."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${member.user.email}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button onClick={() => mut.mutate()} loading={mut.isPending}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Select
          label="Role"
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          options={roleOptions}
        />
        <label className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span className="text-sm text-slate-700 dark:text-slate-300">Member active</span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
