import { apiFetch } from "@/lib/api/client";
import type {
  Form,
  FormCreate,
  FormStatus,
  FormUpdate,
  FormVersion,
  Page,
} from "@/lib/types";

export function listForms(
  businessId: string,
  params: { limit: number; offset: number; status?: FormStatus },
): Promise<Page<Form>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  if (params.status) q.set("status", params.status);
  return apiFetch<Page<Form>>(`/businesses/${businessId}/forms?${q}`);
}

export function getForm(businessId: string, formId: string): Promise<Form> {
  return apiFetch<Form>(`/businesses/${businessId}/forms/${formId}`);
}

export function createForm(businessId: string, body: FormCreate): Promise<Form> {
  return apiFetch<Form>(`/businesses/${businessId}/forms`, {
    method: "POST",
    body,
  });
}

export function updateForm(
  businessId: string,
  formId: string,
  body: FormUpdate,
): Promise<Form> {
  return apiFetch<Form>(`/businesses/${businessId}/forms/${formId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteForm(businessId: string, formId: string): Promise<void> {
  return apiFetch<void>(`/businesses/${businessId}/forms/${formId}`, {
    method: "DELETE",
  });
}

export function publishForm(
  businessId: string,
  formId: string,
  changelog?: string | null,
): Promise<FormVersion> {
  return apiFetch<FormVersion>(
    `/businesses/${businessId}/forms/${formId}/publish`,
    { method: "POST", body: { changelog: changelog ?? null } },
  );
}

export function listVersions(
  businessId: string,
  formId: string,
): Promise<FormVersion[]> {
  return apiFetch<FormVersion[]>(
    `/businesses/${businessId}/forms/${formId}/versions`,
  );
}

/** Distinct values of one column on a (published) source form — for lookup fields. */
export function listLookupValues(
  businessId: string,
  sourceFormId: string,
  fieldKey: string,
  search?: string,
): Promise<string[]> {
  const q = new URLSearchParams({ field_key: fieldKey, limit: "50" });
  if (search) q.set("search", search);
  return apiFetch<string[]>(
    `/businesses/${businessId}/forms/${sourceFormId}/lookup-values?${q}`,
  );
}
