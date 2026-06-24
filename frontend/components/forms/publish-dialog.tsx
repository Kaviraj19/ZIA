"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

export function PublishDialog({
  dataFieldCount,
  publishing,
  error,
  onPublish,
  onClose,
}: {
  dataFieldCount: number;
  publishing: boolean;
  error: string | null;
  onPublish: (changelog: string) => void;
  onClose: () => void;
}) {
  const [changelog, setChangelog] = useState("");
  const canPublish = dataFieldCount > 0;

  return (
    <Modal
      open
      onClose={onClose}
      title="Publish form"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={publishing}>
            Cancel
          </Button>
          <Button
            onClick={() => onPublish(changelog)}
            loading={publishing}
            disabled={!canPublish}
          >
            Publish
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Publishing freezes a version snapshot and creates (or extends) the
          form&apos;s submission table. Existing submissions are never altered.
        </p>
        {!canPublish && (
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
            Add at least one data field (not just layout) before publishing.
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Changelog (optional)
          </label>
          <textarea
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            rows={3}
            value={changelog}
            onChange={(e) => setChangelog(e.target.value)}
            placeholder="What changed in this version?"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
