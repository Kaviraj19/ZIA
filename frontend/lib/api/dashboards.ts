import { apiFetch } from "@/lib/api/client";
import type {
  Dashboard,
  DashboardCreate,
  DashboardUpdate,
  Page,
} from "@/lib/types";

function base(businessId: string) {
  return `/businesses/${businessId}/dashboards`;
}

export function listDashboards(
  businessId: string,
  params: { limit: number; offset: number },
): Promise<Page<Dashboard>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<Dashboard>>(`${base(businessId)}?${q}`);
}

export function getDashboard(
  businessId: string,
  dashboardId: string,
): Promise<Dashboard> {
  return apiFetch<Dashboard>(`${base(businessId)}/${dashboardId}`);
}

export function createDashboard(
  businessId: string,
  body: DashboardCreate,
): Promise<Dashboard> {
  return apiFetch<Dashboard>(base(businessId), { method: "POST", body });
}

export function updateDashboard(
  businessId: string,
  dashboardId: string,
  body: DashboardUpdate,
): Promise<Dashboard> {
  return apiFetch<Dashboard>(`${base(businessId)}/${dashboardId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteDashboard(
  businessId: string,
  dashboardId: string,
): Promise<void> {
  return apiFetch<void>(`${base(businessId)}/${dashboardId}`, {
    method: "DELETE",
  });
}
