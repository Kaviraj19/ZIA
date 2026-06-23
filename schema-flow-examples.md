# ZIA Platform — End-to-End Flow with SQL Examples

**Scenario:** A medical clinic called *CarePoint* onboards onto ZIA. They need a
"Patient Intake" form, role-specific dashboards, and automated event tracking.

---

## PHASE 1 — Platform Setup

---

### Step 1 · Super Admin is seeded from `.env`

The very first user is created by the server on boot — not via the UI.

**Table: `public.users`**
```sql
INSERT INTO public.users (
    id, email, password_hash, platform_role,
    email_verified, is_active
) VALUES (
    'aaaaaaaa-0000-0000-0000-000000000001',
    'admin@zia.io',
    crypt('from_env_secret', gen_salt('bf')),
    'super_admin',
    TRUE, TRUE
);
```

---

### Step 2 · Super Admin registers the CarePoint business

**Table: `public.businesses`**
```sql
INSERT INTO public.businesses (
    id, business_code, name, slug,
    industry, timezone, schema_name,
    created_by
) VALUES (
    'bbbbbbbb-0000-0000-0000-000000000001',
    'BIZ-2024-CP01',
    'CarePoint Medical',
    'carepoint',
    'Healthcare', 'Asia/Kolkata',
    'biz_cp01',          -- Postgres schema created immediately after this insert
    'aaaaaaaa-0000-0000-0000-000000000001'
);
```

> The API then runs `CREATE SCHEMA biz_cp01` and bootstraps
> `raw_submissions`, `events` tables inside it.

**Audit log entry:**
```sql
INSERT INTO public.audit_logs (user_id, business_id, action, entity_type, entity_id, new_values)
VALUES (
    'aaaaaaaa-0000-0000-0000-000000000001',
    'bbbbbbbb-0000-0000-0000-000000000001',
    'business.create',
    'businesses',
    'bbbbbbbb-0000-0000-0000-000000000001',
    '{"name": "CarePoint Medical", "slug": "carepoint"}'
);
```

---

### Step 3 · Super Admin creates a Platform User

**Table: `public.users`**
```sql
INSERT INTO public.users (
    id, email, password_hash, first_name, last_name, platform_role
) VALUES (
    'cccccccc-0000-0000-0000-000000000001',
    'priya@carepoint.com',
    crypt('securepass123', gen_salt('bf')),
    'Priya', 'Sharma',
    'platform_user'
);
```

---

### Step 4 · Super Admin assigns Priya to manage CarePoint

**Table: `public.platform_user_businesses`**
```sql
INSERT INTO public.platform_user_businesses (
    user_id, business_id,
    can_manage_members, can_manage_forms,
    can_manage_dashboards, can_view_analytics,
    assigned_by
) VALUES (
    'cccccccc-0000-0000-0000-000000000001',
    'bbbbbbbb-0000-0000-0000-000000000001',
    TRUE, TRUE, TRUE, TRUE,
    'aaaaaaaa-0000-0000-0000-000000000001'
);
```

---

### Step 5 · Priya (Platform User) logs in → session created

**Table: `public.user_sessions`**
```sql
INSERT INTO public.user_sessions (
    user_id, refresh_token_hash, device_info,
    ip_address, expires_at
) VALUES (
    'cccccccc-0000-0000-0000-000000000001',
    encode(digest('random_token_xyz', 'sha256'), 'hex'),
    '{"browser": "Chrome", "os": "macOS", "version": "124"}',
    '122.161.45.10',
    NOW() + INTERVAL '30 days'
);
```

---

### Step 6 · Priya defines CarePoint's custom roles, then creates business members

Roles are no longer an enum. Priya creates whatever roles make sense for a clinic.
A different business (e.g. a retail store) would create 'Manager', 'Staff', 'Vendor' instead.

**Table: `public.business_roles`** — define roles first
```sql
INSERT INTO public.business_roles
    (id, business_id, name, slug, description, color, display_order, is_default, created_by)
VALUES
    -- Doctor: oversight, read-only on forms, can export
    ('role-doctor-001', 'bbbbbbbb-0000-0000-0000-000000000001',
     'Doctor', 'doctor', 'Clinic owner. Views analytics and all submissions.',
     '#6b7cff', 1, FALSE,
     'cccccccc-0000-0000-0000-000000000001'),

    -- Receptionist: submits forms and manages patient list
    ('role-recept-001', 'bbbbbbbb-0000-0000-0000-000000000001',
     'Receptionist', 'receptionist', 'Front-desk staff. Registers patients and reviews intake.',
     '#22c55e', 2, FALSE,
     'cccccccc-0000-0000-0000-000000000001'),

    -- Patient: submits their own form and views their history
    ('role-patient-001', 'bbbbbbbb-0000-0000-0000-000000000001',
     'Patient', 'patient', 'End customer. Self-registers and views their own submissions.',
     '#f59e0b', 3, TRUE,   -- is_default: auto-assigned if no role is specified
     'cccccccc-0000-0000-0000-000000000001');
```

> Another business — say a gym — would run their own inserts:
> `('Trainer', 'trainer', ...)`, `('Member', 'member', ...)`, `('Front Desk', 'front_desk', ...)`
> Zero platform changes needed.

**Table: `public.users`** — one insert per member
```sql
INSERT INTO public.users (id, email, password_hash, first_name, last_name, platform_role) VALUES
    ('dddddddd-0001', 'kavitha@carepoint.com', crypt('pass', gen_salt('bf')), 'Kavitha', 'Nair',  'platform_user'),
    ('dddddddd-0002', 'ravi@carepoint.com',    crypt('pass', gen_salt('bf')), 'Ravi',    'Kumar', 'platform_user'),
    ('dddddddd-0003', 'meena@gmail.com',       crypt('pass', gen_salt('bf')), 'Meena',   'Reddy', 'platform_user');
```

**Table: `public.business_members`** — assign via `role_id` (FK to `business_roles`)
```sql
INSERT INTO public.business_members (business_id, user_id, role_id, assigned_by) VALUES
    ('bbbbbbbb-0000-0000-0000-000000000001', 'dddddddd-0001', 'role-doctor-001', 'cccccccc-0000-0000-0000-000000000001'),
    ('bbbbbbbb-0000-0000-0000-000000000001', 'dddddddd-0002', 'role-recept-001', 'cccccccc-0000-0000-0000-000000000001'),
    ('bbbbbbbb-0000-0000-0000-000000000001', 'dddddddd-0003', 'role-patient-001','cccccccc-0000-0000-0000-000000000001');
```

---

## PHASE 2 — Form Builder

---

### Step 7 · Priya creates the "Patient Intake" form (draft)

**Table: `public.form_definitions`**
```sql
INSERT INTO public.form_definitions (
    id, business_id, name, slug, description,
    status, allow_anonymous, created_by
) VALUES (
    'eeeeeeee-0000-0000-0000-000000000001',
    'bbbbbbbb-0000-0000-0000-000000000001',
    'Patient Intake Form',
    'patient-intake',
    'Collects basic patient details before a consultation.',
    'draft', FALSE,
    'cccccccc-0000-0000-0000-000000000001'
);
```

---

### Step 8 · Priya adds fields to the form

**Table: `public.form_fields`**
```sql
INSERT INTO public.form_fields
    (id, form_id, field_key, label, field_type, is_required, display_order) VALUES

-- Section header (no data, visual only)
('ff000001', 'eeeeeeee-...', 'personal_info',  'Personal Information',  'section_header', FALSE, 0),

-- Text fields
('ff000002', 'eeeeeeee-...', 'full_name',       'Full Name',             'text',    TRUE,  1),
('ff000003', 'eeeeeeee-...', 'date_of_birth',   'Date of Birth',         'date',    TRUE,  2),
('ff000004', 'eeeeeeee-...', 'phone',           'Phone Number',          'phone',   TRUE,  3),
('ff000005', 'eeeeeeee-...', 'email',           'Email Address',         'email',   FALSE, 4),

-- Select with options
('ff000006', 'eeeeeeee-...', 'blood_group',     'Blood Group',           'select',  FALSE, 5),
('ff000007', 'eeeeeeee-...', 'symptoms',        'Current Symptoms',      'textarea',TRUE,  6),

-- Conditional: show only if symptoms mentions chest pain
('ff000008', 'eeeeeeee-...', 'chest_pain_since','Chest pain since when?','text',    FALSE, 7),

-- File upload
('ff000009', 'eeeeeeee-...', 'previous_reports','Previous Reports (PDF)','file',    FALSE, 8);
```

**Set options for blood_group select:**
```sql
UPDATE public.form_fields
SET options = '[
    {"label": "A+",  "value": "A+"},
    {"label": "A-",  "value": "A-"},
    {"label": "B+",  "value": "B+"},
    {"label": "B-",  "value": "B-"},
    {"label": "O+",  "value": "O+"},
    {"label": "O-",  "value": "O-"},
    {"label": "AB+", "value": "AB+"},
    {"label": "AB-", "value": "AB-"}
]'
WHERE id = 'ff000006';
```

**Set conditional logic on chest_pain_since:**
```sql
UPDATE public.form_fields
SET conditional_logic = '{
    "show_if": [
        {"field_key": "symptoms", "operator": "contains", "value": "chest pain"}
    ]
}'
WHERE id = 'ff000008';
```

---

### Step 9 · Priya adds validation rules

**Table: `public.form_field_validations`**
```sql
INSERT INTO public.form_field_validations (field_id, validation_type, validation_value, error_message) VALUES

-- Phone: must be 10-digit Indian number
('ff000004', 'regex',     '^[6-9]\\d{9}$',      'Enter a valid 10-digit mobile number'),
('ff000004', 'minLength', '10',                   'Phone number too short'),
('ff000004', 'maxLength', '10',                   'Phone number too long'),

-- Name: no numbers allowed
('ff000002', 'regex',     '^[A-Za-z\\s]+$',      'Name should contain only letters'),

-- Email: basic format
('ff000005', 'regex',     '^[^@]+@[^@]+\\.[^@]+$','Enter a valid email address');
```

---

### Step 10 · Priya publishes the form

Publishing creates an immutable version snapshot and provisions the typed table.

**Table: `public.form_versions`**
```sql
INSERT INTO public.form_versions (
    form_id, version_number, schema_snapshot,
    changelog, published_at, published_by, is_active
) VALUES (
    'eeeeeeee-0000-0000-0000-000000000001',
    1,
    -- Full snapshot of all form_fields at this moment (frozen forever):
    '{
        "fields": [
            {"key": "full_name",    "type": "text",    "required": true},
            {"key": "date_of_birth","type": "date",    "required": true},
            {"key": "phone",        "type": "phone",   "required": true},
            {"key": "email",        "type": "email",   "required": false},
            {"key": "blood_group",  "type": "select",  "options": ["A+","A-","B+","B-","O+","O-","AB+","AB-"]},
            {"key": "symptoms",     "type": "textarea","required": true},
            {"key": "chest_pain_since","type": "text", "conditional": true},
            {"key": "previous_reports","type": "file", "required": false}
        ]
    }',
    'Initial release.',
    NOW(),
    'cccccccc-0000-0000-0000-000000000001',
    TRUE
);
```

**Update form_definitions with table name + status:**
```sql
UPDATE public.form_definitions
SET
    status = 'published',
    current_version = 1,
    submission_table_name = 'frm_patient_intake'
WHERE id = 'eeeeeeee-0000-0000-0000-000000000001';
```

**API then runs DDL in biz_cp01 schema:**
```sql
CREATE TABLE biz_cp01.frm_patient_intake (
    id                  UUID              PRIMARY KEY DEFAULT uuid_generate_v4(),
    raw_submission_id   UUID              NOT NULL REFERENCES biz_cp01.raw_submissions(id),
    submitted_by        UUID,
    status              submission_status NOT NULL DEFAULT 'submitted',

    -- typed columns matching field_keys:
    full_name           TEXT,
    date_of_birth       DATE,
    phone               VARCHAR(15),
    email               VARCHAR(255),
    blood_group         VARCHAR(5),
    symptoms            TEXT,
    chest_pain_since    TEXT,
    previous_reports    TEXT,             -- stored file URL / object key

    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### Step 11 · Priya sets who can access the form

Rules reference `role_id` from `business_roles` — no enum, no platform constraint.
If CarePoint later adds a 'Nurse' role, Priya simply inserts another row here.

**Table: `public.form_access_rules`**
```sql
INSERT INTO public.form_access_rules
    (form_id, role_id, can_submit, can_view_own_submissions,
     can_view_all_submissions, can_export) VALUES

-- Receptionist: submit + see all + export (needs full patient list)
('eeeeeeee-0000-0000-0000-000000000001', 'role-recept-001',  TRUE,  TRUE, TRUE,  TRUE),

-- Patient: submit + see only their own records
('eeeeeeee-0000-0000-0000-000000000001', 'role-patient-001', TRUE,  TRUE, FALSE, FALSE),

-- Doctor: read-only oversight, no submit, full view, can export for reports
('eeeeeeee-0000-0000-0000-000000000001', 'role-doctor-001',  FALSE, TRUE, TRUE,  TRUE);

-- Later: a 'Nurse' role gets added with its own rule — zero migration needed
-- INSERT INTO public.form_access_rules (form_id, role_id, can_submit, can_view_all_submissions)
-- VALUES ('eeeeeeee-...', 'role-nurse-001', TRUE, TRUE);
```

---

## PHASE 3 — Dashboard Builder

---

### Step 12 · Priya builds role-specific dashboards

**Table: `public.dashboards`** — one per role, using `target_role_id`
```sql
INSERT INTO public.dashboards (id, business_id, name, target_role_id, is_default, created_by) VALUES
('dash-doctor-001', 'bbbbbbbb-...', 'Doctor Overview',    'role-doctor-001', TRUE, 'cccccccc-...'),
('dash-recept-001', 'bbbbbbbb-...', 'Receptionist View',  'role-recept-001', TRUE, 'cccccccc-...'),
('dash-patient-001','bbbbbbbb-...', 'My Health Portal',   'role-patient-001',TRUE, 'cccccccc-...');
-- A new 'Nurse' role dashboard can be added with no schema change:
-- INSERT INTO public.dashboards (..., target_role_id) VALUES (..., 'role-nurse-001');
```

**Table: `public.dashboard_widgets`** — widgets per dashboard
```sql
-- Owner dashboard: stat cards + bar chart + full table
INSERT INTO public.dashboard_widgets
    (dashboard_id, widget_type, title, data_source_type, data_source_config, position) VALUES

(
    'dash-owner-001', 'stat_card', 'Total Patients This Month',
    'form_submissions',
    '{"form_id": "eeeeeeee-...", "aggregate": "count", "filter": {"period": "this_month"}}',
    '{"x":0,"y":0,"w":3,"h":2}'
),
(
    'dash-owner-001', 'bar_chart', 'Daily Submissions (Last 30 Days)',
    'form_submissions',
    '{"form_id": "eeeeeeee-...", "group_by": "day", "date_field": "created_at"}',
    '{"x":3,"y":0,"w":9,"h":4}'
),
(
    'dash-owner-001', 'table', 'All Patient Submissions',
    'form_submissions',
    '{"form_id": "eeeeeeee-...", "columns": ["full_name","phone","blood_group","symptoms","created_at"], "sort": "created_at DESC"}',
    '{"x":0,"y":4,"w":12,"h":6}'
),

-- Employee dashboard: quick submit shortcut + recent list
(
    'dash-emp-001', 'form_shortcut', 'New Patient Intake',
    NULL,
    '{"form_id": "eeeeeeee-...", "button_label": "Register New Patient"}',
    '{"x":0,"y":0,"w":4,"h":3}'
),
(
    'dash-emp-001', 'recent_submissions', 'Recent Registrations',
    'form_submissions',
    '{"form_id": "eeeeeeee-...", "limit": 10}',
    '{"x":4,"y":0,"w":8,"h":6}'
),

-- Customer dashboard: their own submissions only
(
    'dash-cust-001', 'table', 'My Visits',
    'form_submissions',
    '{"form_id": "eeeeeeee-...", "filter": "submitted_by = current_user", "columns": ["symptoms","blood_group","created_at","status"]}',
    '{"x":0,"y":0,"w":12,"h":5}'
);
```

---

## PHASE 4 — Live Usage

---

### Step 13 · Meena (customer) logs in and submits the intake form

**Meena's session is created:**
```sql
INSERT INTO public.user_sessions (user_id, refresh_token_hash, ip_address, expires_at)
VALUES ('dddddddd-0003', encode(digest('meena_token', 'sha256'), 'hex'), '49.205.10.22', NOW() + INTERVAL '7 days');
```

**Step A — Raw submission is written first (in biz_cp01 schema):**

**Table: `biz_cp01.raw_submissions`**
```sql
INSERT INTO biz_cp01.raw_submissions (
    id, form_id, form_version, submitted_by,
    submission_data, ip_address, status
) VALUES (
    'sub-001',
    'eeeeeeee-0000-0000-0000-000000000001',
    1,
    'dddddddd-0003',
    '{
        "full_name":        "Meena Reddy",
        "date_of_birth":    "1990-03-15",
        "phone":            "9876543210",
        "email":            "meena@gmail.com",
        "blood_group":      "O+",
        "symptoms":         "Recurring headache and fatigue",
        "chest_pain_since": null,
        "previous_reports": "https://cdn.zia.io/biz_cp01/reports/meena_mri.pdf"
    }',
    '49.205.10.22',
    'submitted'
);
```

**Step B — Typed row inserted into the form-specific table:**

**Table: `biz_cp01.frm_patient_intake`**
```sql
INSERT INTO biz_cp01.frm_patient_intake (
    raw_submission_id, submitted_by,
    full_name, date_of_birth, phone, email,
    blood_group, symptoms, chest_pain_since, previous_reports,
    status
) VALUES (
    'sub-001',
    'dddddddd-0003',
    'Meena Reddy',
    '1990-03-15',
    '9876543210',
    'meena@gmail.com',
    'O+',
    'Recurring headache and fatigue',
    NULL,
    'https://cdn.zia.io/biz_cp01/reports/meena_mri.pdf',
    'submitted'
);
```

**Step C — Event fired for analytics/workflow triggers:**

**Table: `biz_cp01.events`**
```sql
INSERT INTO biz_cp01.events (event_type, user_id, entity_type, entity_id, metadata)
VALUES (
    'form.submitted',
    'dddddddd-0003',
    'form_definitions',
    'eeeeeeee-0000-0000-0000-000000000001',
    '{"form_name": "Patient Intake Form", "version": 1, "submission_id": "sub-001"}'
);
```

**Step D — Notification sent to Dr. Kavitha (owner):**

**Table: `public.notifications`**
```sql
INSERT INTO public.notifications (
    user_id, business_id, channel, type,
    title, body, action_url, data
) VALUES (
    'dddddddd-0001',
    'bbbbbbbb-0000-0000-0000-000000000001',
    'in_app',
    'form.submitted',
    'New Patient Registration',
    'Meena Reddy submitted the Patient Intake Form.',
    '/dashboard/submissions/sub-001',
    '{"submission_id": "sub-001", "submitted_by": "Meena Reddy"}'
);
```

**Step E — Audit log:**

**Table: `public.audit_logs`**
```sql
INSERT INTO public.audit_logs (
    user_id, business_id, action, entity_type, entity_id, new_values
) VALUES (
    'dddddddd-0003',
    'bbbbbbbb-0000-0000-0000-000000000001',
    'form.submitted',
    'form_definitions',
    'eeeeeeee-0000-0000-0000-000000000001',
    '{"submission_id": "sub-001", "form_version": 1}'
);
```

---

### Step 14 · Dr. Kavitha (owner) views her dashboard

The `Owner Overview` dashboard loads — each widget queries:

**Stat card — total patients this month:**
```sql
SELECT COUNT(*) AS total_patients
FROM biz_cp01.frm_patient_intake
WHERE created_at >= date_trunc('month', NOW());
-- Result: 1
```

**Bar chart — daily submissions last 30 days:**
```sql
SELECT
    date_trunc('day', created_at) AS day,
    COUNT(*)                      AS count
FROM biz_cp01.frm_patient_intake
WHERE created_at >= NOW() - INTERVAL '30 days'
GROUP BY 1
ORDER BY 1;
```

**Full patient table:**
```sql
SELECT full_name, phone, blood_group, symptoms, created_at, status
FROM biz_cp01.frm_patient_intake
ORDER BY created_at DESC;
```

---

### Step 15 · Ravi (employee/receptionist) reviews and approves Meena's submission

**Update status in typed table:**
```sql
UPDATE biz_cp01.frm_patient_intake
SET status = 'approved',
    updated_at = NOW()
WHERE raw_submission_id = 'sub-001';
```

**Mirror status in raw_submissions:**
```sql
UPDATE biz_cp01.raw_submissions
SET status = 'approved',
    reviewed_by = 'dddddddd-0002',
    reviewed_at = NOW(),
    review_notes = 'Appointment scheduled for 25 Jun 10:00 AM'
WHERE id = 'sub-001';
```

**Audit log:**
```sql
INSERT INTO public.audit_logs (user_id, business_id, action, entity_type, entity_id, old_values, new_values)
VALUES (
    'dddddddd-0002',
    'bbbbbbbb-0000-0000-0000-000000000001',
    'submission.approved',
    'raw_submissions',
    'sub-001',
    '{"status": "submitted"}',
    '{"status": "approved", "review_notes": "Appointment scheduled for 25 Jun 10:00 AM"}'
);
```

**Notification back to Meena:**
```sql
INSERT INTO public.notifications (user_id, business_id, channel, type, title, body)
VALUES (
    'dddddddd-0003',
    'bbbbbbbb-0000-0000-0000-000000000001',
    'in_app',
    'submission.approved',
    'Your intake form has been approved',
    'Your appointment is scheduled for 25 Jun at 10:00 AM. Please arrive 10 min early.'
);
```

---

## PHASE 5 — Form Versioning (field added later)

---

### Step 16 · Priya adds a new field — "Emergency Contact"

New fields are always added to the *live* form_fields, and a new version is
published. Old submissions retain their original version's schema_snapshot.

**Table: `public.form_fields`**
```sql
INSERT INTO public.form_fields (form_id, field_key, label, field_type, is_required, display_order)
VALUES ('eeeeeeee-...', 'emergency_contact', 'Emergency Contact Name', 'text', FALSE, 9);
```

**New version snapshot published:**
```sql
INSERT INTO public.form_versions (form_id, version_number, schema_snapshot, changelog, is_active)
VALUES (
    'eeeeeeee-...',
    2,
    '{ ...full fields including emergency_contact... }',
    'Added Emergency Contact field.',
    TRUE
);

-- Deactivate v1
UPDATE public.form_versions SET is_active = FALSE WHERE form_id = 'eeeeeeee-...' AND version_number = 1;

-- Bump current version
UPDATE public.form_definitions SET current_version = 2 WHERE id = 'eeeeeeee-...';
```

**API adds column to the typed table (non-breaking, nullable):**
```sql
ALTER TABLE biz_cp01.frm_patient_intake
ADD COLUMN emergency_contact TEXT;
```

> Meena's old submission still exists unchanged. Any new submission
> from version 2 onwards will also populate `emergency_contact`.

---

## All Tables — Quick Reference

| Table | When it's written |
|---|---|
| `public.users` | Seeding super admin; platform user creates members |
| `public.user_sessions` | Every login |
| `public.businesses` | Super admin registers a business |
| `public.business_roles` | Platform user defines custom roles for a business (e.g. Doctor, Receptionist, Patient) |
| `public.business_members` | Platform user assigns a user to a business with a `role_id` FK |
| `public.platform_user_businesses` | Super admin assigns platform user to a business |
| `public.audit_logs` | Every create / update / delete action across the platform |
| `public.notifications` | Form submitted, submission approved, threshold breached |
| `public.form_definitions` | Platform user creates a form |
| `public.form_versions` | Platform user publishes or updates a form |
| `public.form_fields` | Platform user adds/edits fields in draft |
| `public.form_field_validations` | Platform user attaches validation rules to a field |
| `public.form_access_rules` | Platform user sets per-role form permissions using `role_id` |
| `public.dashboards` | Platform user creates a dashboard scoped to a `role_id` |
| `public.dashboard_widgets` | Platform user drags a widget onto a dashboard |
| `public.workflow_definitions` | (Post-MVP) Platform user builds an automation |
| `public.workflow_run_logs` | (Post-MVP) Every time a workflow fires |
| `biz_cp01.raw_submissions` | Every form submission (all forms, raw JSONB) |
| `biz_cp01.frm_patient_intake` | Every form submission (typed, queryable columns) |
| `biz_cp01.events` | Any platform event for analytics / workflow triggers |
