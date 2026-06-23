"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as widgetsApi from "@/lib/api/widgets";
import * as formsApi from "@/lib/api/forms";
import * as fieldsApi from "@/lib/api/fields";
import { ApiError } from "@/lib/api/client";
import type { Widget, WidgetType } from "@/lib/types";
import { WIDGET_TYPE_MAP, AGGREGATES, GROUP_BY, PERIODS } from "@/lib/widget-types";
import { FIELD_TYPE_MAP } from "@/lib/field-types";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface Props {
  businessId: string;
  dashboardId: string;
  widgetType: WidgetType;
  widget?: Widget;
  onClose: () => void;
  onDone: () => void;
}

export function WidgetConfigModal({
  businessId,
  dashboardId,
  widgetType,
  widget,
  onClose,
  onDone,
}: Props) {
  const meta = WIDGET_TYPE_MAP[widgetType];
  const cfg = (widget?.data_source_config ?? {}) as Record<string, unknown>;
  const filter = (cfg.filter ?? {}) as Record<string, unknown>;

  const [title, setTitle] = useState(widget?.title ?? meta.label);
  const [source, setSource] = useState<string>(
    widget?.data_source_type ?? meta.sources[0] ?? "",
  );
  const [formId, setFormId] = useState(String(cfg.form_id ?? ""));
  const [aggregate, setAggregate] = useState(String(cfg.aggregate ?? "count"));
  const [aggColumn, setAggColumn] = useState(String(cfg.agg_column ?? ""));
  const [groupBy, setGroupBy] = useState(String(cfg.group_by ?? ""));
  const [dateField, setDateField] = useState(String(cfg.date_field ?? "created_at"));
  const [groupColumn, setGroupColumn] = useState(String(cfg.group_column ?? "status"));
  const [columns, setColumns] = useState<string[]>(
    Array.isArray(cfg.columns) ? (cfg.columns as string[]) : [],
  );
  const [limit, setLimit] = useState(String(cfg.limit ?? 20));
  const [period, setPeriod] = useState(String(filter.period ?? ""));
  const [eventType, setEventType] = useState(String(cfg.event_type ?? ""));
  const [html, setHtml] = useState(String(cfg.html ?? ""));
  const [buttonLabel, setButtonLabel] = useState(String(cfg.button_label ?? "Open form"));
  const [refresh, setRefresh] = useState(String(widget?.refresh_interval_s ?? ""));
  const [error, setError] = useState<string | null>(null);

  const formsQ = useQuery({
    queryKey: ["forms", businessId, "published"],
    queryFn: () => formsApi.listForms(businessId, { limit: 100, offset: 0, status: "published" }),
    enabled: meta.needsData || widgetType === "form_shortcut",
  });

  const fieldsQ = useQuery({
    queryKey: ["fields", businessId, formId],
    queryFn: () => fieldsApi.listFields(businessId, formId),
    enabled: !!formId,
  });

  const dataFields = useMemo(
    () =>
      (fieldsQ.data?.items ?? []).filter(
        (f) => !FIELD_TYPE_MAP[f.field_type].isLayout,
      ),
    [fieldsQ.data],
  );

  const formOptions = [
    { value: "", label: "Select a form…" },
    ...(formsQ.data?.items ?? []).map((f) => ({ value: f.id, label: f.name })),
  ];

  function buildConfig(): Record<string, unknown> {
    if (widgetType === "custom_html") return { html };
    if (widgetType === "form_shortcut") return { form_id: formId, button_label: buttonLabel };

    const base: Record<string, unknown> = {};
    if (period) base.filter = { period };

    if (source === "business_events") {
      if (eventType) base.event_type = eventType;
      if (groupBy) base.group_by = groupBy;
      return base;
    }

    // form_submissions
    base.form_id = formId;
    switch (widgetType) {
      case "stat_card":
        base.aggregate = aggregate;
        if (aggregate !== "count" && aggColumn) base.agg_column = aggColumn;
        break;
      case "bar_chart":
      case "line_chart":
        base.aggregate = aggregate;
        if (groupBy) base.group_by = groupBy;
        base.date_field = dateField;
        if (aggregate !== "count" && aggColumn) base.agg_column = aggColumn;
        break;
      case "pie_chart":
        base.group_column = groupColumn;
        break;
      case "table":
      case "recent_submissions":
        if (columns.length) base.columns = columns;
        base.limit = Number(limit) || 20;
        break;
    }
    return base;
  }

  const mut = useMutation({
    mutationFn: () => {
      const body = {
        title: title || null,
        data_source_type: meta.needsData ? source || null : null,
        data_source_config: buildConfig(),
        refresh_interval_s: refresh ? Number(refresh) : null,
        position: widget?.position ?? { w: 12, y: Date.now() },
      };
      return widget
        ? widgetsApi.updateWidget(businessId, dashboardId, widget.id, body)
        : widgetsApi.createWidget(businessId, dashboardId, {
            widget_type: widgetType,
            ...body,
          });
    },
    onSuccess: onDone,
    onError: (e) =>
      setError(e instanceof ApiError ? e.message : "Failed to save widget."),
  });

  const needsForm = meta.needsData && source === "form_submissions";
  const showAggColumn =
    (widgetType === "stat_card" || widgetType === "bar_chart" || widgetType === "line_chart") &&
    aggregate !== "count";

  return (
    <Modal
      open
      onClose={onClose}
      title={`${widget ? "Edit" : "Add"} ${meta.label}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mut.isPending}>
            Cancel
          </Button>
          <Button onClick={() => mut.mutate()} loading={mut.isPending}>
            {widget ? "Save" : "Add widget"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />

        {widgetType === "custom_html" && (
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-700">Content</label>
            <textarea
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              rows={4}
              value={html}
              onChange={(e) => setHtml(e.target.value)}
            />
          </div>
        )}

        {(meta.needsData || widgetType === "form_shortcut") && meta.sources.length > 1 && (
          <Select
            label="Data source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            options={meta.sources.map((s) => ({
              value: s,
              label: s === "form_submissions" ? "Form submissions" : "Business events",
            }))}
          />
        )}

        {/* Business events */}
        {meta.needsData && source === "business_events" && (
          <>
            <Input label="Event type" value={eventType}
              onChange={(e) => setEventType(e.target.value)} placeholder="form.submitted" />
            {widgetType !== "stat_card" && (
              <Select label="Group by" value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
                options={GROUP_BY.map((g) => ({ value: g, label: g || "Type" }))} />
            )}
          </>
        )}

        {/* Form picker (form_submissions + form_shortcut) */}
        {(needsForm || widgetType === "form_shortcut") && (
          <Select label="Form" value={formId}
            onChange={(e) => setFormId(e.target.value)} options={formOptions} />
        )}

        {widgetType === "form_shortcut" && (
          <Input label="Button label" value={buttonLabel}
            onChange={(e) => setButtonLabel(e.target.value)} />
        )}

        {/* stat_card */}
        {needsForm && widgetType === "stat_card" && (
          <Select label="Aggregate" value={aggregate}
            onChange={(e) => setAggregate(e.target.value)}
            options={AGGREGATES.map((a) => ({ value: a, label: a }))} />
        )}

        {/* bar/line */}
        {needsForm && (widgetType === "bar_chart" || widgetType === "line_chart") && (
          <>
            <Select label="Group by" value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              options={GROUP_BY.map((g) => ({ value: g, label: g || "None" }))} />
            <Select label="Aggregate" value={aggregate}
              onChange={(e) => setAggregate(e.target.value)}
              options={AGGREGATES.map((a) => ({ value: a, label: a }))} />
          </>
        )}

        {/* agg column for sum/avg/min/max */}
        {needsForm && showAggColumn && (
          <Select label="Column" value={aggColumn}
            onChange={(e) => setAggColumn(e.target.value)}
            options={[
              { value: "", label: "Select column…" },
              ...dataFields.map((f) => ({ value: f.field_key, label: f.label })),
            ]} />
        )}

        {/* pie */}
        {needsForm && widgetType === "pie_chart" && (
          <Select label="Group by column" value={groupColumn}
            onChange={(e) => setGroupColumn(e.target.value)}
            options={[
              { value: "status", label: "status" },
              ...dataFields.map((f) => ({ value: f.field_key, label: f.label })),
            ]} />
        )}

        {/* table / recent */}
        {needsForm && (widgetType === "table" || widgetType === "recent_submissions") && (
          <>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Columns</p>
              <div className="grid grid-cols-2 gap-1.5">
                {dataFields.map((f) => (
                  <label key={f.id} className="flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={columns.includes(f.field_key)}
                      onChange={(e) =>
                        setColumns((prev) =>
                          e.target.checked
                            ? [...prev, f.field_key]
                            : prev.filter((c) => c !== f.field_key),
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    {f.label}
                  </label>
                ))}
              </div>
              {dataFields.length === 0 && (
                <p className="text-xs text-slate-400">
                  Pick a form to choose columns (defaults shown otherwise).
                </p>
              )}
            </div>
            <Input label="Row limit" type="number" value={limit}
              onChange={(e) => setLimit(e.target.value)} />
          </>
        )}

        {/* Period filter for data widgets */}
        {needsForm && widgetType !== "stat_card" && (
          <Select label="Period" value={period}
            onChange={(e) => setPeriod(e.target.value)} options={PERIODS} />
        )}
        {needsForm && widgetType === "stat_card" && (
          <Select label="Period" value={period}
            onChange={(e) => setPeriod(e.target.value)} options={PERIODS} />
        )}

        {/* Auto-refresh for data widgets */}
        {meta.needsData && (
          <Input label="Auto-refresh (seconds, ≥10; blank = off)" type="number"
            value={refresh} onChange={(e) => setRefresh(e.target.value)} placeholder="off" />
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
