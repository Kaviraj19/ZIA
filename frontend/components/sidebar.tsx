"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";

interface NavItem {
  href: string;
  label: string;
  superAdminOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Home" },
  { href: "/businesses", label: "My Businesses" },
  { href: "/admin/users", label: "Platform Users", superAdminOnly: true },
  { href: "/admin/businesses", label: "All Businesses", superAdminOnly: true },
  { href: "/admin/audit", label: "Audit Log", superAdminOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isSuperAdmin = user?.platform_role === "super_admin";

  const items = NAV.filter((i) => !i.superAdminOnly || isSuperAdmin);

  return (
    <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white md:block">
      <div className="px-4 py-5">
        <span className="text-lg font-bold text-slate-900">ZIA</span>
        {isSuperAdmin && (
          <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700">
            Admin
          </span>
        )}
      </div>
      <nav className="space-y-1 px-2">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
