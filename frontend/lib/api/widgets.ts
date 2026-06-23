import { apiFetch } from "@/lib/api/client";
import type { Widget, WidgetCreate, WidgetData, WidgetUpdate } from "@/lib/types";

function base(businessId: string, dashboardId: string) {
  return `/businesses/${businessId}/dashboards/${dashboardId}/widgets`;
}

export function listWidgets(
  businessId: string,
  dashboardId: string,
): Promise<Widget[]> {
  return apiFetch<Widget[]>(base(businessId, dashboardId));
}

export function createWidget(
  businessId: string,
  dashboardId: string,
  body: WidgetCreate,
): Promise<Widget> {
  return apiFetch<Widget>(base(businessId, dashboardId), { method: "POST", body });
}

export function updateWidget(
  businessId: string,
  dashboardId: string,
  widgetId: string,
  body: WidgetUpdate,
): Promise<Widget> {
  return apiFetch<Widget>(`${base(businessId, dashboardId)}/${widgetId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteWidget(
  businessId: string,
  dashboardId: string,
  widgetId: string,
): Promise<void> {
  return apiFetch<void>(`${base(businessId, dashboardId)}/${widgetId}`, {
    method: "DELETE",
  });
}

export function getWidgetData(
  businessId: string,
  dashboardId: string,
  widgetId: string,
): Promise<WidgetData> {
  return apiFetch<WidgetData>(`${base(businessId, dashboardId)}/${widgetId}/data`);
}
