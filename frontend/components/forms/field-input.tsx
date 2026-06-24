"use client";

import { useQuery } from "@tanstack/react-query";
import type { FormField, LookupSettings } from "@/lib/types";
import * as formsApi from "@/lib/api/forms";

interface FieldInputProps {
  field: FormField;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  error?: string;
  /** Required for lookup fields — used to fetch source-form values. */
  businessId?: string;
}

const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800/60 dark:disabled:text-slate-500";

/**
 * Renders the control for a single form field. Layout fields (section_header,
 * divider) render structural elements instead of inputs. Used by the form
 * preview (disabled) and the submission renderer (interactive).
 */
export function FieldInput({
  field,
  value,
  onChange,
  disabled,
  error,
  businessId,
}: FieldInputProps) {
  const t = field.field_type;

  // ── Layout-only fields ──────────────────────────────────────────────────────
  if (t === "section_header") {
    return (
      <div className="pt-2">
        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{field.label}</h3>
        {field.help_text && (
          <p className="text-sm text-slate-500 dark:text-slate-400">{field.help_text}</p>
        )}
      </div>
    );
  }
  if (t === "divider") {
    return <hr className="my-2 border-slate-200 dark:border-slate-700" />;
  }

  const options = field.options ?? [];
  const str = (value ?? "") as string;

  function control() {
    switch (t) {
      case "textarea":
      case "signature":
        return (
          <textarea
            className={inputCls}
            rows={3}
            value={str}
            placeholder={field.placeholder ?? ""}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        );
      case "number":
      case "decimal":
        return (
          <input
            type="number"
            step={t === "decimal" ? "any" : "1"}
            className={inputCls}
            value={str}
            placeholder={field.placeholder ?? ""}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        );
      case "rating":
      case "slider":
        return (
          <input
            type="number"
            className={inputCls}
            value={str}
            placeholder={t === "rating" ? "1–5" : ""}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        );
      case "email":
        return (
          <input type="email" className={inputCls} value={str}
            placeholder={field.placeholder ?? "you@example.com"} disabled={disabled}
            onChange={(e) => onChange(e.target.value)} />
        );
      case "phone":
        return (
          <input type="tel" className={inputCls} value={str}
            placeholder={field.placeholder ?? ""} disabled={disabled}
            onChange={(e) => onChange(e.target.value)} />
        );
      case "url":
        return (
          <input type="url" className={inputCls} value={str}
            placeholder={field.placeholder ?? "https://"} disabled={disabled}
            onChange={(e) => onChange(e.target.value)} />
        );
      case "date":
        return <input type="date" className={inputCls} value={str} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} />;
      case "time":
        return <input type="time" className={inputCls} value={str} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} />;
      case "datetime":
        return <input type="datetime-local" className={inputCls} value={str} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} />;
      case "select":
        return (
          <select className={inputCls} value={str} disabled={disabled}
            onChange={(e) => onChange(e.target.value)}>
            <option value="">Select…</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        );
      case "multiselect":
      case "checkbox": {
        const arr = Array.isArray(value) ? (value as string[]) : [];
        return (
          <div className="space-y-1.5">
            {options.map((o) => (
              <label key={o.value} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={arr.includes(o.value)}
                  disabled={disabled}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...arr, o.value]
                      : arr.filter((v) => v !== o.value);
                    onChange(next);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                {o.label}
              </label>
            ))}
            {options.length === 0 && (
              <p className="text-xs text-slate-400">No options configured.</p>
            )}
          </div>
        );
      }
      case "radio":
        return (
          <div className="space-y-1.5">
            {options.map((o) => (
              <label key={o.value} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="radio"
                  name={field.id}
                  checked={str === o.value}
                  disabled={disabled}
                  onChange={() => onChange(o.value)}
                  className="h-4 w-4 border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                {o.label}
              </label>
            ))}
            {options.length === 0 && (
              <p className="text-xs text-slate-400">No options configured.</p>
            )}
          </div>
        );
      case "file":
      case "image":
        return (
          <input
            type="file"
            accept={t === "image" ? "image/*" : undefined}
            className={inputCls}
            disabled={disabled}
            onChange={(e) => onChange(e.target.files?.[0]?.name ?? "")}
          />
        );
      case "location":
        return (
          <input
            className={inputCls}
            value={str}
            placeholder="lat, lng"
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        );
      case "lookup":
        return (
          <LookupSelect
            field={field}
            value={str}
            onChange={onChange}
            disabled={disabled}
            businessId={businessId}
          />
        );
      default:
        return (
          <input className={inputCls} value={str} placeholder={field.placeholder ?? ""}
            disabled={disabled} onChange={(e) => onChange(e.target.value)} />
        );
    }
  }

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {field.label}
        {field.is_required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
      {control()}
      {field.help_text && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{field.help_text}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/**
 * Lookup control: a dropdown populated from a source form's submitted values.
 * In preview (no businessId / disabled) it renders the current value statically,
 * since there's no business context to query against.
 */
function LookupSelect({
  field,
  value,
  onChange,
  disabled,
  businessId,
}: {
  field: FormField;
  value: string;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  businessId?: string;
}) {
  const lookup = (field.settings?.lookup ?? {}) as Partial<LookupSettings>;
  const configured = !!lookup.source_form_id && !!lookup.display_field_key;
  const ready = configured && !!businessId && !disabled;

  const valuesQ = useQuery({
    queryKey: ["lookup-values", businessId, lookup.source_form_id, lookup.display_field_key],
    queryFn: () =>
      formsApi.listLookupValues(
        businessId as string,
        lookup.source_form_id as string,
        lookup.display_field_key as string,
      ),
    enabled: ready,
  });

  if (!configured) {
    return <p className="text-xs text-slate-400">Lookup source not configured yet.</p>;
  }

  const fetched = valuesQ.data ?? [];
  // Keep the current value selectable even if it's no longer in the source list.
  const options = value && !fetched.includes(value) ? [value, ...fetched] : fetched;

  return (
    <select
      className={inputCls}
      value={value}
      disabled={disabled || valuesQ.isLoading}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{valuesQ.isLoading ? "Loading…" : "Select…"}</option>
      {options.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
}
