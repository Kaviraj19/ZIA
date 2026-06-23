"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as dashboardsApi from "@/lib/api/dashboards";
import * as rolesApi from "@/lib/api/roles";
import { ApiError } from "@/lib/api/client";
import type { Dashboard } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export function DashboardFormModal({
  businessId,
  dashboard,
  onClose,
  onDone,
}: {
  businessId: string;
  dashboard?: Dashboard;
  onClose: () => void;
  onDone: (d: Dashboard) => void;
}) {
  const isEdit = !!dashboard;
  const [name, setName] = useState(dashboard?.name ?? "");
  const [description, setDescription] = useState(dashboard?.description ?? "");
  const [targetRole, setTargetRole] = useState(dashboard?.target_role_id ?? "");
  const [isDefault, setIsDefault] = useState(dashboard?.is_default ?? false);
  const [error, setError] = useState<string | null>(null);

  const rolesQ = useQuery({
    queryKey: ["roles", businessId, "list"],
    queryFn: () => rolesApi.listRoles(businessId, { limit: 100, offset: 0 }),
  });

  const roleOptions = [
    { value: "", label: "All roles" },
    ...(rolesQ.data?.items ?? []).map((r) => ({ value: r.id, label: r.name })),
  ];

  const mut = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        description: description || null,
        target_role_id: targetRole || null,
        is_default: isDefault,
      };
      return isEdit
        ? dashboardsApi.updateDashboard(businessId, dashboard.id, body)
        : dashboardsApi.createDashboard(businessId, body);
    },
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to save dashboard."),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "Edit dashboard" : "New dashboard"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button onClick={() => mut.mutate()} loading={mut.isPending} disabled={!name.trim()}>
            {isEdit ? "Save" : "Create"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Doctor Overview" required />
        <Input label="Description" value={description}
          onChange={(e) => setDescription(e.target.value)} />
        <Select
          label="Visible to"
          value={targetRole}
          onChange={(e) => setTargetRole(e.target.value)}
          options={roleOptions}
        />
        <label className="flex items-center gap-2 pt-1">
          <input type="checkbox" checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
          <span className="text-sm text-slate-700">Default dashboard</span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
