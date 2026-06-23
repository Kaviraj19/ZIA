import type { FieldDetail } from "@/lib/types";
import { FIELD_TYPE_MAP } from "@/lib/field-types";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/**
 * Client-side mirror of the backend submission validator. Catches the common
 * cases before the round-trip; the server remains the source of truth and its
 * 422 details are merged in afterward.
 *
 * Returns a { field_key: message } map (empty = valid).
 */
export function validateSubmission(
  fields: FieldDetail[],
  values: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const field of fields) {
    const meta = FIELD_TYPE_MAP[field.field_type];
    if (meta.isLayout) continue;

    const value = values[field.field_key];
    const empty = isEmpty(value);

    if (field.is_required && empty) {
      errors[field.field_key] = `${field.label} is required.`;
      continue;
    }
    if (empty) continue; // optional + empty → nothing else to check

    // Format checks by type
    if (field.field_type === "email" && typeof value === "string" && !EMAIL_RE.test(value)) {
      errors[field.field_key] = "Enter a valid email address.";
      continue;
    }
    if (
      field.field_type === "url" &&
      typeof value === "string" &&
      !/^https?:\/\//i.test(value)
    ) {
      errors[field.field_key] = "Enter a valid URL (starting with http).";
      continue;
    }
    if (
      (field.field_type === "number" ||
        field.field_type === "decimal" ||
        field.field_type === "rating" ||
        field.field_type === "slider") &&
      typeof value === "string" &&
      value !== "" &&
      Number.isNaN(Number(value))
    ) {
      errors[field.field_key] = "Enter a number.";
      continue;
    }

    // Explicit validation rules
    for (const rule of field.validations) {
      const msg = checkRule(rule.validation_type, rule.validation_value, value);
      if (msg) {
        errors[field.field_key] = rule.error_message || msg;
        break;
      }
    }
  }

  return errors;
}

function checkRule(
  type: string,
  ruleValue: string | null,
  value: unknown,
): string | null {
  const str = typeof value === "string" ? value : String(value ?? "");
  switch (type) {
    case "regex":
      if (ruleValue) {
        try {
          if (!new RegExp(ruleValue).test(str)) return "Invalid format.";
        } catch {
          /* invalid pattern client-side — let server decide */
        }
      }
      return null;
    case "minLength":
      return ruleValue && str.length < Number(ruleValue) ? "Too short." : null;
    case "maxLength":
      return ruleValue && str.length > Number(ruleValue) ? "Too long." : null;
    case "min":
      return ruleValue && Number(str) < Number(ruleValue) ? "Too small." : null;
    case "max":
      return ruleValue && Number(str) > Number(ruleValue) ? "Too large." : null;
    default:
      return null;
  }
}

/**
 * Build the submission payload: only data fields, dropping empty optionals.
 */
export function buildSubmissionData(
  fields: FieldDetail[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    if (FIELD_TYPE_MAP[field.field_type].isLayout) continue;
    const v = values[field.field_key];
    if (isEmpty(v)) continue;
    data[field.field_key] = v;
  }
  return data;
}
