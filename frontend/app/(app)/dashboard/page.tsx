"use client";

import { useAuthStore } from "@/lib/stores/auth-store";

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">
        Welcome{user?.first_name ? `, ${user.first_name}` : ""}
      </h1>
      <p className="mt-2 text-slate-600">
        You are signed in as <span className="font-medium">{user?.email}</span>.
      </p>

      <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm text-slate-500">
          F1 (Foundation &amp; Auth) is complete. Super-admin and business
          management screens land in F2 and F3.
        </p>
      </div>
    </div>
  );
}
