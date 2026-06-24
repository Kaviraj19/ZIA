"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as formsApi from "@/lib/api/forms";
import * as fieldsApi from "@/lib/api/fields";
import * as submissionsApi from "@/lib/api/submissions";
import { ApiError } from "@/lib/api/client";
import { FIELD_TYPE_MAP } from "@/lib/field-types";
import { validateSubmission, buildSubmissionData } from "@/lib/submission-validate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FullPageSpinner } from "@/components/ui/spinner";
import { FieldInput } from "@/components/forms/field-input";

export default function SubmitFormPage() {
  const { businessId, formId } = useParams<{ businessId: string; formId: string }>();

  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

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

  const submitMut = useMutation({
    mutationFn: () =>
      submissionsApi.submitForm(businessId, formId, {
        data: buildSubmissionData(fields, values),
      }),
    onSuccess: () => {
      setErrors({});
      setDone(true);
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        // Backend 422 details = { field_key: message }
        if (
          e.status === 422 &&
          e.details &&
          typeof e.details === "object" &&
          !Array.isArray(e.details)
        ) {
          setErrors(e.details as Record<string, string>);
        } else if (e.status === 403) {
          setErrors({ __form: "You don't have permission to submit this form." });
        } else {
          setErrors({ __form: e.message });
        }
      } else {
        setErrors({ __form: "Could not reach the server." });
      }
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clientErrors = validateSubmission(fields, values);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }
    submitMut.mutate();
  }

  if (formQ.isLoading || fieldsQ.isLoading) return <FullPageSpinner />;
  if (formQ.isError || !formQ.data)
    return <p className="text-sm text-red-600">Failed to load form.</p>;

  const form = formQ.data;

  if (form.status !== "published") {
    return (
      <div className="mx-auto max-w-2xl">
        <BackLink businessId={businessId} />
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-900/30 dark:text-amber-300">
          This form isn&apos;t published yet, so it can&apos;t accept submissions.
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-2xl">
        <BackLink businessId={businessId} />
        <div className="rounded-xl border border-green-200 bg-green-50 p-8 text-center dark:border-green-500/30 dark:bg-green-900/20">
          <div className="mb-2 text-3xl">✓</div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Submission received</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Your response to “{form.name}” was recorded.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setValues({});
                setDone(false);
              }}
            >
              Submit another
            </Button>
            <Link href={`/businesses/${businessId}/forms/${formId}/submissions`}>
              <Button>View submissions</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink businessId={businessId} />

      <div className="mb-5 flex items-center gap-2">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{form.name}</h1>
        <Badge tone="green">v{form.current_version}</Badge>
      </div>
      {form.description && (
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">{form.description}</p>
      )}

      {errors.__form && (
        <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-400">
          {errors.__form}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-800"
      >
        <div className="grid grid-cols-12 gap-4">
          {fields.map((f) => (
            <div
              key={f.id}
              style={{ gridColumn: `span ${f.column_span} / span ${f.column_span}` }}
            >
              <FieldInput
                field={f}
                businessId={businessId}
                value={values[f.field_key]}
                onChange={(v) => {
                  setValues((p) => ({ ...p, [f.field_key]: v }));
                  if (errors[f.field_key]) {
                    setErrors((p) => {
                      const next = { ...p };
                      delete next[f.field_key];
                      return next;
                    });
                  }
                }}
                error={
                  FIELD_TYPE_MAP[f.field_type].isLayout
                    ? undefined
                    : errors[f.field_key]
                }
              />
            </div>
          ))}
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-700">
          <Button type="submit" loading={submitMut.isPending}>
            Submit
          </Button>
        </div>
      </form>
    </div>
  );
}

function BackLink({ businessId }: { businessId: string }) {
  return (
    <Link
      href={`/businesses/${businessId}/forms`}
      className="mb-4 inline-block text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
    >
      ← Forms
    </Link>
  );
}
