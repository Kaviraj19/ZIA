import { apiFetch } from "@/lib/api/client";
import type { MessageResponse, Notification, Page } from "@/lib/types";

export function listNotifications(params: {
  limit: number;
  offset: number;
  unreadOnly?: boolean;
}): Promise<Page<Notification>> {
  const q = new URLSearchParams({
    limit: String(params.limit),
    offset: String(params.offset),
    unread_only: String(params.unreadOnly ?? false),
  });
  return apiFetch<Page<Notification>>(`/notifications?${q}`);
}

export function markRead(notificationId: string): Promise<Notification> {
  return apiFetch<Notification>(`/notifications/${notificationId}/read`, {
    method: "POST",
  });
}

export function markAllRead(): Promise<MessageResponse> {
  return apiFetch<MessageResponse>("/notifications/read-all", { method: "POST" });
}
