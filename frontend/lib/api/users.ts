import { apiFetch } from "@/lib/api/client";
import type { Page, User, UserCreate, UserUpdate } from "@/lib/types";

export function listUsers(params: { limit: number; offset: number }): Promise<Page<User>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
  });
  return apiFetch<Page<User>>(`/users?${q}`);
}

export function createUser(body: UserCreate): Promise<User> {
  return apiFetch<User>("/users", { method: "POST", body });
}

export function updateUser(userId: string, body: UserUpdate): Promise<User> {
  return apiFetch<User>(`/users/${userId}`, { method: "PATCH", body });
}

export function deleteUser(userId: string): Promise<void> {
  return apiFetch<void>(`/users/${userId}`, { method: "DELETE" });
}
