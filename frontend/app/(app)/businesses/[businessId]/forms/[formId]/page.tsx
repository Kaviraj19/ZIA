"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as formsApi from "@/lib/api/forms";
import * as fieldsApi from "@/lib/api/fields";
import { ApiError } from "@/lib/api/client";
import type {
  FieldCreate,
  FieldDetail,
  FieldType,
  FieldUpdate,
  ValidationCreate,
} from "@/lib/types";
import { FIELD_TYPE_MAP } from "@/lib/field-types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FullPageSpinner } from "@/components/ui/spinner";
import { FieldPalette } from "@/components/forms/field-palette";
import { FieldConfigPanel } from "@/components/forms/field-config-panel";
import { FormPreview } from "@/components/forms/form-preview";
import { PublishDialog } from "@/components/forms/publish-dialog";
import { VersionHistory } from "@/components/forms/version-history";
import { AccessRulesPanel } from "@/components/forms/access-rules-panel";

function uniqueKey(base: string, existing: Set<string>): string {
  const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "field";
  if (!existing.has(slug)) return slug;
  let n = 2;
  while (existing.has(`${slug}_${n}`)) n++;
  return `${slug}_${n}`;
}

export default function FormEditorPage() {
  const { businessId, formId } = useParams<{ businessId: string; formId: string }>();
  const qc = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [showAccess, setShowAccess] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [deletingField, setDeletingField] = useState<FieldDetail | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const formQ = useQuery({
    queryKey: ["form", businessId, formId],
    queryFn: () => formsApi.getForm(businessId, formId),
  });
  const fieldsQ = useQuery({
    queryKey: ["fields", businessId, formId],
    queryFn: () => fieldsApi.listFields(businessId, formId),
  });

  const fields = useMemo(
    () => [...(fieldsQ.data?.items ?? [])].sort((a, b) => a.display_order - b.display_order),
    [fieldsQ.data],
  );
  const selected = fields.find((f) => f.id === selectedId) ?? null;
  const everPublished = !!formQ.data?.submission_table_name;
  const dataFieldCount = fields.filter((f) => !FIELD_TYPE_MAP[f.field_type].isLayout).length;

  // Fields frozen into the active published version have a typed column (and
  // possibly data), so they can't be deleted. Newly-added draft fields can.
  const versionsQ = useQuery({
    queryKey: ["versions", businessId, formId],
    queryFn: () => formsApi.listVersions(businessId, formId),
    enabled: everPublished,
  });
  const publishedKeys = useMemo(() => {
    const active = versionsQ.data?.find((v) => v.is_active);
    const snapshotFields =
      (active?.schema_snapshot as {
        fields?: { field_key: string; is_data_field?: boolean }[];
      })?.fields ?? [];
    return new Set(
      snapshotFields.filter((f) => f.is_data_field).map((f) => f.field_key),
    );
  }, [versionsQ.data]);

  const invalidateFields = () =>
    qc.invalidateQueries({ queryKey: ["fields", businessId, formId] });
  const invalidateForm = () =>
    qc.invalidateQueries({ queryKey: ["form", businessId, formId] });

  const addMut = useMutation({
    mutationFn: (type: FieldType) => {
      const meta = FIELD_TYPE_MAP[type];
      const keys = new Set(fields.map((f) => f.field_key));
      const body: FieldCreate = {
        label: meta.label,
        field_type: type,
        field_key: uniqueKey(meta.label, keys),
        display_order: fields.length,
        column_span: 12,
      };
      return fieldsApi.createField(businessId, formId, body);
    },
    onSuccess: async (created) => {
      await invalidateFields();
      setSelectedId(created.id);
    },
  });

  const updateMut = useMutation({
    mutationFn: ({ fieldId, body }: { fieldId: string; body: FieldUpdate }) =>
      fieldsApi.updateField(businessId, formId, fieldId, body),
    onSuccess: invalidateFields,
  });

  const deleteMut = useMutation({
    mutationFn: (fieldId: string) => fieldsApi.deleteField(businessId, formId, fieldId),
    onSuccess: () => {
      invalidateFields();
      setDeletingField(null);
      setDeleteError(null);
      setSelectedId(null);
    },
    onError: (e) =>
      setDeleteError(e instanceof ApiError ? e.message : "Failed to delete field."),
  });

  const addValMut = useMutation({
    mutationFn: ({ fieldId, body }: { fieldId: string; body: ValidationCreate }) =>
      fieldsApi.addValidation(businessId, formId, fieldId, body),
    onSuccess: invalidateFields,
  });
  const delValMut = useMutation({
    mutationFn: ({ fieldId, validationId }: { fieldId: string; validationId: string }) =>
      fieldsApi.deleteValidation(businessId, formId, fieldId, validationId),
    onSuccess: invalidateFields,
  });

  const publishMut = useMutation({
    mutationFn: (changelog: string) =>
      formsApi.publishForm(businessId, formId, changelog || null),
    onSuccess: () => {
      invalidateForm();
      invalidateFields();
      qc.invalidateQueries({ queryKey: ["versions", businessId, formId] });
      setShowPublish(false);
    },
    onError: (e) =>
      setPublishError(e instanceof ApiError ? e.message : "Publish failed."),
  });

  async function reorder(index: number, dir: -1 | 1) {
    const a = fields[index];
    const b = fields[index + dir];
    if (!a || !b) return;
    await Promise.all([
      fieldsApi.updateField(businessId, formId, a.id, { display_order: b.display_order }),
      fieldsApi.updateField(businessId, formId, b.id, { display_order: a.display_order }),
    ]);
    invalidateFields();
  }

  if (formQ.isLoading) return <FullPageSpinner />;
  if (formQ.isError || !formQ.data)
    return <p className="text-sm text-red-600">Failed to load form.</p>;

  const form = formQ.data;

  return (
    <div>
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link
          href={`/businesses/${businessId}/forms`}
          className="text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          ← Forms
        </Link>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">{form.name}</h1>
        <Badge tone={form.status === "published" ? "green" : "slate"}>
          {form.status}
        </Badge>
        {everPublished && (
          <span className="text-xs text-slate-400">v{form.current_version}</span>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={() => setPreview(true)}>
            Preview
          </Button>
          <Button variant="secondary" onClick={() => setShowAccess(true)}>
            Access
          </Button>
          <Button variant="secondary" onClick={() => setShowVersions(true)}>
            Versions
          </Button>
          <Button
            onClick={() => {
              setPublishError(null);
              setShowPublish(true);
            }}
          >
            Publish
          </Button>
        </div>
      </div>

      {/* 3-column builder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr_320px]">
        {/* Palette */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
          <FieldPalette onAdd={(t) => addMut.mutate(t)} disabled={addMut.isPending} />
        </div>

        {/* Canvas */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
          {fieldsQ.isLoading && <p className="text-sm text-slate-400">Loading…</p>}
          {!fieldsQ.isLoading && fields.length === 0 && (
            <div className="flex h-48 items-center justify-center text-center text-sm text-slate-400">
              Add fields from the palette to start building.
            </div>
          )}
          <ul className="space-y-2">
            {fields.map((f, i) => {
              const meta = FIELD_TYPE_MAP[f.field_type];
              const active = f.id === selectedId;
              return (
                <li key={f.id}>
                  <div
                    onClick={() => setSelectedId(f.id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${
                      active
                        ? "border-brand-400 bg-brand-50 dark:border-brand-500/50 dark:bg-brand-500/15"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/50"
                    }`}
                  >
                    <span className="w-4 text-center text-xs text-slate-400">
                      {meta.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {f.label}
                        {f.is_required && <span className="ml-0.5 text-red-500">*</span>}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {meta.label}
                        {!meta.isLayout && ` · ${f.field_key}`}
                        {f.validations.length > 0 &&
                          ` · ${f.validations.length} rule(s)`}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          reorder(i, -1);
                        }}
                        disabled={i === 0}
                        className="rounded px-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-600"
                        aria-label="Move up"
                      >
                        ↑
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          reorder(i, 1);
                        }}
                        disabled={i === fields.length - 1}
                        className="rounded px-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-600"
                        aria-label="Move down"
                      >
                        ↓
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteError(null);
                          setDeletingField(f);
                        }}
                        disabled={publishedKeys.has(f.field_key)}
                        title={
                          publishedKeys.has(f.field_key)
                            ? "This field is in a published version and can't be deleted"
                            : "Delete field"
                        }
                        className="rounded px-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                        aria-label="Delete field"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Config */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
          {selected ? (
            <FieldConfigPanel
              key={selected.id}
              field={selected}
              businessId={businessId}
              published={everPublished}
              saving={updateMut.isPending}
              onSave={(fieldId, body) => updateMut.mutate({ fieldId, body })}
              onAddValidation={(fieldId, body) => addValMut.mutate({ fieldId, body })}
              onDeleteValidation={(fieldId, validationId) =>
                delValMut.mutate({ fieldId, validationId })
              }
            />
          ) : (
            <p className="px-2 py-8 text-center text-sm text-slate-400">
              Select a field to edit its settings.
            </p>
          )}
        </div>
      </div>

      {/* Modals */}
      {preview && (
        <FormPreview
          name={form.name}
          fields={fields}
          businessId={businessId}
          onClose={() => setPreview(false)}
        />
      )}
      {showAccess && (
        <AccessRulesPanel
          businessId={businessId}
          formId={formId}
          onClose={() => setShowAccess(false)}
        />
      )}
      {showVersions && (
        <VersionHistory
          businessId={businessId}
          formId={formId}
          onClose={() => setShowVersions(false)}
        />
      )}
      {showPublish && (
        <PublishDialog
          dataFieldCount={dataFieldCount}
          publishing={publishMut.isPending}
          error={publishError}
          onPublish={(changelog) => publishMut.mutate(changelog)}
          onClose={() => setShowPublish(false)}
        />
      )}

      <ConfirmDialog
        open={!!deletingField}
        title="Delete field"
        message={
          deleteError ?? `Delete "${deletingField?.label}"? This can't be undone.`
        }
        loading={deleteMut.isPending}
        onCancel={() => {
          setDeletingField(null);
          setDeleteError(null);
        }}
        onConfirm={() => deletingField && deleteMut.mutate(deletingField.id)}
      />
    </div>
  );
}
