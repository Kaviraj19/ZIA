"use client";

import { useAuth } from "@/lib/hooks/use-auth";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";

export function TopBar() {
  const { logout } = useAuth();
  const user = useAuthStore((s) => s.user);
  const effectiveRole = useAuthStore((s) => s.effectiveRole);

  const displayName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.email ||
    "User";

  const roleLabel =
    effectiveRole === "super_admin"
      ? "Super Admin"
      : effectiveRole === "business_member"
        ? "Member"
        : "Platform User";

  return (
    <header className="border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl items-center justify-end px-4 py-3">
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <NotificationBell />
          <div className="text-right">
            <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{displayName}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{roleLabel}</div>
          </div>
          <Button variant="secondary" onClick={() => void logout()}>
            Log out
          </Button>
        </div>
      </div>
    </header>
  );
}
