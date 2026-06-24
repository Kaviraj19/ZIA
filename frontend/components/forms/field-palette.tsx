"use client";

import { FIELD_GROUPS, FIELD_TYPES } from "@/lib/field-types";
import type { FieldType } from "@/lib/types";

export function FieldPalette({
  onAdd,
  disabled,
}: {
  onAdd: (type: FieldType) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Add field
      </h3>
      {FIELD_GROUPS.map((group) => (
        <div key={group}>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {group}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {FIELD_TYPES.filter((f) => f.group === group).map((f) => (
              <button
                key={f.type}
                onClick={() => onAdd(f.type)}
                disabled={disabled}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-brand-400 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-700/40 dark:text-slate-200 dark:hover:border-brand-500/50 dark:hover:bg-brand-500/15"
                title={f.label}
              >
                <span className="w-4 shrink-0 text-center text-slate-400">
                  {f.icon}
                </span>
                <span className="truncate">{f.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
