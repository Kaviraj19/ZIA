"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";

/**
 * Super-admin-only section guard. The sidebar already hides these links for
 * platform users; this stops direct URL navigation too.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (user && user.platform_role !== "super_admin") {
      router.replace("/dashboard");
    }
  }, [user, router]);

  if (!user || user.platform_role !== "super_admin") return null;

  return <>{children}</>;
}
