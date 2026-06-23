"use client";

import { useAuth } from "@/lib/hooks/use-auth";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notification-bell";

export function TopBar() {
  const { logout } = useAuth();
  const user = useAuthStore((s) => s.user);

  const displayName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.email ||
    "User";

  const roleLabel =
    user?.platform_role === "super_admin" ? "Super Admin" : "Platform User";

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <span className="text-lg font-bold text-slate-900">ZIA</span>

        <div className="flex items-center gap-4">
          <NotificationBell />
          <div className="text-right">
            <div className="text-sm font-medium text-slate-800">{displayName}</div>
            <div className="text-xs text-slate-500">{roleLabel}</div>
          </div>
          <Button variant="secondary" onClick={() => void logout()}>
            Log out
          </Button>
        </div>
      </div>
    </header>
  );
}
