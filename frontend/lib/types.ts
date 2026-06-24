// Mirrors the backend Pydantic schemas (see backend-endpoints.txt).

export type PlatformRole = "super_admin" | "platform_user";

export interface User {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  platform_role: PlatformRole;
  is_active: boolean;
  email_verified: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface MessageResponse {
  message: string;
}

// Backend error envelope: { "error": { code, message, details } }
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

// Generic paginated list returned by list endpoints.
export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

// ── Users ────────────────────────────────────────────────────────────────────

export interface UserCreate {
  email: string;
  password: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  platform_role?: PlatformRole;
}

export interface UserUpdate {
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  is_active?: boolean;
}

// ── Businesses ───────────────────────────────────────────────────────────────

export interface Business {
  id: string;
  business_code: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  industry: string | null;
  country: string | null;
  timezone: string;
  schema_name: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
}

export interface BusinessCreate {
  name: string;
  slug?: string | null;
  description?: string | null;
  industry?: string | null;
  country?: string | null;
  timezone?: string;
}

// ── Platform assignments ─────────────────────────────────────────────────────

export interface CapabilityFlags {
  can_manage_members: boolean;
  can_manage_forms: boolean;
  can_manage_dashboards: boolean;
  can_manage_workflows: boolean;
  can_view_analytics: boolean;
  can_manage_settings: boolean;
}

export interface PlatformAssignment extends CapabilityFlags {
  id: string;
  user_id: string;
  business_id: string;
  assigned_by: string | null;
  created_at: string;
}

export type PlatformAssignmentCreate = { user_id: string } & Partial<CapabilityFlags>;
export type PlatformAssignmentUpdate = Partial<CapabilityFlags>;

// ── Forms ────────────────────────────────────────────────────────────────────

export type FormStatus = "draft" | "published" | "archived" | "deprecated";

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "decimal"
  | "email"
  | "phone"
  | "url"
  | "date"
  | "time"
  | "datetime"
  | "select"
  | "multiselect"
  | "radio"
  | "checkbox"
  | "file"
  | "image"
  | "signature"
  | "rating"
  | "slider"
  | "location"
  | "lookup"
  | "section_header"
  | "divider";

/** Config stored in a lookup field's `settings.lookup`. */
export interface LookupSettings {
  source_form_id: string;
  display_field_key: string;
}

export interface FieldOption {
  label: string;
  value: string;
}

export interface Form {
  id: string;
  business_id: string;
  name: string;
  slug: string;
  description: string | null;
  status: FormStatus;
  current_version: number;
  submission_table_name: string | null;
  allow_anonymous: boolean;
  allow_multiple_submissions: boolean;
  settings: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FormCreate {
  name: string;
  description?: string | null;
  allow_anonymous?: boolean;
  allow_multiple_submissions?: boolean;
}

export interface FormUpdate {
  name?: string;
  description?: string | null;
  allow_anonymous?: boolean;
  allow_multiple_submissions?: boolean;
  status?: FormStatus;
}

export interface Validation {
  id: string;
  field_id: string;
  validation_type: string;
  validation_value: string | null;
  error_message: string;
}

export interface ValidationCreate {
  validation_type: string;
  validation_value?: string | null;
  error_message: string;
}

export interface FormField {
  id: string;
  form_id: string;
  parent_field_id: string | null;
  field_key: string;
  label: string;
  field_type: FieldType;
  placeholder: string | null;
  help_text: string | null;
  default_value: unknown;
  options: FieldOption[] | null;
  is_required: boolean;
  is_hidden: boolean;
  is_readonly: boolean;
  is_unique: boolean;
  display_order: number;
  column_span: number;
  conditional_logic: Record<string, unknown> | null;
  settings: Record<string, unknown>;
  created_at: string;
}

export interface FieldDetail extends FormField {
  validations: Validation[];
}

export interface FieldCreate {
  label: string;
  field_type: FieldType;
  field_key?: string | null;
  placeholder?: string | null;
  help_text?: string | null;
  options?: FieldOption[] | null;
  is_required?: boolean;
  is_unique?: boolean;
  display_order?: number;
  column_span?: number;
}

export interface FieldUpdate {
  label?: string;
  placeholder?: string | null;
  help_text?: string | null;
  options?: FieldOption[] | null;
  is_required?: boolean;
  is_unique?: boolean;
  display_order?: number;
  column_span?: number;
  settings?: Record<string, unknown> | null;
}

export interface FormVersion {
  id: string;
  form_id: string;
  version_number: number;
  schema_snapshot: Record<string, unknown>;
  changelog: string | null;
  published_at: string | null;
  published_by: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AccessRule {
  id: string;
  form_id: string;
  role_id: string;
  can_submit: boolean;
  can_view_own_submissions: boolean;
  can_view_all_submissions: boolean;
  can_edit_own_submissions: boolean;
  can_delete_own_submissions: boolean;
  can_export: boolean;
  created_at: string;
}

export interface AccessRuleUpsert {
  role_id: string;
  can_submit?: boolean;
  can_view_own_submissions?: boolean;
  can_view_all_submissions?: boolean;
  can_edit_own_submissions?: boolean;
  can_delete_own_submissions?: boolean;
  can_export?: boolean;
}

// ── Dashboards ───────────────────────────────────────────────────────────────

export type WidgetType =
  | "stat_card"
  | "bar_chart"
  | "line_chart"
  | "pie_chart"
  | "table"
  | "recent_submissions"
  | "form_shortcut"
  | "calendar"
  | "map"
  | "custom_html";

export interface Dashboard {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  target_role_id: string | null;
  layout: unknown[];
  is_default: boolean;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardCreate {
  name: string;
  description?: string | null;
  target_role_id?: string | null;
  is_default?: boolean;
}

export interface DashboardUpdate {
  name?: string;
  description?: string | null;
  target_role_id?: string | null;
  is_default?: boolean;
  is_active?: boolean;
}

export interface WidgetPosition {
  x?: number;
  y?: number;
  w?: number; // 1–12 column span
  h?: number;
}

export interface Widget {
  id: string;
  dashboard_id: string;
  widget_type: WidgetType;
  title: string | null;
  data_source_type: string | null;
  data_source_config: Record<string, unknown>;
  chart_config: Record<string, unknown>;
  position: WidgetPosition;
  refresh_interval_s: number | null;
  created_at: string;
  updated_at: string;
}

export interface WidgetCreate {
  widget_type: WidgetType;
  title?: string | null;
  data_source_type?: string | null;
  data_source_config?: Record<string, unknown>;
  chart_config?: Record<string, unknown>;
  position?: WidgetPosition;
  refresh_interval_s?: number | null;
}

export interface WidgetUpdate {
  title?: string | null;
  data_source_type?: string | null;
  data_source_config?: Record<string, unknown>;
  chart_config?: Record<string, unknown>;
  position?: WidgetPosition;
  refresh_interval_s?: number | null;
}

export interface WidgetData {
  widget_id: string;
  widget_type: WidgetType;
  data: unknown; // scalar (stat_card) | row[] | {bucket,value}[] | config
  executed_at: string;
}

// ── Submissions ──────────────────────────────────────────────────────────────

export interface Submission {
  id: string;
  form_id: string;
  form_version: number;
  submitted_by: string | null;
  status: string;
  data: Record<string, unknown>;
  created_at: string;
}

export interface SubmissionCreate {
  data: Record<string, unknown>;
}

// ── Roles ────────────────────────────────────────────────────────────────────

export interface Role {
  id: string;
  business_id: string;
  name: string;
  slug: string;
  description: string | null;
  color: string | null;
  permissions: Record<string, unknown>;
  is_default: boolean;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface RoleCreate {
  name: string;
  slug?: string | null;
  description?: string | null;
  color?: string | null;
  permissions?: Record<string, unknown>;
  is_default?: boolean;
  display_order?: number;
}

export interface RoleUpdate {
  name?: string;
  description?: string | null;
  color?: string | null;
  is_default?: boolean;
  display_order?: number;
  is_active?: boolean;
}

// ── Members ──────────────────────────────────────────────────────────────────

export interface Member {
  id: string;
  business_id: string;
  user_id: string;
  role_id: string;
  custom_permissions: Record<string, unknown>;
  is_active: boolean;
  assigned_by: string | null;
  created_at: string;
}

// List/get endpoints embed the user record.
export interface MemberDetail extends Member {
  user: User;
}

// Operators create members inline (the user account is created with them).
export interface MemberCreate {
  role_id: string;
  email: string;
  password: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  custom_permissions?: Record<string, unknown>;
}

export interface MemberUpdate {
  role_id?: string;
  custom_permissions?: Record<string, unknown>;
  is_active?: boolean;
}

// ── Notifications ────────────────────────────────────────────────────────────

export type NotificationChannel = "in_app" | "email" | "sms" | "push";

export interface Notification {
  id: string;
  business_id: string | null;
  channel: NotificationChannel;
  type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  data: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

// ── Audit ────────────────────────────────────────────────────────────────────

export interface AuditLog {
  id: string;
  user_id: string | null;
  business_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  created_at: string;
}
