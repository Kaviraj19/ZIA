"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as usersApi from "@/lib/api/users";
import { ApiError } from "@/lib/api/client";
import type { User, UserCreate } from "@/lib/types";
import { formatDateTime, fullName } from "@/lib/format";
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

export default function UsersPage() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["users", offset],
    queryFn: () => usersApi.listUsers({ limit: LIMIT, offset }),
  });

  const filtered = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        fullName(u.first_name, u.last_name, "").toLowerCase().includes(q),
    );
  }, [data, search]);

  const deleteMut = useMutation({
    mutationFn: (id: string) => usersApi.deleteUser(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["users"] });
      setDeleting(null);
    },
  });

  return (
    <div>
      <PageHeader
        title="Platform Users"
        subtitle="Operators who manage businesses on the platform."
        action={<Button onClick={() => setCreateOpen(true)}>New User</Button>}
      />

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
            <TH>Last login</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {isLoading && <EmptyRow colSpan={6} text="Loading…" />}
          {isError && <EmptyRow colSpan={6} text="Failed to load users." />}
          {!isLoading && !isError && filtered.length === 0 && (
            <EmptyRow colSpan={6} text="No users found." />
          )}
          {filtered.map((u) => (
            <TR key={u.id}>
              <TD className="font-medium text-slate-900">
                {fullName(u.first_name, u.last_name)}
              </TD>
              <TD>{u.email}</TD>
              <TD>
                <Badge tone={u.platform_role === "super_admin" ? "blue" : "slate"}>
                  {u.platform_role === "super_admin" ? "Super Admin" : "Platform User"}
                </Badge>
              </TD>
              <TD>
                <Badge tone={u.is_active ? "green" : "red"}>
                  {u.is_active ? "Active" : "Disabled"}
                </Badge>
              </TD>
              <TD>{formatDateTime(u.last_login_at)}</TD>
              <TD className="text-right">
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setEditing(u)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => setDeleting(u)}
                  >
                    Delete
                  </Button>
                </div>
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
        <CreateUserModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            qc.invalidateQueries({ queryKey: ["users"] });
            setCreateOpen(false);
          }}
        />
      )}

      {editing && (
        <EditUserModal
          user={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["users"] });
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete user"
        message={`Delete ${deleting?.email}? This soft-deletes the account; they will no longer be able to sign in.`}
        loading={deleteMut.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMut.mutate(deleting.id)}
      />
    </div>
  );
}

function CreateUserModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState<UserCreate>({
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    platform_role: "platform_user",
  });
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () => usersApi.createUser(form),
    onSuccess: onCreated,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to create user."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="New platform user"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button onClick={() => mut.mutate()} loading={mut.isPending}>
            Create
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input
          label="Email"
          type="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <Input
          label="Password"
          type="password"
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder="Min. 8 characters"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="First name"
            value={form.first_name ?? ""}
            onChange={(e) => setForm({ ...form, first_name: e.target.value })}
          />
          <Input
            label="Last name"
            value={form.last_name ?? ""}
            onChange={(e) => setForm({ ...form, last_name: e.target.value })}
          />
        </div>
        <Select
          label="Role"
          value={form.platform_role}
          onChange={(e) =>
            setForm({
              ...form,
              platform_role: e.target.value as UserCreate["platform_role"],
            })
          }
          options={[
            { value: "platform_user", label: "Platform User" },
            { value: "super_admin", label: "Super Admin" },
          ]}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}

function EditUserModal({
  user,
  onClose,
  onSaved,
}: {
  user: User;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [firstName, setFirstName] = useState(user.first_name ?? "");
  const [lastName, setLastName] = useState(user.last_name ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [isActive, setIsActive] = useState(user.is_active);
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      usersApi.updateUser(user.id, {
        first_name: firstName,
        last_name: lastName,
        phone,
        is_active: isActive,
      }),
    onSuccess: onSaved,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to update user."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${user.email}`}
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
        <Input
          label="Phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <label className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span className="text-sm text-slate-700">Account active</span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
