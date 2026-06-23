import type { CapabilityFlags } from "@/lib/types";

export const CAPABILITIES: {
  key: keyof CapabilityFlags;
  label: string;
  description: string;
}[] = [
  {
    key: "can_manage_members",
    label: "Manage members & roles",
    description: "Create roles and assign business members.",
  },
  {
    key: "can_manage_forms",
    label: "Manage forms",
    description: "Build, publish, and configure forms.",
  },
  {
    key: "can_manage_dashboards",
    label: "Manage dashboards",
    description: "Create dashboards and widgets.",
  },
  {
    key: "can_view_analytics",
    label: "View analytics & audit",
    description: "Read audit logs and analytics.",
  },
  {
    key: "can_manage_workflows",
    label: "Manage workflows",
    description: "Configure automation (reserved).",
  },
  {
    key: "can_manage_settings",
    label: "Manage settings",
    description: "Edit business settings (reserved).",
  },
];

export const DEFAULT_CAPABILITIES: CapabilityFlags = {
  can_manage_members: true,
  can_manage_forms: true,
  can_manage_dashboards: true,
  can_view_analytics: true,
  can_manage_workflows: false,
  can_manage_settings: false,
};
