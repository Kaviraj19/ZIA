"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as accessApi from "@/lib/api/access-rules";
import * as rolesApi from "@/lib/api/roles";
import type { AccessRule, AccessRuleUpsert } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

const FLAGS: { key: keyof Omit<AccessRuleUpsert, "role_id">; label: string }[] = [
  { key: "can_submit", label: "Submit" },
  { key: "can_view_own_submissions", label: "View own" },
  { key: "can_view_all_submissions", label: "View all" },
  { key: "can_export", label: "Export" },
];

export function AccessRulesPanel({
  businessId,
  formId,
  onClose,
}: {
  businessId: string;
  formId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const rolesQ = useQuery({
    queryKey: ["roles", businessId, "list"],
    queryFn: () => rolesApi.listRoles(businessId, { limit: 100, offset: 0 }),
  });
  const rulesQ = useQuery({
    queryKey: ["access-rules", businessId, formId],
    queryFn: () => accessApi.listAccessRules(businessId, formId),
  });

  const ruleByRole = new Map<string, AccessRule>();
  rulesQ.data?.forEach((r) => ruleByRole.set(r.role_id, r));

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["access-rules", businessId, formId] });

  const upsertMut = useMutation({
    mutationFn: (body: AccessRuleUpsert) =>
      accessApi.upsertAccessRule(businessId, formId, body),
    onSuccess: invalidate,
  });
  const deleteMut = useMutation({
    mutationFn: (roleId: string) =>
      accessApi.deleteAccessRule(businessId, formId, roleId),
    onSuccess: invalidate,
  });

  function toggle(roleId: string, key: string, checked: boolean) {
    const existing = ruleByRole.get(roleId);
    const base: AccessRuleUpsert = existing
      ? {
          role_id: roleId,
          can_submit: existing.can_submit,
          can_view_own_submissions: existing.can_view_own_submissions,
          can_view_all_submissions: existing.can_view_all_submissions,
          can_export: existing.can_export,
        }
      : { role_id: roleId };
    upsertMut.mutate({ ...base, [key]: checked });
  }

  const roles = rolesQ.data?.items ?? [];

  return (
    <Modal
      open
      onClose={onClose}
      title="Access rules"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        Control which roles can submit and view this form&apos;s submissions. A
        role with no checkboxes has no access.
      </p>

      {roles.length === 0 ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          Create roles first (Roles tab) to grant form access.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="py-2 pr-3">Role</th>
                {FLAGS.map((f) => (
                  <th key={f.key} className="px-2 py-2 text-center">
                    {f.label}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {roles.map((role) => {
                const rule = ruleByRole.get(role.id);
                return (
                  <tr key={role.id}>
                    <td className="py-2 pr-3">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: role.color ?? "#94a3b8" }}
                        />
                        {role.name}
                      </span>
                    </td>
                    {FLAGS.map((f) => (
                      <td key={f.key} className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={rule ? !!rule[f.key] : false}
                          onChange={(e) => toggle(role.id, f.key, e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                      </td>
                    ))}
                    <td className="py-2 text-right">
                      {rule && (
                        <button
                          onClick={() => deleteMut.mutate(role.id)}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
