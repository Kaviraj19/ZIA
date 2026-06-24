"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { FieldInput } from "@/components/forms/field-input";
import type { FieldDetail } from "@/lib/types";

export function FormPreview({
  name,
  fields,
  businessId,
  onClose,
}: {
  name: string;
  fields: FieldDetail[];
  businessId?: string;
  onClose: () => void;
}) {
  // Local throwaway state so the controls feel real but submit nothing.
  const [values, setValues] = useState<Record<string, unknown>>({});

  return (
    <Modal
      open
      onClose={onClose}
      title={`Preview — ${name}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {fields.length === 0 ? (
        <p className="text-sm text-slate-400">No fields to preview yet.</p>
      ) : (
        <div className="grid grid-cols-12 gap-4">
          {fields.map((f) => (
            <div key={f.id} style={{ gridColumn: `span ${f.column_span} / span ${f.column_span}` }}>
              <FieldInput
                field={f}
                businessId={businessId}
                value={values[f.field_key]}
                onChange={(v) => setValues((p) => ({ ...p, [f.field_key]: v }))}
              />
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
