"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as dashboardsApi from "@/lib/api/dashboards";
import * as widgetsApi from "@/lib/api/widgets";
import type { Widget, WidgetType } from "@/lib/types";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FullPageSpinner } from "@/components/ui/spinner";
import { WidgetPalette } from "@/components/dashboards/widget-palette";
import { WidgetCard } from "@/components/dashboards/widget-card";
import { WidgetConfigModal } from "@/components/dashboards/widget-config-modal";
import { DashboardFormModal } from "@/components/dashboards/dashboard-form-modal";

export default function DashboardCanvasPage() {
  const { businessId, dashboardId } = useParams<{
    businessId: string;
    dashboardId: string;
  }>();
  const router = useRouter();
  const qc = useQueryClient();
  const effectiveRole = useAuthStore((s) => s.effectiveRole);
  const isMember = effectiveRole === "business_member";

  const [editMode, setEditMode] = useState(false);
  const [creatingType, setCreatingType] = useState<WidgetType | null>(null);
  const [editingWidget, setEditingWidget] = useState<Widget | null>(null);
  const [deletingWidget, setDeletingWidget] = useState<Widget | null>(null);
  const [editDashboard, setEditDashboard] = useState(false);
  const [deleteDashboard, setDeleteDashboard] = useState(false);

  const dashQ = useQuery({
    queryKey: ["dashboard", businessId, dashboardId],
    queryFn: () => dashboardsApi.getDashboard(businessId, dashboardId),
  });
  const widgetsQ = useQuery({
    queryKey: ["widgets", businessId, dashboardId],
    queryFn: () => widgetsApi.listWidgets(businessId, dashboardId),
  });

  const widgets = useMemo(
    () =>
      [...(widgetsQ.data ?? [])].sort(
        (a, b) =>
          (a.position?.y ?? 0) - (b.position?.y ?? 0) ||
          a.created_at.localeCompare(b.created_at),
      ),
    [widgetsQ.data],
  );

  const invalidateWidgets = () =>
    qc.invalidateQueries({ queryKey: ["widgets", businessId, dashboardId] });

  const deleteWidgetMut = useMutation({
    mutationFn: (id: string) => widgetsApi.deleteWidget(businessId, dashboardId, id),
    onSuccess: () => {
      invalidateWidgets();
      setDeletingWidget(null);
    },
  });

  const deleteDashMut = useMutation({
    mutationFn: () => dashboardsApi.deleteDashboard(businessId, dashboardId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboards", businessId] });
      router.push(`/businesses/${businessId}/dashboards`);
    },
  });

  async function move(index: number, dir: -1 | 1) {
    const a = widgets[index];
    const b = widgets[index + dir];
    if (!a || !b) return;
    const ay = a.position?.y ?? index;
    const by = b.position?.y ?? index + dir;
    await Promise.all([
      widgetsApi.updateWidget(businessId, dashboardId, a.id, {
        position: { ...a.position, y: by },
      }),
      widgetsApi.updateWidget(businessId, dashboardId, b.id, {
        position: { ...b.position, y: ay },
      }),
    ]);
    invalidateWidgets();
  }

  async function resize(w: Widget, width: number) {
    await widgetsApi.updateWidget(businessId, dashboardId, w.id, {
      position: { ...w.position, w: width },
    });
    invalidateWidgets();
  }

  if (dashQ.isLoading) return <FullPageSpinner />;
  if (dashQ.isError || !dashQ.data)
    return <p className="text-sm text-red-600">Failed to load dashboard.</p>;

  const dash = dashQ.data;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link
          href={`/businesses/${businessId}/dashboards`}
          className="text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          ← Dashboards
        </Link>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">{dash.name}</h1>
        {dash.is_default && <Badge tone="blue">Default</Badge>}
        {!isMember && (
          <div className="ml-auto flex gap-2">
            {editMode && (
              <>
                <Button variant="secondary" onClick={() => setEditDashboard(true)}>
                  Settings
                </Button>
                <Button
                  variant="ghost"
                  className="text-red-600 hover:bg-red-50"
                  onClick={() => setDeleteDashboard(true)}
                >
                  Delete
                </Button>
              </>
            )}
            <Button
              variant={editMode ? "primary" : "secondary"}
              onClick={() => setEditMode((e) => !e)}
            >
              {editMode ? "Done" : "Edit"}
            </Button>
          </div>
        )}
      </div>

      {editMode && (
        <div className="mb-5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Add widget
          </p>
          <WidgetPalette onAdd={(t) => setCreatingType(t)} />
        </div>
      )}

      {widgetsQ.isLoading && <p className="text-sm text-slate-400">Loading widgets…</p>}
      {!widgetsQ.isLoading && widgets.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-800">
          {isMember
            ? "This dashboard has no widgets yet."
            : editMode
              ? "Add widgets from the palette above."
              : "This dashboard has no widgets yet. Click Edit to add some."}
        </div>
      )}

      <div className="grid grid-cols-12 gap-4">
        {widgets.map((w, i) => (
          <WidgetCard
            key={w.id}
            businessId={businessId}
            dashboardId={dashboardId}
            widget={w}
            editMode={editMode}
            index={i}
            count={widgets.length}
            onEdit={() => setEditingWidget(w)}
            onDelete={() => setDeletingWidget(w)}
            onMove={(dir) => move(i, dir)}
            onResize={(width) => resize(w, width)}
          />
        ))}
      </div>

      {/* Modals */}
      {creatingType && (
        <WidgetConfigModal
          businessId={businessId}
          dashboardId={dashboardId}
          widgetType={creatingType}
          onClose={() => setCreatingType(null)}
          onDone={() => {
            invalidateWidgets();
            setCreatingType(null);
          }}
        />
      )}
      {editingWidget && (
        <WidgetConfigModal
          businessId={businessId}
          dashboardId={dashboardId}
          widgetType={editingWidget.widget_type}
          widget={editingWidget}
          onClose={() => setEditingWidget(null)}
          onDone={() => {
            invalidateWidgets();
            setEditingWidget(null);
          }}
        />
      )}
      {editDashboard && (
        <DashboardFormModal
          businessId={businessId}
          dashboard={dash}
          onClose={() => setEditDashboard(false)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["dashboard", businessId, dashboardId] });
            setEditDashboard(false);
          }}
        />
      )}

      <ConfirmDialog
        open={!!deletingWidget}
        title="Delete widget"
        message={`Remove "${deletingWidget?.title ?? "this widget"}"?`}
        loading={deleteWidgetMut.isPending}
        onCancel={() => setDeletingWidget(null)}
        onConfirm={() => deletingWidget && deleteWidgetMut.mutate(deletingWidget.id)}
      />
      <ConfirmDialog
        open={deleteDashboard}
        title="Delete dashboard"
        message={`Delete "${dash.name}" and all its widgets?`}
        loading={deleteDashMut.isPending}
        onCancel={() => setDeleteDashboard(false)}
        onConfirm={() => deleteDashMut.mutate()}
      />
    </div>
  );
}
