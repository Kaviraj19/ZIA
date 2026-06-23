"use client";

import { useParams } from "next/navigation";
import { WorkspaceNav } from "@/components/workspace-nav";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { businessId } = useParams<{ businessId: string }>();

  return (
    <div className="-mx-4 -my-8">
      <WorkspaceNav businessId={businessId} />
      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
    </div>
  );
}
