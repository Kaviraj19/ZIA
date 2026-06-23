"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as businessesApi from "@/lib/api/businesses";
import * as assignmentsApi from "@/lib/api/assignments";
import * as usersApi from "@/lib/api/users";
import { ApiError } from "@/lib/api/client";
import type { CapabilityFlags, PlatformAssignment, User } from "@/lib/types";
import { CAPABILITIES, DEFAULT_CAPABILITIES } from "@/lib/capabilities";
import { fullName } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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

export default function BusinessDetailPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const qc = useQueryClient();

  const [assignOpen, setAssignOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformAssignment | null>(null);
  const [revoking, setRevoking] = useState<PlatformAssignment | null>(null);

  const businessQ = useQuery({
    queryKey: ["business", businessId],
    queryFn: () => businessesApi.getBusiness(businessId),
  });

  const assignmentsQ = useQuery({
    queryKey: ["assignments", businessId],
    queryFn: () => assignmentsApi.listAssignments(businessId, { limit: 100, offset: 0 }),
  });

  // Needed to resolve user_id → name/email, and to populate the assign dropdown.
  const usersQ = useQuery({
    queryKey: ["users", "all"],
    queryFn: () => usersApi.listUsers({ limit: 200, offset: 0 }),
  });

  const usersById = useMemo(() => {
    const map = new Map<string, User>();
    usersQ.data?.items.forEach((u) => map.set(u.id, u));
    return map;
  }, [usersQ.data]);

  const assignedIds = useMemo(
    () => new Set(assignmentsQ.data?.items.map((a) => a.user_id) ?? []),
    [assignmentsQ.data],
  );

  // Platform users not yet assigned to this business.
  const assignableUsers = useMemo(
    () =>
      (usersQ.data?.items ?? []).filter(
        (u) => u.platform_role === "platform_user" && !assignedIds.has(u.id),
      ),
    [usersQ.data, assignedIds],
  );

  const revokeMut = useMutation({
    mutationFn: (userId: string) => assignmentsApi.revokeAssignment(businessId, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assignments", businessId] });
      setRevoking(null);
    },
  });

  const business = businessQ.data;

  return (
    <div>
      <PageHeader
        title={business?.name ?? "Business"}
        subtitle={
          business
            ? `${business.business_code} · schema ${business.schema_name}`
            : undefined
        }
        action={
          <Button
            onClick={() => setAssignOpen(true)}
            disabled={assignableUsers.length === 0}
          >
            Assign User
          </Button>
        }
      />

      {business && (
        <div className="mb-6 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
          <Field label="Industry" value={business.industry ?? "—"} />
          <Field label="Country" value={business.country ?? "—"} />
          <Field label="Timezone" value={business.timezone} />
          <Field
            label="Status"
            value={business.is_active ? "Active" : "Inactive"}
          />
        </div>
      )}

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        Platform User Assignments
      </h2>

      <Table>
        <THead>
          <tr>
            <TH>User</TH>
            <TH>Capabilities</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {assignmentsQ.isLoading && <EmptyRow colSpan={3} text="Loading…" />}
          {assignmentsQ.isError && (
            <EmptyRow colSpan={3} text="Failed to load assignments." />
          )}
          {!assignmentsQ.isLoading &&
            (assignmentsQ.data?.items.length ?? 0) === 0 && (
              <EmptyRow colSpan={3} text="No platform users assigned yet." />
            )}
          {assignmentsQ.data?.items.map((a) => {
            const u = usersById.get(a.user_id);
            return (
              <TR key={a.id}>
                <TD>
                  <div className="font-medium text-slate-900">
                    {u ? fullName(u.first_name, u.last_name, u.email) : a.user_id}
                  </div>
                  {u && <div className="text-xs text-slate-400">{u.email}</div>}
                </TD>
                <TD>
                  <div className="flex flex-wrap gap-1">
                    {CAPABILITIES.filter((c) => a[c.key]).map((c) => (
                      <Badge key={c.key} tone="blue">
                        {c.label}
                      </Badge>
                    ))}
                    {CAPABILITIES.every((c) => !a[c.key]) && (
                      <span className="text-xs text-slate-400">No capabilities</span>
                    )}
                  </div>
                </TD>
                <TD className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setEditing(a)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => setRevoking(a)}
                    >
                      Revoke
                    </Button>
                  </div>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>

      {assignOpen && (
        <AssignModal
          businessId={businessId}
          users={assignableUsers}
          onClose={() => setAssignOpen(false)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["assignments", businessId] });
            setAssignOpen(false);
          }}
        />
      )}

      {editing && (
        <EditAssignmentModal
          businessId={businessId}
          assignment={editing}
          userLabel={
            usersById.get(editing.user_id)?.email ?? editing.user_id
          }
          onClose={() => setEditing(null)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["assignments", businessId] });
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!revoking}
        title="Revoke assignment"
        message={`Remove this user's access to ${business?.name ?? "the business"}?`}
        confirmLabel="Revoke"
        loading={revokeMut.isPending}
        onCancel={() => setRevoking(null)}
        onConfirm={() => revoking && revokeMut.mutate(revoking.user_id)}
      />
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-0.5 text-sm font-medium text-slate-800">{value}</div>
    </div>
  );
}

function CapabilityGrid({
  value,
  onChange,
}: {
  value: CapabilityFlags;
  onChange: (next: CapabilityFlags) => void;
}) {
  return (
    <div className="space-y-2.5">
      {CAPABILITIES.map((c) => (
        <Checkbox
          key={c.key}
          label={c.label}
          description={c.description}
          checked={value[c.key]}
          onChange={(checked) => onChange({ ...value, [c.key]: checked })}
        />
      ))}
    </div>
  );
}

function AssignModal({
  businessId,
  users,
  onClose,
  onDone,
}: {
  businessId: string;
  users: User[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [userId, setUserId] = useState(users[0]?.id ?? "");
  const [flags, setFlags] = useState<CapabilityFlags>(DEFAULT_CAPABILITIES);
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      assignmentsApi.createAssignment(businessId, { user_id: userId, ...flags }),
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to assign user."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Assign platform user"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => mut.mutate()}
            loading={mut.isPending}
            disabled={!userId}
          >
            Assign
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label="User"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          options={users.map((u) => ({
            value: u.id,
            label: `${fullName(u.first_name, u.last_name, u.email)} (${u.email})`,
          }))}
        />
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Capabilities</p>
          <CapabilityGrid value={flags} onChange={setFlags} />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}

function EditAssignmentModal({
  businessId,
  assignment,
  userLabel,
  onClose,
  onDone,
}: {
  businessId: string;
  assignment: PlatformAssignment;
  userLabel: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [flags, setFlags] = useState<CapabilityFlags>({
    can_manage_members: assignment.can_manage_members,
    can_manage_forms: assignment.can_manage_forms,
    can_manage_dashboards: assignment.can_manage_dashboards,
    can_manage_workflows: assignment.can_manage_workflows,
    can_view_analytics: assignment.can_view_analytics,
    can_manage_settings: assignment.can_manage_settings,
  });
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () =>
      assignmentsApi.updateAssignment(businessId, assignment.user_id, flags),
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to update capabilities."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Capabilities — ${userLabel}`}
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
      <div className="space-y-4">
        <CapabilityGrid value={flags} onChange={setFlags} />
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
