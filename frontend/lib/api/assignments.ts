import { apiFetch } from "@/lib/api/client";
import type {
  Page,
  PlatformAssignment,
  PlatformAssignmentCreate,
  PlatformAssignmentUpdate,
} from "@/lib/types";

export function listAssignments(
  businessId: string,
  params: { limit: number; offset: number },
): Promise<Page<PlatformAssignment>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<PlatformAssignment>>(
    `/businesses/${businessId}/platform-users?${q}`,
  );
}

export function createAssignment(
  businessId: string,
  body: PlatformAssignmentCreate,
): Promise<PlatformAssignment> {
  return apiFetch<PlatformAssignment>(`/businesses/${businessId}/platform-users`, {
    method: "POST",
    body,
  });
}

export function updateAssignment(
  businessId: string,
  userId: string,
  body: PlatformAssignmentUpdate,
): Promise<PlatformAssignment> {
  return apiFetch<PlatformAssignment>(
    `/businesses/${businessId}/platform-users/${userId}`,
    { method: "PATCH", body },
  );
}

export function revokeAssignment(businessId: string, userId: string): Promise<void> {
  return apiFetch<void>(`/businesses/${businessId}/platform-users/${userId}`, {
    method: "DELETE",
  });
}
