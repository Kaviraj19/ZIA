"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";
import { FullPageSpinner } from "@/components/ui/spinner";

/**
 * Root entry. Waits for bootstrap, then routes to the app or the login page.
 */
export default function RootPage() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);

  useEffect(() => {
    if (status === "authenticated") router.replace("/dashboard");
    else if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  return <FullPageSpinner />;
}
