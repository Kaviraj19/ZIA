import type { WidgetType } from "@/lib/types";

export interface WidgetTypeMeta {
  type: WidgetType;
  label: string;
  icon: string;
  // false → layout/shortcut widget that doesn't run a DB query
  needsData: boolean;
  // which data sources make sense (first is the default)
  sources: ("form_submissions" | "business_events")[];
  supported: boolean; // rendered by the frontend (vs. placeholder)
}

export const WIDGET_TYPES: WidgetTypeMeta[] = [
  { type: "stat_card", label: "Stat card", icon: "▣", needsData: true, sources: ["form_submissions", "business_events"], supported: true },
  { type: "bar_chart", label: "Bar chart", icon: "▮", needsData: true, sources: ["form_submissions", "business_events"], supported: true },
  { type: "line_chart", label: "Line chart", icon: "📈", needsData: true, sources: ["form_submissions", "business_events"], supported: true },
  { type: "pie_chart", label: "Pie chart", icon: "◔", needsData: true, sources: ["form_submissions"], supported: true },
  { type: "table", label: "Table", icon: "▦", needsData: true, sources: ["form_submissions"], supported: true },
  { type: "recent_submissions", label: "Recent submissions", icon: "≣", needsData: true, sources: ["form_submissions"], supported: true },
  { type: "form_shortcut", label: "Form shortcut", icon: "➜", needsData: false, sources: [], supported: true },
  { type: "custom_html", label: "Custom HTML", icon: "</>", needsData: false, sources: [], supported: true },
  { type: "calendar", label: "Calendar", icon: "📅", needsData: true, sources: ["form_submissions"], supported: false },
  { type: "map", label: "Map", icon: "📍", needsData: true, sources: ["form_submissions"], supported: false },
];

export const WIDGET_TYPE_MAP: Record<WidgetType, WidgetTypeMeta> = Object.fromEntries(
  WIDGET_TYPES.map((w) => [w.type, w]),
) as Record<WidgetType, WidgetTypeMeta>;

export const AGGREGATES = ["count", "sum", "avg", "min", "max"] as const;
export const GROUP_BY = ["", "day", "week", "month"] as const;
export const PERIODS = [
  { value: "", label: "All time" },
  { value: "today", label: "Today" },
  { value: "this_week", label: "This week" },
  { value: "this_month", label: "This month" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "last_90_days", label: "Last 90 days" },
  { value: "last_year", label: "Last year" },
];
