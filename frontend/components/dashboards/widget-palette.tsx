"use client";

import { WIDGET_TYPES } from "@/lib/widget-types";
import type { WidgetType } from "@/lib/types";

export function WidgetPalette({ onAdd }: { onAdd: (type: WidgetType) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {WIDGET_TYPES.map((w) => (
        <button
          key={w.type}
          onClick={() => onAdd(w.type)}
          disabled={!w.supported}
          className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-3 text-center text-xs font-medium text-slate-700 transition-colors hover:border-brand-400 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40"
          title={w.supported ? w.label : `${w.label} (coming soon)`}
        >
          <span className="text-lg text-slate-400">{w.icon}</span>
          {w.label}
        </button>
      ))}
    </div>
  );
}
