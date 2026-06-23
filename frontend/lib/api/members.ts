import { apiFetch } from "@/lib/api/client";
import type {
  Member,
  MemberCreate,
  MemberDetail,
  MemberUpdate,
  Page,
} from "@/lib/types";

export function listMembers(
  businessId: string,
  params: { limit: number; offset: number },
): Promise<Page<MemberDetail>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<MemberDetail>>(`/businesses/${businessId}/members?${q}`);
}

export function createMember(
  businessId: string,
  body: MemberCreate,
): Promise<Member> {
  return apiFetch<Member>(`/businesses/${businessId}/members`, {
    method: "POST",
    body,
  });
}

export function updateMember(
  businessId: string,
  memberId: string,
  body: MemberUpdate,
): Promise<Member> {
  return apiFetch<Member>(`/businesses/${businessId}/members/${memberId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteMember(businessId: string, memberId: string): Promise<void> {
  return apiFetch<void>(`/businesses/${businessId}/members/${memberId}`, {
    method: "DELETE",
  });
}
