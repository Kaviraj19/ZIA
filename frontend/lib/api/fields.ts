import { apiFetch } from "@/lib/api/client";
import type {
  FieldCreate,
  FieldDetail,
  FieldUpdate,
  FormField,
  Page,
  Validation,
  ValidationCreate,
} from "@/lib/types";

function base(businessId: string, formId: string) {
  return `/businesses/${businessId}/forms/${formId}/fields`;
}

export function listFields(
  businessId: string,
  formId: string,
): Promise<Page<FieldDetail>> {
  return apiFetch<Page<FieldDetail>>(`${base(businessId, formId)}?limit=500&offset=0`);
}

export function createField(
  businessId: string,
  formId: string,
  body: FieldCreate,
): Promise<FormField> {
  return apiFetch<FormField>(base(businessId, formId), { method: "POST", body });
}

export function updateField(
  businessId: string,
  formId: string,
  fieldId: string,
  body: FieldUpdate,
): Promise<FormField> {
  return apiFetch<FormField>(`${base(businessId, formId)}/${fieldId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteField(
  businessId: string,
  formId: string,
  fieldId: string,
): Promise<void> {
  return apiFetch<void>(`${base(businessId, formId)}/${fieldId}`, {
    method: "DELETE",
  });
}

// ── Validations (nested under a field) ───────────────────────────────────────

export function addValidation(
  businessId: string,
  formId: string,
  fieldId: string,
  body: ValidationCreate,
): Promise<Validation> {
  return apiFetch<Validation>(`${base(businessId, formId)}/${fieldId}/validations`, {
    method: "POST",
    body,
  });
}

export function deleteValidation(
  businessId: string,
  formId: string,
  fieldId: string,
  validationId: string,
): Promise<void> {
  return apiFetch<void>(
    `${base(businessId, formId)}/${fieldId}/validations/${validationId}`,
    { method: "DELETE" },
  );
}
