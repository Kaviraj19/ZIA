-- =============================================================================
-- ZIA Platform — Master Database Schema
-- PostgreSQL 15+
-- Architecture: Public schema (platform-level) + per-business dynamic schemas
-- =============================================================================

-- ---------------------------------------------------------------------------
-- EXTENSIONS
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";       -- trigram indexes for search


-- ---------------------------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------------------------

CREATE TYPE platform_role        AS ENUM ('super_admin', 'platform_user');
-- NOTE: biz_member_role enum removed. Roles are now fully dynamic per business
--       via the public.business_roles table. No platform-wide enum constraint.
CREATE TYPE form_status          AS ENUM ('draft', 'published', 'archived', 'deprecated');
CREATE TYPE field_type           AS ENUM (
    'text', 'textarea', 'number', 'decimal',
    'email', 'phone', 'url',
    'date', 'time', 'datetime',
    'select', 'multiselect', 'radio', 'checkbox',
    'file', 'image', 'signature',
    'rating', 'slider',
    'location', 'section_header', 'divider'
);
CREATE TYPE submission_status    AS ENUM ('draft', 'submitted', 'under_review', 'approved', 'rejected', 'archived');
CREATE TYPE workflow_trigger     AS ENUM ('form_submission', 'schedule', 'manual', 'threshold', 'event');
CREATE TYPE widget_type          AS ENUM ('stat_card', 'bar_chart', 'line_chart', 'pie_chart', 'table', 'form_shortcut', 'recent_submissions', 'calendar', 'map', 'custom_html');
CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'sms', 'push');


-- =============================================================================
-- PUBLIC SCHEMA — PLATFORM LEVEL
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. USERS
-- ---------------------------------------------------------------------------

CREATE TABLE public.users (
    id                  UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
    email               VARCHAR(255)    UNIQUE NOT NULL,
    password_hash       TEXT            NOT NULL,
    first_name          VARCHAR(100),
    last_name           VARCHAR(100),
    phone               VARCHAR(30),
    avatar_url          TEXT,
    platform_role       platform_role   NOT NULL DEFAULT 'platform_user',
    is_active           BOOLEAN         NOT NULL DEFAULT TRUE,
    email_verified      BOOLEAN         NOT NULL DEFAULT FALSE,
    phone_verified      BOOLEAN         NOT NULL DEFAULT FALSE,
    two_fa_enabled      BOOLEAN         NOT NULL DEFAULT FALSE,
    two_fa_secret       TEXT,                        -- encrypted TOTP secret
    last_login_at       TIMESTAMPTZ,
    password_changed_at TIMESTAMPTZ,
    metadata            JSONB           NOT NULL DEFAULT '{}',
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ                 -- soft delete
);

COMMENT ON TABLE public.users IS 'All platform users: super admins and platform users. Business members are linked via business_members.';
COMMENT ON COLUMN public.users.platform_role IS 'super_admin: seeded via .env. platform_user: created by super admin.';

CREATE INDEX idx_users_email       ON public.users (email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_platform_role ON public.users (platform_role) WHERE deleted_at IS NULL;


-- ---------------------------------------------------------------------------
-- 2. USER SESSIONS (refresh tokens)
-- ---------------------------------------------------------------------------

CREATE TABLE public.user_sessions (
    id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID        NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    refresh_token_hash  TEXT        UNIQUE NOT NULL,
    device_fingerprint  TEXT,
    device_info         JSONB       NOT NULL DEFAULT '{}',  -- browser, OS, model
    ip_address          INET,
    last_used_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user_id   ON public.user_sessions (user_id);
CREATE INDEX idx_sessions_token     ON public.user_sessions (refresh_token_hash);
CREATE INDEX idx_sessions_expires   ON public.user_sessions (expires_at) WHERE revoked_at IS NULL;


-- ---------------------------------------------------------------------------
-- 3. BUSINESSES
-- ---------------------------------------------------------------------------

CREATE TABLE public.businesses (
    id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_code   VARCHAR(30) UNIQUE NOT NULL,    -- e.g. BIZ-2024-A1B2 (human readable)
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) UNIQUE NOT NULL,   -- URL safe identifier
    description     TEXT,
    logo_url        TEXT,
    industry        VARCHAR(100),
    country         VARCHAR(100),
    timezone        VARCHAR(60)  NOT NULL DEFAULT 'UTC',
    schema_name     VARCHAR(63)  UNIQUE NOT NULL,   -- postgres schema: biz_<short_id>
    settings        JSONB        NOT NULL DEFAULT '{}',
    metadata        JSONB        NOT NULL DEFAULT '{}',
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by      UUID         REFERENCES public.users (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

COMMENT ON TABLE public.businesses IS 'Each business gets its own Postgres schema (schema_name) created at registration.';
COMMENT ON COLUMN public.businesses.schema_name IS 'E.g. biz_a1b2c3. Never mutate after creation.';

CREATE INDEX idx_businesses_code     ON public.businesses (business_code) WHERE deleted_at IS NULL;
CREATE INDEX idx_businesses_slug     ON public.businesses (slug) WHERE deleted_at IS NULL;
CREATE INDEX idx_businesses_active   ON public.businesses (is_active) WHERE deleted_at IS NULL;


-- ---------------------------------------------------------------------------
-- 4. BUSINESS ROLES  (fully dynamic, defined per business by the platform user)
-- ---------------------------------------------------------------------------

CREATE TABLE public.business_roles (
    id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id     UUID        NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,       -- e.g. 'Doctor', 'Receptionist', 'Patient'
    slug            VARCHAR(100) NOT NULL,       -- e.g. 'doctor', 'receptionist' — used in code refs
    description     TEXT,
    color           VARCHAR(20),                 -- UI badge color, e.g. '#22c55e'
    permissions     JSONB       NOT NULL DEFAULT '{}',  -- default permission set for this role
    is_default      BOOLEAN     NOT NULL DEFAULT FALSE, -- auto-assign to new members if TRUE
    display_order   INTEGER     NOT NULL DEFAULT 0,
    is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
    created_by      UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (business_id, slug)
);

COMMENT ON TABLE public.business_roles IS
    'Each business defines its own roles (e.g. Doctor/Receptionist/Patient for a clinic, '
    'Manager/Staff/Vendor for retail). No platform-level enum — fully owned by the platform user.';
COMMENT ON COLUMN public.business_roles.slug IS
    'Stable identifier used in code/API. E.g. "receptionist". Avoid mutating after creation.';
COMMENT ON COLUMN public.business_roles.permissions IS
    'Default permission map for the role, e.g. {"can_export": true, "can_view_analytics": false}. '
    'Individual members can override via business_members.custom_permissions.';

CREATE INDEX idx_biz_roles_business ON public.business_roles (business_id, is_active);
CREATE INDEX idx_biz_roles_slug     ON public.business_roles (business_id, slug);


-- ---------------------------------------------------------------------------
-- 5. BUSINESS MEMBERS  (business-level users, role references business_roles)
-- ---------------------------------------------------------------------------

CREATE TABLE public.business_members (
    id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id         UUID        NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
    user_id             UUID        NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    role_id             UUID        NOT NULL REFERENCES public.business_roles (id) ON DELETE RESTRICT,
    custom_permissions  JSONB       NOT NULL DEFAULT '{}',  -- per-member overrides on top of role defaults
    is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
    assigned_by         UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (business_id, user_id)
);

COMMENT ON TABLE public.business_members IS
    'Links a user to a business with a dynamic role. Role is defined in business_roles, '
    'not as a platform-level enum. One user belongs to at most one role per business.';
COMMENT ON COLUMN public.business_members.custom_permissions IS
    'Merged on top of the role''s default permissions at query time. Allows per-member overrides '
    'without creating a whole new role.';

CREATE INDEX idx_biz_members_business ON public.business_members (business_id, is_active);
CREATE INDEX idx_biz_members_user     ON public.business_members (user_id);
CREATE INDEX idx_biz_members_role     ON public.business_members (role_id);


-- ---------------------------------------------------------------------------
-- 6. PLATFORM USER ↔ BUSINESS ASSIGNMENTS  (many-to-many with capabilities)
-- ---------------------------------------------------------------------------

CREATE TABLE public.platform_user_businesses (
    id                      UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id                 UUID        NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    business_id             UUID        NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
    can_manage_members      BOOLEAN     NOT NULL DEFAULT TRUE,
    can_manage_forms        BOOLEAN     NOT NULL DEFAULT TRUE,
    can_manage_dashboards   BOOLEAN     NOT NULL DEFAULT TRUE,
    can_manage_workflows    BOOLEAN     NOT NULL DEFAULT FALSE,
    can_view_analytics      BOOLEAN     NOT NULL DEFAULT TRUE,
    can_manage_settings     BOOLEAN     NOT NULL DEFAULT FALSE,
    assigned_by             UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, business_id)
);

COMMENT ON TABLE public.platform_user_businesses IS 'Platform users can manage multiple businesses. Granular capability flags per assignment.';

CREATE INDEX idx_pub_user_id     ON public.platform_user_businesses (user_id);
CREATE INDEX idx_pub_business_id ON public.platform_user_businesses (business_id);


-- ---------------------------------------------------------------------------
-- 6. AUDIT LOGS
-- ---------------------------------------------------------------------------

CREATE TABLE public.audit_logs (
    id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    business_id UUID        REFERENCES public.businesses (id) ON DELETE SET NULL,
    action      VARCHAR(120) NOT NULL,       -- e.g. 'form.publish', 'member.create'
    entity_type VARCHAR(80),                 -- e.g. 'form_definition', 'user'
    entity_id   UUID,
    old_values  JSONB,
    new_values  JSONB,
    ip_address  INET,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);          -- partition by month for scale

COMMENT ON TABLE public.audit_logs IS 'Append-only audit trail. Partitioned by month.';

-- Create initial partitions (extend as needed)
CREATE TABLE public.audit_logs_2024 PARTITION OF public.audit_logs
    FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
CREATE TABLE public.audit_logs_2025 PARTITION OF public.audit_logs
    FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
CREATE TABLE public.audit_logs_2026 PARTITION OF public.audit_logs
    FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');

CREATE INDEX idx_audit_user     ON public.audit_logs (user_id, created_at DESC);
CREATE INDEX idx_audit_business ON public.audit_logs (business_id, created_at DESC);
CREATE INDEX idx_audit_entity   ON public.audit_logs (entity_type, entity_id);


-- ---------------------------------------------------------------------------
-- 7. NOTIFICATIONS
-- ---------------------------------------------------------------------------

CREATE TABLE public.notifications (
    id          UUID                 PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID                 NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    business_id UUID                 REFERENCES public.businesses (id) ON DELETE SET NULL,
    channel     notification_channel NOT NULL DEFAULT 'in_app',
    type        VARCHAR(100)         NOT NULL,   -- e.g. 'form.submitted', 'stock.low'
    title       VARCHAR(255)         NOT NULL,
    body        TEXT,
    action_url  TEXT,
    data        JSONB                NOT NULL DEFAULT '{}',
    is_read     BOOLEAN              NOT NULL DEFAULT FALSE,
    read_at     TIMESTAMPTZ,
    sent_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ          NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_user_unread ON public.notifications (user_id, is_read, created_at DESC);
CREATE INDEX idx_notif_type        ON public.notifications (type);


-- =============================================================================
-- FORM BUILDER  (public schema — scoped to business via business_id)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 8. FORM DEFINITIONS
-- ---------------------------------------------------------------------------

CREATE TABLE public.form_definitions (
    id                      UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id             UUID        NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
    name                    VARCHAR(255) NOT NULL,
    slug                    VARCHAR(120) NOT NULL,       -- URL-safe, unique per business
    description             TEXT,
    status                  form_status NOT NULL DEFAULT 'draft',
    current_version         INTEGER     NOT NULL DEFAULT 1,
    submission_table_name   VARCHAR(63),                -- actual table in business schema
    allow_anonymous         BOOLEAN     NOT NULL DEFAULT FALSE,
    allow_multiple_submissions BOOLEAN  NOT NULL DEFAULT TRUE,
    settings                JSONB       NOT NULL DEFAULT '{}',  -- submit btn, redirect, success msg
    metadata                JSONB       NOT NULL DEFAULT '{}',
    created_by              UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at              TIMESTAMPTZ,
    UNIQUE (business_id, slug)
);

COMMENT ON COLUMN public.form_definitions.submission_table_name IS 'Set when form is first published. E.g. "frm_customer_intake". Never mutate.';

CREATE INDEX idx_forms_business  ON public.form_definitions (business_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_forms_slug      ON public.form_definitions (slug);


-- ---------------------------------------------------------------------------
-- 9. FORM VERSIONS  (immutable snapshots)
-- ---------------------------------------------------------------------------

CREATE TABLE public.form_versions (
    id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id         UUID        NOT NULL REFERENCES public.form_definitions (id) ON DELETE CASCADE,
    version_number  INTEGER     NOT NULL,
    schema_snapshot JSONB       NOT NULL,   -- full field definitions frozen at publish time
    changelog       TEXT,
    published_at    TIMESTAMPTZ,
    published_by    UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    is_active       BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (form_id, version_number)
);

COMMENT ON TABLE public.form_versions IS 'Immutable once published. schema_snapshot captures the full field set for that version.';

CREATE INDEX idx_form_versions_form   ON public.form_versions (form_id, is_active);


-- ---------------------------------------------------------------------------
-- 10. FORM FIELDS
-- ---------------------------------------------------------------------------

CREATE TABLE public.form_fields (
    id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id             UUID        NOT NULL REFERENCES public.form_definitions (id) ON DELETE CASCADE,
    parent_field_id     UUID        REFERENCES public.form_fields (id) ON DELETE CASCADE,  -- nested / group
    field_key           VARCHAR(100) NOT NULL,      -- becomes column name in submission table
    label               VARCHAR(255) NOT NULL,
    field_type          field_type  NOT NULL,
    placeholder         TEXT,
    help_text           TEXT,
    default_value       JSONB,
    options             JSONB,      -- [{label, value, color?, icon?}] for select/radio/checkbox
    is_required         BOOLEAN     NOT NULL DEFAULT FALSE,
    is_hidden           BOOLEAN     NOT NULL DEFAULT FALSE,
    is_readonly         BOOLEAN     NOT NULL DEFAULT FALSE,
    is_unique           BOOLEAN     NOT NULL DEFAULT FALSE,   -- enforce uniqueness in submissions
    display_order       INTEGER     NOT NULL DEFAULT 0,
    column_span         SMALLINT    NOT NULL DEFAULT 12,      -- 1–12 grid columns
    conditional_logic   JSONB,      -- {show_if: [{field_key, operator, value}]}
    settings            JSONB       NOT NULL DEFAULT '{}',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN public.form_fields.field_key IS 'Snake_case. Becomes the column name in the per-form submission table. Immutable after first publish.';

CREATE INDEX idx_fields_form     ON public.form_fields (form_id, display_order);
CREATE INDEX idx_fields_key      ON public.form_fields (form_id, field_key);


-- ---------------------------------------------------------------------------
-- 11. FORM FIELD VALIDATIONS
-- ---------------------------------------------------------------------------

CREATE TABLE public.form_field_validations (
    id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    field_id            UUID        NOT NULL REFERENCES public.form_fields (id) ON DELETE CASCADE,
    validation_type     VARCHAR(60) NOT NULL,    -- 'regex', 'min', 'max', 'minLength', 'maxLength', 'custom_fn'
    validation_value    TEXT,                    -- regex pattern or numeric limit
    error_message       TEXT        NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_validations_field ON public.form_field_validations (field_id);


-- ---------------------------------------------------------------------------
-- 13. FORM ACCESS RULES  (per dynamic role)
-- ---------------------------------------------------------------------------

CREATE TABLE public.form_access_rules (
    id                          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id                     UUID        NOT NULL REFERENCES public.form_definitions (id) ON DELETE CASCADE,
    role_id                     UUID        NOT NULL REFERENCES public.business_roles (id) ON DELETE CASCADE,
    can_submit                  BOOLEAN     NOT NULL DEFAULT TRUE,
    can_view_own_submissions    BOOLEAN     NOT NULL DEFAULT TRUE,
    can_view_all_submissions    BOOLEAN     NOT NULL DEFAULT FALSE,
    can_edit_own_submissions    BOOLEAN     NOT NULL DEFAULT FALSE,
    can_delete_own_submissions  BOOLEAN     NOT NULL DEFAULT FALSE,
    can_export                  BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (form_id, role_id)
);

COMMENT ON TABLE public.form_access_rules IS
    'Ties form permissions to a business_role. When a role is deleted the access rule '
    'cascades — the form simply becomes inaccessible to members of that role.';

CREATE INDEX idx_access_rules_form ON public.form_access_rules (form_id);
CREATE INDEX idx_access_rules_role ON public.form_access_rules (role_id);


-- =============================================================================
-- DASHBOARD BUILDER
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 14. DASHBOARDS
-- ---------------------------------------------------------------------------

CREATE TABLE public.dashboards (
    id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id     UUID        NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    target_role_id  UUID        REFERENCES public.business_roles (id) ON DELETE SET NULL,
    -- NULL = visible to all roles in this business
    layout          JSONB       NOT NULL DEFAULT '[]',  -- react-grid-layout config
    is_default      BOOLEAN     NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
    created_by      UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN public.dashboards.target_role_id IS
    'If set, only members with this role see this dashboard by default. '
    'NULL means the dashboard is shared across all roles.';

CREATE INDEX idx_dashboards_business ON public.dashboards (business_id, is_active);
CREATE INDEX idx_dashboards_role     ON public.dashboards (business_id, target_role_id);


-- ---------------------------------------------------------------------------
-- 14. DASHBOARD WIDGETS
-- ---------------------------------------------------------------------------

CREATE TABLE public.dashboard_widgets (
    id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    dashboard_id        UUID        NOT NULL REFERENCES public.dashboards (id) ON DELETE CASCADE,
    widget_type         widget_type NOT NULL,
    title               VARCHAR(255),
    data_source_type    VARCHAR(60),    -- 'form_submissions', 'business_events', 'custom_sql'
    data_source_config  JSONB       NOT NULL DEFAULT '{}',  -- form_id, filters, aggregation
    chart_config        JSONB       NOT NULL DEFAULT '{}',  -- type, colors, axes, labels
    position            JSONB       NOT NULL,               -- {x, y, w, h}
    refresh_interval_s  INTEGER,                            -- NULL = on page load only
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_widgets_dashboard ON public.dashboard_widgets (dashboard_id);


-- =============================================================================
-- WORKFLOW / AUTOMATION BUILDER  (MVP-hold — schema only)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 15. WORKFLOW DEFINITIONS
-- ---------------------------------------------------------------------------

CREATE TABLE public.workflow_definitions (
    id              UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id     UUID            NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
    name            VARCHAR(255)    NOT NULL,
    description     TEXT,
    trigger_type    workflow_trigger NOT NULL,
    trigger_config  JSONB           NOT NULL DEFAULT '{}',  -- e.g. {form_id, event_type}
    steps           JSONB           NOT NULL DEFAULT '[]',  -- ordered action steps
    is_active       BOOLEAN         NOT NULL DEFAULT FALSE,
    last_run_at     TIMESTAMPTZ,
    last_run_status VARCHAR(30),
    created_by      UUID            REFERENCES public.users (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.workflow_definitions IS 'Held for post-MVP. Schema in place for future use.';

CREATE INDEX idx_workflows_business ON public.workflow_definitions (business_id, is_active);


-- ---------------------------------------------------------------------------
-- 16. WORKFLOW RUN LOGS
-- ---------------------------------------------------------------------------

CREATE TABLE public.workflow_run_logs (
    id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_id     UUID        NOT NULL REFERENCES public.workflow_definitions (id) ON DELETE CASCADE,
    triggered_by    UUID        REFERENCES public.users (id) ON DELETE SET NULL,
    trigger_type    workflow_trigger NOT NULL,
    trigger_payload JSONB       NOT NULL DEFAULT '{}',
    status          VARCHAR(30) NOT NULL DEFAULT 'running',  -- running, completed, failed
    steps_log       JSONB       NOT NULL DEFAULT '[]',       -- per-step output
    error_message   TEXT,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ
);

CREATE INDEX idx_wf_logs_workflow ON public.workflow_run_logs (workflow_id, started_at DESC);


-- =============================================================================
-- UTILITY FUNCTIONS
-- =============================================================================

-- Auto-update updated_at on any table
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- Apply the trigger to all tables with updated_at
DO $$
DECLARE
    t TEXT;
BEGIN
    FOR t IN
        SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public'
          AND column_name  = 'updated_at'
          AND table_name NOT IN ('audit_logs')
    LOOP
        EXECUTE format(
            'CREATE TRIGGER trg_set_updated_at
             BEFORE UPDATE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
            t
        );
    END LOOP;
END;
$$;


-- =============================================================================
-- PER-BUSINESS SCHEMA TEMPLATE
-- Run this via a migration whenever a new business is registered.
-- Replace :schema with the business's schema_name (e.g. biz_a1b2c3).
-- Replace :business_id with the business UUID.
-- =============================================================================

/*

-- Step 1: Create the schema
CREATE SCHEMA IF NOT EXISTS :schema;

-- ---------------------------------------------------------------------------
-- RAW SUBMISSIONS  (every form submission lands here first — one table for all forms)
-- ---------------------------------------------------------------------------

CREATE TABLE :schema.raw_submissions (
    id                  UUID                PRIMARY KEY DEFAULT uuid_generate_v4(),
    form_id             UUID                NOT NULL,   -- FK → public.form_definitions.id
    form_version        INTEGER             NOT NULL,
    submitted_by        UUID,                           -- FK → public.users.id (NULL if anonymous)
    submission_data     JSONB               NOT NULL,   -- raw key:value snapshot
    ip_address          INET,
    user_agent          TEXT,
    status              submission_status   NOT NULL DEFAULT 'submitted',
    reviewed_by         UUID,
    reviewed_at         TIMESTAMPTZ,
    review_notes        TEXT,
    created_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_raw_form_id   ON :schema.raw_submissions (form_id, created_at DESC);
CREATE INDEX idx_raw_submitter ON :schema.raw_submissions (submitted_by);
CREATE INDEX idx_raw_status    ON :schema.raw_submissions (status);
-- GIN index for full-text search inside submission_data
CREATE INDEX idx_raw_data_gin  ON :schema.raw_submissions USING GIN (submission_data);


-- ---------------------------------------------------------------------------
-- PER-FORM TYPED SUBMISSION TABLE
-- Created once when a form is first published.
-- Columns are added dynamically as the form schema evolves.
-- Naming: frm_<form_slug> (e.g. frm_customer_intake)
--
-- Example DDL generated by the platform at publish time:
-- ---------------------------------------------------------------------------

CREATE TABLE :schema.frm_<form_slug> (
    id                  UUID                PRIMARY KEY DEFAULT uuid_generate_v4(),
    raw_submission_id   UUID                NOT NULL
                            REFERENCES :schema.raw_submissions (id) ON DELETE CASCADE,
    submitted_by        UUID,
    status              submission_status   NOT NULL DEFAULT 'submitted',
    -- << dynamic columns inserted here by platform at publish / field-add time >>
    -- e.g.:
    --   customer_name   TEXT,
    --   order_amount    NUMERIC(12,2),
    --   order_date      DATE,
    --   notes           TEXT,
    created_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_frm_<form_slug>_submitter ON :schema.frm_<form_slug> (submitted_by);
CREATE INDEX idx_frm_<form_slug>_status   ON :schema.frm_<form_slug> (status);
CREATE INDEX idx_frm_<form_slug>_created  ON :schema.frm_<form_slug> (created_at DESC);


-- ---------------------------------------------------------------------------
-- BUSINESS EVENTS  (analytics, activity feed, threshold monitoring)
-- ---------------------------------------------------------------------------

CREATE TABLE :schema.events (
    id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_type  VARCHAR(100) NOT NULL,       -- e.g. 'form.submitted', 'stock.updated'
    user_id     UUID,
    entity_type VARCHAR(80),
    entity_id   UUID,
    metadata    JSONB       NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);

-- Monthly partitions created at runtime by the platform.

CREATE INDEX idx_events_type    ON :schema.events (event_type, created_at DESC);
CREATE INDEX idx_events_user    ON :schema.events (user_id, created_at DESC);
CREATE INDEX idx_events_entity  ON :schema.events (entity_type, entity_id);

*/


-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Enable per-table after application roles are configured.
-- =============================================================================

-- Enable RLS
ALTER TABLE public.users                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_roles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_user_businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_definitions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_versions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_fields              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_access_rules        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dashboards               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications            ENABLE ROW LEVEL SECURITY;

-- RLS Policies rely on app setting current_setting('app.current_user_id')
-- and current_setting('app.current_business_id') injected by the API layer.

-- Example: users can read their own row; super_admins can read all
CREATE POLICY users_self_read ON public.users
    FOR SELECT USING (
        id = current_setting('app.current_user_id', TRUE)::UUID
        OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = current_setting('app.current_user_id', TRUE)::UUID
              AND u.platform_role = 'super_admin'
        )
    );

-- Example: form_definitions visible only to users assigned to that business
CREATE POLICY forms_business_isolation ON public.form_definitions
    FOR ALL USING (
        business_id IN (
            SELECT business_id FROM public.platform_user_businesses
            WHERE user_id = current_setting('app.current_user_id', TRUE)::UUID
            UNION
            SELECT business_id FROM public.business_members
            WHERE user_id = current_setting('app.current_user_id', TRUE)::UUID
        )
        OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = current_setting('app.current_user_id', TRUE)::UUID
              AND u.platform_role = 'super_admin'
        )
    );

-- (Add more policies per table following the same pattern)
