"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import * as widgetsApi from "@/lib/api/widgets";
import type { Widget } from "@/lib/types";
import { WIDGET_TYPE_MAP } from "@/lib/widget-types";
import {
  BarChart,
  LineChart,
  PieChart,
  EmptyChart,
  toChartData,
} from "@/components/charts/charts";

interface Props {
  businessId: string;
  dashboardId: string;
  widget: Widget;
  editMode: boolean;
  index: number;
  count: number;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
  onResize: (w: number) => void;
}

function cell(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    return new Date(v).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function WidgetCard({
  businessId,
  dashboardId,
  widget,
  editMode,
  index,
  count,
  onEdit,
  onDelete,
  onMove,
  onResize,
}: Props) {
  const meta = WIDGET_TYPE_MAP[widget.widget_type];

  const { data, isLoading, isError } = useQuery({
    queryKey: ["widget-data", widget.id, widget.updated_at],
    queryFn: () => widgetsApi.getWidgetData(businessId, dashboardId, widget.id),
    enabled: meta.supported,
    refetchInterval: widget.refresh_interval_s
      ? widget.refresh_interval_s * 1000
      : false,
  });

  const span = Math.min(Math.max(widget.position?.w ?? 12, 1), 12);

  return (
    <div
      className="flex flex-col rounded-xl border border-slate-200 bg-white p-4"
      style={{ gridColumn: `span ${span} / span ${span}` }}
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="text-slate-400">{meta.icon}</span>
        <h3 className="truncate text-sm font-semibold text-slate-800">
          {widget.title || meta.label}
        </h3>
        {editMode && (
          <div className="ml-auto flex items-center gap-0.5">
            <button onClick={() => onMove(-1)} disabled={index === 0}
              className="rounded px-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Move up">↑</button>
            <button onClick={() => onMove(1)} disabled={index === count - 1}
              className="rounded px-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Move down">↓</button>
            <select
              value={String(span)}
              onChange={(e) => onResize(Number(e.target.value))}
              className="rounded border border-slate-200 px-1 py-0.5 text-[11px] text-slate-500"
              aria-label="Width"
            >
              <option value="12">Full</option>
              <option value="6">½</option>
              <option value="4">⅓</option>
              <option value="3">¼</option>
            </select>
            <button onClick={onEdit}
              className="rounded px-1 text-xs text-slate-500 hover:bg-slate-100">Edit</button>
            <button onClick={onDelete}
              className="rounded px-1 text-xs text-red-500 hover:bg-red-50">✕</button>
          </div>
        )}
      </div>

      <div className="min-h-[80px] flex-1">
        {!meta.supported ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            {meta.label} widget coming soon
          </div>
        ) : widget.widget_type === "form_shortcut" ? (
          <FormShortcut businessId={businessId} config={widget.data_source_config} />
        ) : widget.widget_type === "custom_html" ? (
          <pre className="whitespace-pre-wrap break-words text-sm text-slate-600">
            {String(widget.data_source_config.html ?? "")}
          </pre>
        ) : isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Loading…
          </div>
        ) : isError ? (
          <div className="flex h-full items-center justify-center text-sm text-red-500">
            Failed to load
          </div>
        ) : (
          <WidgetBody widget={widget} data={data?.data} cell={cell} />
        )}
      </div>
    </div>
  );
}

function WidgetBody({
  widget,
  data,
  cell,
}: {
  widget: Widget;
  data: unknown;
  cell: (v: unknown) => string;
}) {
  switch (widget.widget_type) {
    case "stat_card":
      return (
        <div className="flex h-full items-center">
          <span className="text-4xl font-bold text-slate-900">
            {typeof data === "number" ? data.toLocaleString() : cell(data)}
          </span>
        </div>
      );
    case "bar_chart":
      return <BarChart data={toChartData(data)} />;
    case "line_chart":
      return <LineChart data={toChartData(data)} />;
    case "pie_chart":
      return <PieChart data={toChartData(data)} />;
    case "table":
    case "recent_submissions": {
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      if (rows.length === 0) return <EmptyChart />;
      const cols = Object.keys(rows[0]);
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-slate-400">
              <tr>
                {cols.map((c) => (
                  <th key={c} className="px-2 py-1 font-medium">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i}>
                  {cols.map((c) => (
                    <td key={c} className="max-w-[160px] truncate px-2 py-1 text-slate-600">
                      {cell(r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    default:
      return <EmptyChart />;
  }
}

function FormShortcut({
  businessId,
  config,
}: {
  businessId: string;
  config: Record<string, unknown>;
}) {
  const formId = config.form_id ? String(config.form_id) : null;
  const label = String(config.button_label ?? "Open form");
  if (!formId)
    return <p className="text-sm text-slate-400">No form configured.</p>;
  return (
    <div className="flex h-full items-center">
      <Link
        href={`/businesses/${businessId}/forms/${formId}/submit`}
        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        {label}
      </Link>
    </div>
  );
}
