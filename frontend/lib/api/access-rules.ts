import { apiFetch } from "@/lib/api/client";
import type { AccessRule, AccessRuleUpsert } from "@/lib/types";

function base(businessId: string, formId: string) {
  return `/businesses/${businessId}/forms/${formId}/access-rules`;
}

export function listAccessRules(
  businessId: string,
  formId: string,
): Promise<AccessRule[]> {
  return apiFetch<AccessRule[]>(base(businessId, formId));
}

export function upsertAccessRule(
  businessId: string,
  formId: string,
  body: AccessRuleUpsert,
): Promise<AccessRule> {
  return apiFetch<AccessRule>(base(businessId, formId), { method: "PUT", body });
}

export function deleteAccessRule(
  businessId: string,
  formId: string,
  roleId: string,
): Promise<void> {
  return apiFetch<void>(`${base(businessId, formId)}/${roleId}`, {
    method: "DELETE",
  });
}
