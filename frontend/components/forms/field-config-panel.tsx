"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  FieldDetail,
  FieldOption,
  FieldUpdate,
  LookupSettings,
  ValidationCreate,
} from "@/lib/types";
import { FIELD_TYPE_MAP, VALIDATION_TYPES } from "@/lib/field-types";
import * as formsApi from "@/lib/api/forms";
import * as fieldsApi from "@/lib/api/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

interface Props {
  field: FieldDetail;
  businessId: string;
  published: boolean;
  saving: boolean;
  onSave: (fieldId: string, body: FieldUpdate) => void;
  onAddValidation: (fieldId: string, body: ValidationCreate) => void;
  onDeleteValidation: (fieldId: string, validationId: string) => void;
}

function readLookup(settings: Record<string, unknown>): LookupSettings {
  const l = (settings?.lookup ?? {}) as Partial<LookupSettings>;
  return {
    source_form_id: l.source_form_id ?? "",
    display_field_key: l.display_field_key ?? "",
  };
}

export function FieldConfigPanel({
  field,
  businessId,
  published,
  saving,
  onSave,
  onAddValidation,
  onDeleteValidation,
}: Props) {
  const meta = FIELD_TYPE_MAP[field.field_type];
  const isLookup = field.field_type === "lookup";
  const [label, setLabel] = useState(field.label);
  const [placeholder, setPlaceholder] = useState(field.placeholder ?? "");
  const [helpText, setHelpText] = useState(field.help_text ?? "");
  const [required, setRequired] = useState(field.is_required);
  const [unique, setUnique] = useState(field.is_unique);
  const [columnSpan, setColumnSpan] = useState(field.column_span);
  const [options, setOptions] = useState<FieldOption[]>(field.options ?? []);
  const [lookup, setLookup] = useState<LookupSettings>(() => readLookup(field.settings));

  function save() {
    const body: FieldUpdate = {
      label,
      placeholder: placeholder || null,
      help_text: helpText || null,
      is_required: required,
      is_unique: unique,
      column_span: columnSpan,
    };
    if (meta.hasOptions) body.options = options;
    if (isLookup) body.settings = { ...field.settings, lookup };
    onSave(field.id, body);
  }

  const lookupIncomplete =
    isLookup && (!lookup.source_form_id || !lookup.display_field_key);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Field settings
        </h3>
        <Badge tone="slate">{meta.label}</Badge>
      </div>

      <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-700/50">
        <div className="text-[11px] uppercase tracking-wide text-slate-400">
          Field key (column)
        </div>
        <code className="text-xs text-slate-600 dark:text-slate-300">{field.field_key}</code>
        {published && (
          <p className="mt-1 text-[11px] text-slate-400">
            Key and type are locked after publishing.
          </p>
        )}
      </div>

      {!meta.isLayout ? (
        <>
          <Input label="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
          <Input
            label="Placeholder"
            value={placeholder}
            onChange={(e) => setPlaceholder(e.target.value)}
          />
          <Input
            label="Help text"
            value={helpText}
            onChange={(e) => setHelpText(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Width"
              value={String(columnSpan)}
              onChange={(e) => setColumnSpan(Number(e.target.value))}
              options={[
                { value: "12", label: "Full" },
                { value: "6", label: "Half" },
                { value: "4", label: "Third" },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={required}
                onChange={(e) => setRequired(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Required
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={unique}
                onChange={(e) => setUnique(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Unique values
            </label>
          </div>

          {meta.hasOptions && (
            <OptionsEditor options={options} onChange={setOptions} />
          )}

          {isLookup && (
            <LookupConfig
              businessId={businessId}
              currentFormId={field.form_id}
              value={lookup}
              onChange={setLookup}
            />
          )}
        </>
      ) : (
        <Input label="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
      )}

      <Button
        onClick={save}
        loading={saving}
        disabled={lookupIncomplete}
        className="w-full"
      >
        Save field
      </Button>

      {!meta.isLayout && (
        <ValidationEditor
          field={field}
          onAdd={onAddValidation}
          onDelete={onDeleteValidation}
        />
      )}
    </div>
  );
}

function LookupConfig({
  businessId,
  currentFormId,
  value,
  onChange,
}: {
  businessId: string;
  currentFormId: string;
  value: LookupSettings;
  onChange: (next: LookupSettings) => void;
}) {
  // Only published forms have a queryable submission table to source values from.
  const formsQ = useQuery({
    queryKey: ["forms", businessId, "published"],
    queryFn: () =>
      formsApi.listForms(businessId, { limit: 100, offset: 0, status: "published" }),
  });
  const sourceForms = (formsQ.data?.items ?? []).filter((f) => f.id !== currentFormId);

  // Data fields of the selected source form become the displayable columns.
  const sourceFieldsQ = useQuery({
    queryKey: ["fields", businessId, value.source_form_id],
    queryFn: () => fieldsApi.listFields(businessId, value.source_form_id),
    enabled: !!value.source_form_id,
  });
  const dataFields = (sourceFieldsQ.data?.items ?? []).filter(
    (f) => !FIELD_TYPE_MAP[f.field_type].isLayout,
  );

  return (
    <div className="space-y-2 rounded-lg border border-brand-200 bg-brand-50 p-2.5 dark:border-brand-500/30 dark:bg-brand-500/10">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-400">
        Lookup source
      </p>

      <Select
        label="Source form"
        value={value.source_form_id}
        onChange={(e) =>
          onChange({ source_form_id: e.target.value, display_field_key: "" })
        }
        options={[
          { value: "", label: formsQ.isLoading ? "Loading…" : "Select a form…" },
          ...sourceForms.map((f) => ({ value: f.id, label: f.name })),
        ]}
      />

      {value.source_form_id && (
        <Select
          label="Display field"
          value={value.display_field_key}
          onChange={(e) =>
            onChange({ ...value, display_field_key: e.target.value })
          }
          options={[
            {
              value: "",
              label: sourceFieldsQ.isLoading ? "Loading…" : "Select a field…",
            },
            ...dataFields.map((f) => ({ value: f.field_key, label: f.label })),
          ]}
        />
      )}

      {value.source_form_id && !sourceFieldsQ.isLoading && dataFields.length === 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          That form has no usable fields.
        </p>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Form-fillers pick from the values already submitted to the source form&apos;s
        chosen column.
      </p>
    </div>
  );
}

function slugifyValue(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function OptionsEditor({
  options,
  onChange,
}: {
  options: FieldOption[];
  onChange: (next: FieldOption[]) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Options</p>
      <div className="space-y-2">
        {options.map((o, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <input
              className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              placeholder="Label"
              value={o.label}
              onChange={(e) => {
                const next = [...options];
                const wasAuto = o.value === slugifyValue(o.label);
                next[i] = {
                  label: e.target.value,
                  value: wasAuto ? slugifyValue(e.target.value) : o.value,
                };
                onChange(next);
              }}
            />
            <input
              className="w-28 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              placeholder="value"
              value={o.value}
              onChange={(e) => {
                const next = [...options];
                next[i] = { ...o, value: e.target.value };
                onChange(next);
              }}
            />
            <button
              onClick={() => onChange(options.filter((_, j) => j !== i))}
              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              aria-label="Remove option"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      <button
        onClick={() => onChange([...options, { label: "", value: "" }])}
        className="mt-2 text-sm font-medium text-brand-600 hover:underline"
      >
        + Add option
      </button>
    </div>
  );
}

function ValidationEditor({
  field,
  onAdd,
  onDelete,
}: {
  field: FieldDetail;
  onAdd: (fieldId: string, body: ValidationCreate) => void;
  onDelete: (fieldId: string, validationId: string) => void;
}) {
  const [type, setType] = useState(VALIDATION_TYPES[0].type);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");

  const meta = VALIDATION_TYPES.find((v) => v.type === type);

  function add() {
    if (!message.trim()) return;
    onAdd(field.id, {
      validation_type: type,
      validation_value: value || null,
      error_message: message.trim(),
    });
    setValue("");
    setMessage("");
  }

  return (
    <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Validation rules
      </p>

      <div className="space-y-1.5">
        {field.validations.length === 0 && (
          <p className="text-xs text-slate-400">No rules yet.</p>
        )}
        {field.validations.map((v) => (
          <div
            key={v.id}
            className="flex items-center justify-between rounded-md bg-slate-50 px-2 py-1.5 text-xs dark:bg-slate-700/50"
          >
            <div className="min-w-0">
              <span className="font-medium text-slate-700 dark:text-slate-200">{v.validation_type}</span>
              {v.validation_value && (
                <code className="ml-1 text-slate-500 dark:text-slate-400">{v.validation_value}</code>
              )}
              <span className="block truncate text-slate-400">{v.error_message}</span>
            </div>
            <button
              onClick={() => onDelete(field.id, v.id)}
              className="ml-2 shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              aria-label="Delete rule"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
        <Select
          label="Rule"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={VALIDATION_TYPES.map((v) => ({ value: v.type, label: v.label }))}
        />
        {meta?.needsValue && (
          <Input
            label="Value"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={meta.valueHint}
          />
        )}
        <Input
          label="Error message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Must be a valid value"
        />
        <Button
          variant="secondary"
          onClick={add}
          disabled={!message.trim()}
          className="w-full"
        >
          Add rule
        </Button>
      </div>
    </div>
  );
}
