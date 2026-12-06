# Product Requirements Document (PRD): BDCA Event Management & Participant Hub

- **Project Name:** BDCA Events System
- **Subdomain:** `events.bidarcyberarmy.org`
- **Organization:** Bina Darma Cyber Army (BDCA)
- **Status:** Ready for Implementation

---

## 1. Product Overview & Objectives

### 1.1. Background
Previously, Bina Darma Cyber Army (BDCA) managed event registrations using standalone Google Forms per event. This fragmented approach caused participant data to be scattered across separate spreadsheets, making it difficult to track returning participants, identify drop-offs, prevent duplicate entries, or showcase past event documentation in a unified platform.

### 1.2. Core Objectives
1. **Centralized Event Hub:** Publish upcoming events (with native web registration) and showcase past events complete with documentation galleries and recaps.
2. **Unified Participant Master Database:** Maintain a single source of truth for all participants across every BDCA event—supporting both internal campus events (requiring NIM) and public events (general audience).
3. **Participant Retention & CRM Insights:** Enable BDCA committee admins to segment participants (e.g., already registered for the active event, frequent/loyal attendees, past attendees who haven't registered yet) without manual CSV merging.
4. **Strict Anti-Duplicate Enforcement:** Guarantee clean participant data by strictly enforcing uniqueness on **WhatsApp Number** and **NIM**, while seamlessly linking returning participants across multiple events.

### 1.3. Target Users
1. **Participants (Students & Public):** Browse upcoming/past events, register directly via mobile-friendly web forms without needing to create an account/password, and view event documentation.
2. **BDCA Committee (Admins):** Create and manage events, configure audience modes and custom registration fields, monitor retention segments, export registrant lists, copy WhatsApp numbers for outreach, and upload post-event documentation.

---

## 2. Tech Stack & Design Direction

- **Framework:** Next.js 16 (App Router, TypeScript strict mode)
- **Database & ORM:** PostgreSQL (Supabase Transaction Pooler) + Drizzle ORM
- **Authentication:** Better-Auth (`disableSignUp: true`, 2 roles: `COMMITTEE` & `SUPER_ADMIN`; public registration requires no login)
- **File Storage:** Cloudinary Signed Direct Upload (for event posters and post-event photo galleries, delivered with `f_auto,q_auto`)
- **Styling & UI Components:** Tailwind CSS + shadcn/ui
- **Design Aesthetic:**
  - Clean, minimalist, high-contrast editorial & engineering aesthetic.
  - Disciplined typography, structured card grids, clear status badges, and fast mobile-first forms (optimized for traffic coming from Instagram bio links and WhatsApp broadcast groups).
  - Avoid cliché neon hacker tropes, heavy glassmorphism, or decorative mock terminals.

---

## 3. Functional Requirements

### 3.1. Public Event Hub (`/` and `/events/[slug]`)
- **Landing Page (`/`):**
  - **Featured Upcoming Event Hero:** Highlights the primary open event with date, venue/format, quota indicator, and direct registration CTA.
  - **Upcoming Events Section:** Grid of scheduled events displaying poster thumbnail, title, date/time, location/format (`Online` / `Offline`), audience badge (`Khusus Mahasiswa UBD` vs `Umum`), and registration status (`OPEN`, `UPCOMING`, `CLOSED`).
  - **Past Events & Documentation Archive:** Filterable catalog of completed events showcasing cover photos, participant counts, and quick links to view full documentation.
- **Event Detail Page (`/events/[slug]`):**
  - Displays full event description (Markdown), schedule, speaker details, venue/platform info, and audience requirements.
  - **When `status === 'OPEN'`:** Displays the native web registration form (auto-locks if `max_quota` is reached).
  - **When `status === 'CLOSED'`:** Displays a clear registration-closed notice.
  - **When `status === 'COMPLETED'`:** Replaces the registration form with the **Post-Event Documentation & Recap Section** (photo gallery with lightbox view, recap summary, and optional material/recording links).

### 3.2. Hybrid Audience Mode & Dynamic Registration Form
Each event is configured by an Admin with an `audience_type`:
1. **`CAMPUS_ONLY` (Internal Mahasiswa UBD):**
   - **Required Core Fields:** `Full Name`, `NIM`, `WhatsApp Number`, `Program Studi` (`Email` optional / omitted on public form to keep mobile registration fast).
   - `institution` is automatically set to `'Universitas Bina Darma'`.
2. **`PUBLIC` (Terbuka untuk Umum):**
   - **Required Core Fields:** `Full Name`, `WhatsApp Number`, `Instansi / Asal` (e.g., Mahasiswa Kampus Lain, Umum, Siswa; `NIM` and `Email` omitted on public form).
3. **Dynamic Event-Specific Custom Fields (`custom_fields` JSONB):**
   - Admins can attach optional extra questions per event (e.g., `text`, `textarea`, `select`, `url` for proof of Instagram follow/story share).
   - Answers are stored per registration in `event_registrations.custom_answers` so the master `participants` schema remains clean.

### 3.3. Anti-Duplicate & Identity Resolution Engine (WhatsApp & NIM Strict)
The system enforces strict uniqueness exclusively on **WhatsApp Number** and **NIM** (when provided). **Full Name** and **Email** are intentionally non-unique so different participants with identical names are never blocked, and returning participants with minor name spelling variations or updated emails seamlessly link to their existing master profile.

#### A. Input Normalization Pipeline (Executes before every lookup/insert)
- `nim`: Trim whitespace, convert to uppercase, strip non-alphanumeric characters (empty string becomes `NULL`).
- `whatsapp`: Strip spaces, dashes, and parentheses; convert leading `08` or `+628` into canonical `628` format.
- `full_name`: Trim whitespace and collapse multiple spaces into single spaces (non-unique).
- `email`: Trim whitespace and convert to lowercase (non-unique).

#### B. Database-Level Constraints (`participants` table)
- `UNIQUE` partial index on `nim` (`WHERE nim IS NOT NULL`).
- `UNIQUE` constraint on `whatsapp`.
- No unique constraint on `full_name` or `email`.
- Composite `UNIQUE(event_id, participant_id)` on `event_registrations`.

#### C. Registration Submission & Conflict Resolution Logic
When a user submits a registration for `event_id` (executed inside a database transaction):
1. Normalize `nim`, `whatsapp`, `full_name`, and `email`.
2. Query `participants` for any row matching `whatsapp = input.whatsapp` OR (`input.nim IS NOT NULL` AND `nim = input.nim`).
3. **Scenario 1 — No Match Found (Brand New Participant):**
   - Insert a new record into `participants`.
   - Insert a new record into `event_registrations` for `event_id`.
4. **Scenario 2 — Matches Single Existing Participant Cleanly:**
   - Matched by `whatsapp` (where `input.nim` is `NULL`, matches `participant.nim`, or `participant.nim` is currently `NULL`), OR matched by `nim` (where `input.whatsapp` matches `participant.whatsapp`).
   - Check if `(event_id, participant.id)` already exists in `event_registrations`:
     - **If YES:** Reject with HTTP 409 and message: `"Kamu sudah terdaftar pada event ini."`
     - **If NO:** Update `full_name` and `email` to the latest submitted values, populate `nim` and `prodi` if previously `NULL` (e.g., a participant who previously joined a `PUBLIC` event now registers for a `CAMPUS_ONLY` event), and insert into `event_registrations`.
5. **Scenario 3 — WhatsApp / NIM Conflict (Anti-Double Block):**
   - Triggered if:
     - `whatsapp` matches Participant A while `nim` matches Participant B; OR
     - `nim` matches Participant A, but `input.whatsapp` differs from `participant.whatsapp`; OR
     - `whatsapp` matches Participant A, and `participant.nim` is already set to a different value than `input.nim`.
   - **Action:** Reject immediately with HTTP 409 and return a clear Indonesian error message: *"Data bentrok: NIM dan No. WhatsApp terhubung dengan data peserta yang berbeda. Gunakan NIM dan No. WhatsApp yang sama dengan pendaftaran sebelumnya, atau hubungi panitia."*

### 3.4. Admin Dashboard & Participant Retention CRM (`/admin`)
- **Authentication & Protection:** All `/admin/*` routes and `/api/admin/*` endpoints require a valid active admin session (`COMMITTEE` or `SUPER_ADMIN`). User management (`/admin/users`), audit logs (`/admin/audit-logs`), and manual master participant edits/deletions are restricted exclusively to `SUPER_ADMIN`.
- **Dashboard Overview (`/admin`):**
  - Summary KPI cards: Total Events Held, Total Unique Participants (Master DB), Total Cumulative Registrations, and Repeat Participant Rate (%).
  - Quick view of the active event's registration progress vs. quota.
- **Event Management (`/admin/events`):**
  - Create, edit, and delete events.
  - Lifecycle status switcher: `DRAFT` -> `OPEN` -> `CLOSED` -> `COMPLETED` (and `CANCELLED`).
  - Dynamic custom field builder (add/remove/reorder custom questions per event).
  - **Per-Event Registrant View (`/admin/events/[id]`):** Searchable table of registrants for that specific event alongside event settings, including their `custom_answers`, with 1-click **Export CSV**.
- **Master Participant Directory & Retention Filters (`/admin/participants`):**
  - Displays every unique participant in the master database with columns: `NIM`, `Full Name`, `WhatsApp`, `Email`, `Institution / Prodi`, `Total Events Joined`, and `Event History Badges`.
  - **1-Click Smart Retention Segment Filters:**
    1. **Sudah Daftar (Active Event):** Participants registered in the currently active/selected upcoming event.
    2. **Sering Daftar / Loyalist:** Participants with `total_events_joined >= 2` (sortable by highest participation count).
    3. **Pernah Daftar, Kali Ini Belum (Drop-off / Target Follow-Up):** Participants with `total_events_joined >= 1` in past events who do **NOT** have a registration in the latest `OPEN` event.
    4. **Peserta Baru (First-Timers):** Participants with `total_events_joined === 1`.
  - **Bulk Outreach Utility:** A **"Copy All WhatsApp Numbers"** button on any filtered list (formatted cleanly for WhatsApp broadcast tools) plus CSV export.
  - **Manual Profile Edit (`SUPER_ADMIN`):** Super Admin capability to edit a participant's `nim`, `whatsapp`, `full_name`, or `email` (with before/after audit log) in case a student legitimately changes their phone number or makes a typo.
- **Post-Event Documentation Manager (`/admin/events/[id]/documentation`):**
  - Multi-image uploader for event photos with drag-and-drop reordering and optional captions.
  - Markdown editor for `recap_summary` and input for `material_url` (slides, GitHub repo, or YouTube recording).

---

## 4. Database Schema Specification

### 4.1. `events`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | Primary Key (`defaultRandom()`) |
| `slug` | `varchar(255)` | Unique, Not Null, Indexed |
| `title` | `varchar(255)` | Not Null |
| `description` | `text` | Not Null (Markdown supported) |
| `poster_url` | `text` | Nullable |
| `poster_public_id` | `varchar(255)` | Nullable (Cloudinary `public_id` for cleanup) |
| `event_date` | `timestamp` | Not Null |
| `location` | `varchar(255)` | Not Null (Venue name or Online platform label) |
| `audience_type` | `enum` | `'CAMPUS_ONLY' \| 'PUBLIC'`, Not Null |
| `status` | `enum` | `'DRAFT' \| 'OPEN' \| 'CLOSED' \| 'COMPLETED' \| 'CANCELLED'`, Default `'DRAFT'` |
| `max_quota` | `integer` | Nullable (`NULL` = unlimited) |
| `custom_fields` | `jsonb` | Default `'[]'` (Array of `{ id, label, type, required, options }`) |
| `recap_summary` | `text` | Nullable (Post-event summary) |
| `material_url` | `text` | Nullable (External link to slides/recording) |
| `created_at` | `timestamp` | Default `now()`, Not Null |
| `updated_at` | `timestamp` | Default `now()`, Not Null |

### 4.2. `participants` (Master Student & Public Directory)
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | Primary Key (`defaultRandom()`) |
| `nim` | `varchar(30)` | Unique partial index (`WHERE nim IS NOT NULL`), Nullable |
| `whatsapp` | `varchar(25)` | Unique, Not Null (Canonical `628...` format) |
| `full_name` | `varchar(255)` | Not Null (Non-unique — updated on latest registration) |
| `email` | `varchar(255)` | Not Null (Lowercase, non-unique — updated on latest registration) |
| `institution` | `varchar(255)` | Nullable (Auto-filled `'Universitas Bina Darma'` when `nim` is provided) |
| `prodi` | `varchar(150)` | Nullable |
| `created_at` | `timestamp` | Default `now()`, Not Null |
| `updated_at` | `timestamp` | Default `now()`, Not Null |

### 4.3. `event_registrations`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | Primary Key (`defaultRandom()`) |
| `event_id` | `uuid` | Foreign Key -> `events.id` (`ON DELETE CASCADE`), Not Null |
| `participant_id` | `uuid` | Foreign Key -> `participants.id` (`ON DELETE RESTRICT`), Not Null |
| `custom_answers` | `jsonb` | Default `'[]'` (Snapshot array of `{ fieldId, label, value }` matching `events.custom_fields`) |
| `registered_at` | `timestamp` | Default `now()`, Not Null |
| *Constraint* | `UNIQUE` | Composite unique index on `(event_id, participant_id)` |

### 4.4. `event_documentations`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | Primary Key (`defaultRandom()`) |
| `event_id` | `uuid` | Foreign Key -> `events.id` (`ON DELETE CASCADE`), Not Null |
| `image_url` | `text` | Not Null |
| `image_public_id` | `varchar(255)` | Not Null (Cloudinary `public_id` for cleanup) |
| `caption` | `varchar(255)` | Nullable |
| `sort_order` | `integer` | Default `0`, Not Null |
| `uploaded_at` | `timestamp` | Default `now()`, Not Null |

---

## 5. Edge Cases & Validation Rules

1. **WhatsApp Format Normalization:**
   - Inputs like `0812-3456-7890`, `+62 812 3456 7890`, and `6281234567890` must all normalize to `6281234567890` before any database query or uniqueness check.
   - Reject invalid phone lengths (`< 10` or `> 15` digits after normalization).
2. **Quota Race Condition Prevention:**
   - Check current registration count against `events.max_quota` inside the same database transaction when inserting into `event_registrations` so concurrent submissions cannot exceed `max_quota`.
3. **Partial Unique Index on `nim`:**
   - Ensure the SQL migration explicitly uses `CREATE UNIQUE INDEX participants_nim_unique ON participants (nim) WHERE nim IS NOT NULL;` and empty `nim` inputs are converted to `NULL` (never stored as `""`).
4. **Deleting Events vs. Participants:**
   - Deleting an event cascades to `event_registrations` and `event_documentations`, while preserving the master `participants` record (`ON DELETE RESTRICT` prevents accidental deletion of a participant who still has registration history).

---

## 6. Implementation Milestones

1. **Milestone 1 — Project Setup, Schema & Migrations:**
   - Initialize Next.js (TypeScript, Tailwind CSS, shadcn/ui) and Drizzle ORM.
   - Define `events`, `participants`, `event_registrations`, and `event_documentations` tables with the partial unique index on `nim` and unique constraint on `whatsapp`.
   - Set up Admin authentication and seed script for an initial admin user.
2. **Milestone 2 — Registration & Identity Resolution Service:**
   - Implement `normalizeParticipantInput()` and transactional `registerParticipantToEvent()`.
   - Write automated tests verifying: (a) new participant creation, (b) returning participant linking & profile enrichment (`PUBLIC` -> `CAMPUS_ONLY`), (c) duplicate registration rejection on the same event, and (d) WhatsApp/NIM cross-conflict HTTP 409 rejection.
3. **Milestone 3 — Public Event Hub & Dynamic Registration UI:**
   - Build `/` (Upcoming & Past Events) and `/events/[slug]` (Event Detail + Dynamic Registration Form).
   - Handle `CAMPUS_ONLY` vs `PUBLIC` field rendering, dynamic `custom_fields`, quota checks, and clear inline Indonesian error/success alerts.
4. **Milestone 4 — Admin Dashboard, Retention CRM & Exports:**
   - Build `/admin` KPIs, `/admin/events` CRUD + custom field builder, and `/admin/events/[id]/registrants` with CSV export.
   - Build `/admin/participants` with the 4 retention segment filters (`Active`, `Loyalist`, `Drop-off / Belum Daftar`, `First-Timer`), manual participant editor, and bulk WhatsApp number copy.
5. **Milestone 5 — Post-Event Documentation Gallery:**
   - Build `/admin/events/[id]/documentation` for multi-photo uploads, captions, ordering, and recap notes.
   - Render the documentation gallery and recap section on `/events/[slug]` when event status is `COMPLETED`.