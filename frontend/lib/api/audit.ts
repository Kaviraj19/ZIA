import { apiFetch } from "@/lib/api/client";
import type { AuditLog, Page } from "@/lib/types";

export function listGlobalAudit(params: {
  limit: number;
  offset: number;
}): Promise<Page<AuditLog>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<AuditLog>>(`/audit-logs?${q}`);
}

export function listBusinessAudit(
  businessId: string,
  params: { limit: number; offset: number },
): Promise<Page<AuditLog>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<AuditLog>>(`/businesses/${businessId}/audit-logs?${q}`);
}
