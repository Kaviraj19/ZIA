import { apiFetch } from "@/lib/api/client";
import type { Page, Role, RoleCreate, RoleUpdate } from "@/lib/types";

export function listRoles(
  businessId: string,
  params: { limit: number; offset: number },
): Promise<Page<Role>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<Role>>(`/businesses/${businessId}/roles?${q}`);
}

export function createRole(businessId: string, body: RoleCreate): Promise<Role> {
  return apiFetch<Role>(`/businesses/${businessId}/roles`, {
    method: "POST",
    body,
  });
}

export function updateRole(
  businessId: string,
  roleId: string,
  body: RoleUpdate,
): Promise<Role> {
  return apiFetch<Role>(`/businesses/${businessId}/roles/${roleId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteRole(businessId: string, roleId: string): Promise<void> {
  return apiFetch<void>(`/businesses/${businessId}/roles/${roleId}`, {
    method: "DELETE",
  });
}
