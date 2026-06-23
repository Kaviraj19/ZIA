import { apiFetch } from "@/lib/api/client";
import type { Business, BusinessCreate, Page } from "@/lib/types";

export function listBusinesses(params: {
  limit: number;
  offset: number;
}): Promise<Page<Business>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<Business>>(`/businesses?${q}`);
}

export function getBusiness(businessId: string): Promise<Business> {
  return apiFetch<Business>(`/businesses/${businessId}`);
}

export function createBusiness(body: BusinessCreate): Promise<Business> {
  return apiFetch<Business>("/businesses", { method: "POST", body });
}

export function deleteBusiness(businessId: string): Promise<void> {
  return apiFetch<void>(`/businesses/${businessId}`, { method: "DELETE" });
}
