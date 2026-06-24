import type { FieldType } from "@/lib/types";

export interface FieldTypeMeta {
  type: FieldType;
  label: string;
  group: string;
  hasOptions: boolean; // select/radio/checkbox/multiselect
  isLayout: boolean; // section_header/divider — no submission column
  icon: string; // simple emoji glyph for the palette
}

export const FIELD_TYPES: FieldTypeMeta[] = [
  // Text
  { type: "text", label: "Text", group: "Text", hasOptions: false, isLayout: false, icon: "T" },
  { type: "textarea", label: "Paragraph", group: "Text", hasOptions: false, isLayout: false, icon: "¶" },
  { type: "email", label: "Email", group: "Text", hasOptions: false, isLayout: false, icon: "@" },
  { type: "phone", label: "Phone", group: "Text", hasOptions: false, isLayout: false, icon: "☎" },
  { type: "url", label: "URL", group: "Text", hasOptions: false, isLayout: false, icon: "🔗" },
  // Number
  { type: "number", label: "Number", group: "Number", hasOptions: false, isLayout: false, icon: "#" },
  { type: "decimal", label: "Decimal", group: "Number", hasOptions: false, isLayout: false, icon: "."},
  { type: "rating", label: "Rating", group: "Number", hasOptions: false, isLayout: false, icon: "★" },
  { type: "slider", label: "Slider", group: "Number", hasOptions: false, isLayout: false, icon: "—" },
  // Date & time
  { type: "date", label: "Date", group: "Date & Time", hasOptions: false, isLayout: false, icon: "📅" },
  { type: "time", label: "Time", group: "Date & Time", hasOptions: false, isLayout: false, icon: "⏱" },
  { type: "datetime", label: "Date & Time", group: "Date & Time", hasOptions: false, isLayout: false, icon: "🕐" },
  // Choice
  { type: "select", label: "Dropdown", group: "Choice", hasOptions: true, isLayout: false, icon: "▾" },
  { type: "multiselect", label: "Multi-select", group: "Choice", hasOptions: true, isLayout: false, icon: "▾▾" },
  { type: "radio", label: "Radio", group: "Choice", hasOptions: true, isLayout: false, icon: "◉" },
  { type: "checkbox", label: "Checkboxes", group: "Choice", hasOptions: true, isLayout: false, icon: "☑" },
  { type: "lookup", label: "Lookup", group: "Choice", hasOptions: false, isLayout: false, icon: "⛓" },
  // Media
  { type: "file", label: "File upload", group: "Media", hasOptions: false, isLayout: false, icon: "📎" },
  { type: "image", label: "Image", group: "Media", hasOptions: false, isLayout: false, icon: "🖼" },
  { type: "signature", label: "Signature", group: "Media", hasOptions: false, isLayout: false, icon: "✍" },
  // Special
  { type: "location", label: "Location", group: "Special", hasOptions: false, isLayout: false, icon: "📍" },
  // Layout
  { type: "section_header", label: "Section header", group: "Layout", hasOptions: false, isLayout: true, icon: "H" },
  { type: "divider", label: "Divider", group: "Layout", hasOptions: false, isLayout: true, icon: "―" },
];

export const FIELD_TYPE_MAP: Record<FieldType, FieldTypeMeta> = Object.fromEntries(
  FIELD_TYPES.map((f) => [f.type, f]),
) as Record<FieldType, FieldTypeMeta>;

export const FIELD_GROUPS = [...new Set(FIELD_TYPES.map((f) => f.group))];

// validation_type → which field types it sensibly applies to
export const VALIDATION_TYPES = [
  { type: "regex", label: "Pattern (regex)", needsValue: true, valueHint: "^[A-Z]{3}$" },
  { type: "minLength", label: "Min length", needsValue: true, valueHint: "3" },
  { type: "maxLength", label: "Max length", needsValue: true, valueHint: "50" },
  { type: "min", label: "Min value", needsValue: true, valueHint: "0" },
  { type: "max", label: "Max value", needsValue: true, valueHint: "100" },
];
