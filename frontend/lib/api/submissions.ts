import { apiFetch } from "@/lib/api/client";
import type { Page, Submission, SubmissionCreate } from "@/lib/types";

function base(businessId: string, formId: string) {
  return `/businesses/${businessId}/forms/${formId}/submissions`;
}

export function submitForm(
  businessId: string,
  formId: string,
  body: SubmissionCreate,
): Promise<Submission> {
  return apiFetch<Submission>(base(businessId, formId), { method: "POST", body });
}

export function listSubmissions(
  businessId: string,
  formId: string,
  params: { limit: number; offset: number },
): Promise<Page<Submission>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<Submission>>(`${base(businessId, formId)}?${q}`);
}

export function getSubmission(
  businessId: string,
  formId: string,
  submissionId: string,
): Promise<Submission> {
  return apiFetch<Submission>(`${base(businessId, formId)}/${submissionId}`);
}
