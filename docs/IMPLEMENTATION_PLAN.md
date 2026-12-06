# Implementation Plan — BDCA Events (`events.bidarcyberarmy.org`)

This document is the step-by-step execution roadmap for coding agents. Work **strictly one phase at a time**. Do not start the next phase until all acceptance criteria, verification commands (gates), and required subagent reviews for the current phase have passed.

## Global Phase Workflow
1. **Main Agent Implementation:** Re-read `docs/` and implement only the current phase scope.
2. **Local Verification (Gate):** Run required terminal commands (`tsc --noEmit`, `vitest run`, `npm run build`, etc.) until all pass.
3. **Specialist Subagent Review:** Invoke only the assigned read-only subagent(s) with specific changed file paths. Never invoke subagents mid-implementation.
4. **Fix & Re-Verify:** Main agent resolves all `High`/`Medium` findings and re-runs affected verification gates.
5. **Docs Sync & Phase Sign-Off:** Check off completed tasks in this file and sync any schema/route/env changes in `docs/ARCHITECTURE.md` or `.env.example`.

---

## Phase 1: Foundation, Database & Authentication
**Dependencies:** None

### Scope
- Initialize Next.js 16 (App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui) and startup env validation (`src/lib/env.ts`).
- Configure Drizzle ORM + Supabase Transaction Pooler (`max: 1`, `prepare: false`, `ssl: "require"`).
- Define all database tables and enums in `src/db/schema.ts`:
  - `events` (status enum: `DRAFT | OPEN | CLOSED | COMPLETED | CANCELLED`, audience enum: `CAMPUS_ONLY | PUBLIC`, `poster_public_id`)
  - `participants` (`whatsapp` UNIQUE, `nim` partial UNIQUE `WHERE nim IS NOT NULL`, `full_name` & `email` non-unique)
  - `event_registrations` (composite UNIQUE `(event_id, participant_id)` + separate `INDEX(participant_id)`)
  - `event_documentations` (`INDEX(event_id)`, `image_public_id`)
  - `audit_logs`, `rate_limits`, and Better-Auth tables (`user` with `role` enum `COMMITTEE | SUPER_ADMIN` & `is_active`, `session`, `account`, `verification`).
- Generate version-controlled Drizzle SQL migrations and verify `WHERE nim IS NOT NULL` exists on `participants_nim_unique`.
- Configure Better-Auth (`emailAndPassword: { enabled: true, disableSignUp: true }`), `src/proxy.ts` (optimistic session cookie redirect for `/admin/*`), and server-side guards `requireStaff()` and `requireSuperAdmin()`.
- Build `/admin/login` and `src/db/seed.ts` (must abort if `NODE_ENV === "production"` unless an explicit override flag is passed).

### Expected Files
- `src/lib/env.ts`, `src/lib/errors.ts`, `src/lib/auth.ts`
- `src/db/index.ts`, `src/db/schema.ts`, `src/db/seed.ts`, `src/db/migrations/*`, `drizzle.config.ts`
- `src/proxy.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/admin/login/page.tsx`

### Checklist & Acceptance Criteria
- [x] `npx drizzle-kit migrate` runs cleanly on a fresh empty test database.
- [x] Generated SQL migration explicitly includes `participants_nim_unique ... WHERE nim IS NOT NULL`.
- [x] Public sign-up is completely disabled; roles are stored in DB and never accepted from frontend input.
- [x] `requireStaff()` allows `COMMITTEE` and `SUPER_ADMIN` (blocks inactive users); `requireSuperAdmin()` allows only `SUPER_ADMIN`.
- [x] Seed script creates 1 `SUPER_ADMIN` and sample events in development, and safely aborts in production.

### Verification Gate
- `npx tsc --noEmit`
- `npm run lint`
- `npx vitest run` (auth & role guard unit tests)

### Subagent Review
- **`db-logic-reviewer`** (schema, constraints, partial unique index, pooler config)
- **`security-reviewer`** (Better-Auth `disableSignUp`, `src/proxy.ts` vs server-side guards, seed safety)

---

## Phase 2: Registration Engine & Security
**Dependencies:** Phase 1 complete

### Scope
- Implement `normalizeParticipantInput()` (`whatsapp` -> canonical `628...`, `nim` -> uppercase or `null`, `fullName` -> collapsed spaces, `email` -> lowercase) and Zod schemas.
- Implement PostgreSQL-backed atomic rate limiter (`src/lib/services/rate-limit.ts`) with expired-row cleanup (per IP: 10 req/10m; per IP + event: 5 req/10m).
- Implement `registerParticipantToEvent()` inside `db.transaction()`:
  - Lock `events` row with `SELECT ... FOR UPDATE`.
  - Verify event `status === 'OPEN'` and quota not exceeded.
  - Execute anti-double & identity resolution (Scenario 1: new; Scenario 2: clean match + profile enrichment + same-event duplicate check; Scenario 3: WA/NIM cross-conflict -> HTTP 409).
  - Store `custom_answers` as a snapshot array (`[{ fieldId, label, value }]`) so future form edits do not corrupt past answers.
  - Map PostgreSQL `23505` errors specifically by constraint name.
- Build `POST /api/events/[slug]/register`.

### Expected Files
- `src/lib/validators/registration.ts`
- `src/lib/services/rate-limit.ts`
- `src/lib/services/registration.ts`
- `src/app/api/events/[slug]/register/route.ts`
- `src/lib/services/__tests__/registration.integration.test.ts`

### Checklist & Acceptance Criteria
- [x] Integration tests run against a **real PostgreSQL test database** (not mocked).
- [x] New participant registration works for both `CAMPUS_ONLY` and `PUBLIC`.
- [x] Returning participant links via `whatsapp`, updates `fullName`/`email`, and enriches `nim` if previously `null`.
- [x] Two distinct participants with the exact same `fullName` both succeed.
- [x] Same participant registering twice for the same event returns HTTP `409` with `"Kamu sudah terdaftar pada event ini."`.
- [x] Cross-conflict (existing NIM with different WA, or existing WA with different NIM) returns HTTP `409` without auto-merging.
- [x] Concurrent requests targeting the last 1 quota slot allow exactly 1 winner and reject the rest.
- [x] Rate limiter enforces limits atomically and returns HTTP `429`.

### Verification Gate
- `npx tsc --noEmit`
- `npx vitest run` (all real-DB integration tests passing)

### Subagent Review
- **`db-logic-reviewer`** (transaction locking, normalization, 23505 mapping, concurrency test validity)
- **`security-reviewer`** (rate limiting atomicity, Zod validation, zero raw DB error leakage)

---

## Phase 3: Public Event Hub & Native Registration UI
**Dependencies:** Phase 2 complete

### Scope
- Build `/` Public Event Hub (Featured open event hero, Upcoming/Open events grid with clear status badges `OPEN | UPCOMING | COMPLETED | CANCELLED`, and Past Events archive).
- Build `/events/[slug]` dynamic RSC page with `generateMetadata()` for WhatsApp/Instagram Open Graph previews (publicly accessible poster URL, title, description).
- Build mobile-first `RegistrationForm` component supporting `CAMPUS_ONLY`, `PUBLIC`, and dynamic `custom_fields`.
- Ensure form **preserves all user inputs** on HTTP 409 conflict or network failure, disables submit button while in-flight, and displays clear Indonesian inline alerts and success confirmation.

### Expected Files
- `src/app/(public)/layout.tsx`, `src/app/(public)/page.tsx`, `src/app/(public)/events/[slug]/page.tsx`
- `src/lib/format.ts`
- `src/components/public/public-navbar.tsx`, `src/components/public/public-footer.tsx`, `src/components/public/status-badges.tsx`
- `src/components/public/event-poster-fallback.tsx`, `src/components/public/quota-progress.tsx`, `src/components/public/agenda-timeline.tsx`, `src/components/public/archive-photo-card.tsx`, `src/components/public/registration-form.tsx`

### Checklist & Acceptance Criteria
- [x] Clean, minimalist, high-contrast aesthetic (strictly adhering to `AGENTS.md` UI blacklist).
- [x] Fully usable on 360px–430px mobile viewports.
- [x] All user-facing copy, labels, and error alerts are in natural Indonesian.
- [x] `generateMetadata()` outputs valid Open Graph title, description, and image URL.
- [x] Form retains entered values when a 409 conflict or network error occurs.

### Verification Gate
- `npx tsc --noEmit`
- `npm run lint`

### Subagent Review
- **`ui-ux-reviewer`** (mobile-first layout, design blacklist compliance, Indonesian copy, 409 error UX)

---

## Phase 4: Admin Dashboard, Event CRUD & Retention CRM
**Dependencies:** Phase 3 complete

### Scope
- Build `/admin` layout (`requireStaff()`) and overview KPI cards (Total Events, Unique Participants, Total Valid Registrations, Repeat Rate).
- Build `/admin/events` CRUD, status switcher (`DRAFT | OPEN | CLOSED | COMPLETED | CANCELLED`), `CustomFieldBuilder`, and `revalidatePath()` invalidation.
- Enforce `SELECT ... FOR UPDATE` when updating `max_quota` (reject lowering `max_quota` below current valid registrant count) and log all admin mutations to `audit_logs`.
- Build per-event registrant table with search and safe CSV export (`src/lib/csv.ts` escaping `=`, `+`, `-`, `@`, `\t`, `\r`).
- Implement `src/lib/services/retention.ts` with `RETENTION_CONFIG = { LOYALIST_MIN_EVENTS: 2 }` and 4 **independent, combinable** filters (excluding `CANCELLED` events):
  - `ACTIVE`: Registered in the selected/latest `OPEN` event.
  - `DROPOFF`: Has $\ge 1$ valid past registration, but NOT registered in the selected/latest `OPEN` event.
  - `LOYALIST`: Has $\ge 2$ valid registrations across BDCA history.
  - `FIRST_TIMER`: Has exactly `1` valid registration.
- Build `/admin/participants` directory with combinable filter controls and 1-click **"Copy Nomor WA"** bulk utility.

### Expected Files
- `src/lib/http.ts`, `src/lib/utils/csv.ts`, `src/lib/validators/event.ts`
- `src/lib/services/audit.ts`, `src/lib/services/events.ts`, `src/lib/services/analytics.ts`, `src/lib/services/export.ts`, `src/lib/services/retention.ts`
- `src/app/api/admin/events/**`, `src/app/api/admin/analytics/prodi/route.ts`, `src/app/api/admin/participants/**`
- `src/app/admin/(dashboard)/layout.tsx`, `src/app/admin/(dashboard)/page.tsx`, `src/app/admin/(dashboard)/events/**`, `src/app/admin/(dashboard)/participants/page.tsx`
- `src/components/admin/admin-shell.tsx`, `src/components/admin/prodi-charts.tsx`, `src/components/admin/custom-field-builder.tsx`, `src/components/admin/event-form.tsx`, `src/components/admin/event-registrants-table.tsx`, `src/components/admin/retention-table.tsx`, `src/components/admin/copy-wa-button.tsx`

### Checklist & Acceptance Criteria
- [x] Lowering `max_quota` below active registrant count is rejected cleanly.
- [x] CSV export escapes formula injection payloads and streams/caps safely (both event registrants & filtered CRM participants).
- [x] Retention filters can be combined (e.g., `LOYALIST` + `DROPOFF`) and exclude `CANCELLED` events.
- [x] Every event create/update/delete and registration cancellation writes a sanitized entry to `audit_logs`.
- [x] Dashboard Prodi/Jurusan analytics (Recharts Donut & Bar charts) aggregate case-insensitively with event filter and `Umum / Eksternal` fallback.

### Verification Gate
- `npx tsc --noEmit`
- `npx vitest run` (unit & integration tests for retention queries, quota update lock, CSV escaping, audit logs)

### Subagent Review
- **`db-logic-reviewer`** (retention SQL accuracy, quota lock)
- **`security-reviewer`** (`requireStaff()` coverage, CSV injection safety, audit log sanitization)
- **`ui-ux-reviewer`** (admin table usability, filter clarity, mobile responsiveness)

---

## Phase 5: Cloudinary Media & Event Documentation
**Dependencies:** Phase 4 complete

### Scope
- Implement `src/lib/cloudinary.ts`: server-side upload signing (`POST /api/admin/upload/sign` protected by `requireStaff()`), folder/format/size restrictions (`bdca-events/posters`, `bdca-events/docs`; `jpg/png/webp`; max 5 MB), delivery URL helper (`f_auto,q_auto` + responsive width), and `destroy()` wrapper.
- Validate `secure_url` host and `public_id` folder prefix on the server before saving to DB.
- Implement best-effort Cloudinary deletion when replacing posters or deleting documentation; log `MEDIA_CLEANUP_FAILED` to `audit_logs` if `destroy()` fails.
- Integrate poster upload into Event Create/Edit forms.
- Build `/admin/events/[id]/documentation` (multi-image upload, captions, drag/reorder, recap Markdown, material/recording URL).
- Render public Documentation & Recap Gallery on `/events/[slug]` when `status === 'COMPLETED'`.

### Expected Files
- `src/lib/cloudinary.ts`, `src/lib/validators/media.ts`, `src/lib/services/documentation.ts`
- `src/app/api/admin/upload/sign/route.ts`, `src/app/api/admin/events/[id]/documentation/**`
- `src/app/admin/(dashboard)/events/[id]/documentation/page.tsx`
- `src/components/admin/poster-uploader.tsx`, `src/components/admin/documentation-manager.tsx`, `src/components/public/doc-gallery.tsx`, `src/components/public/markdown-recap.tsx`

### Checklist & Acceptance Criteria
- [x] `CLOUDINARY_API_SECRET` is never exposed to the client bundle.
- [x] Server rejects forged `public_id` values outside allowed folder prefixes (including prefix collisions, percent-encoded traversal, and transformation injection).
- [x] Frontend images load via `f_auto,q_auto` transformations.
- [x] Failed Cloudinary `destroy()` calls do not crash user actions and are logged as `MEDIA_CLEANUP_FAILED`.
- [x] Completed events display documentation gallery (with accessible Lightbox) and safe Markdown recap cleanly on `/events/[slug]`.

### Verification Gate
- `npx tsc --noEmit`
- `npx vitest run` (Cloudinary validator & cleanup fallback tests)
- Manual upload/delete verification against non-production Cloudinary folder *(menunggu kredensial Cloudinary diisi di `.env.local` oleh pengguna)*.

### Subagent Review
- **`security-reviewer`** (upload signing auth, `public_id` validation, secret isolation)
- **`ui-ux-reviewer`** (uploader UX, public gallery layout & lightbox)

---

## Phase 6: Super Admin & System Management
**Dependencies:** Phase 5 complete

### Scope
- Build `/admin/users` (`requireSuperAdmin()`): create, edit, deactivate `COMMITTEE` accounts, and revoke active sessions immediately upon deactivation or role change.
- Enforce safety rules: prevent deleting or demoting the last active `SUPER_ADMIN`; forbid promoting to `SUPER_ADMIN` via standard forms.
- Build `/admin/audit-logs` (`requireSuperAdmin()`): searchable, filterable viewer of admin actions and `MEDIA_CLEANUP_FAILED` entries.
- Build manual participant correction (`PATCH /api/admin/participants/[id]`, `requireSuperAdmin()`): transactional edit of `nim`, `whatsapp`, `fullName`, `email` with unique constraint handling and mandatory **before/after** snapshot logged to `audit_logs`.

### Expected Files
- `src/lib/validators/admin.ts`, `src/lib/services/users.ts`, `src/lib/services/participants.ts`, `src/lib/services/audit.ts`
- `src/app/api/admin/users/route.ts`, `src/app/api/admin/users/[id]/route.ts`, `src/app/api/admin/audit-logs/route.ts`, `src/app/api/admin/participants/[id]/route.ts`
- `src/app/admin/(dashboard)/users/page.tsx`, `src/app/admin/(dashboard)/audit-logs/page.tsx`
- `src/components/admin/users-manager.tsx`, `src/components/admin/audit-logs-viewer.tsx`, `src/components/admin/participant-correction-modal.tsx`

### Checklist & Acceptance Criteria
- [x] `COMMITTEE` users receive HTTP `403 Forbidden` on all `SUPER_ADMIN` API routes and cannot access `/admin/users` or `/admin/audit-logs`.
- [x] Deactivating a `COMMITTEE` account immediately invalidates their active session.
- [x] Last `SUPER_ADMIN` cannot be deactivated or demoted.
- [x] Participant manual corrections record `before` and `after` values in `audit_logs`.

### Verification Gate
- `npx tsc --noEmit`
- `npx vitest run` (privilege escalation tests, last-super-admin guard, participant correction audit trail)
- `npm run build`

### Subagent Review
- **`security-reviewer`** (privilege escalation, session revocation, audit trail integrity)
- **`db-logic-reviewer`** (transactional participant edit & unique constraint handling)
- **`ui-ux-reviewer`** (Super Admin pages clarity)

---

## Phase 7: Production Deployment & Launch (`events.bidarcyberarmy.org`)
**Dependencies:** Phase 6 complete (all prior gates green)

### Checklist
- [ ] Provision isolated Production Supabase PostgreSQL database and Production Cloudinary folder/environment.
- [ ] Configure Vercel Environment Variables separately for Development, Preview, and Production.
- [ ] Run Drizzle production migrations (`npx drizzle-kit migrate`) against Production DB.
- [ ] Seed initial Production `SUPER_ADMIN` account via secure explicit procedure.
- [ ] Point DNS CNAME for `events.bidarcyberarmy.org` to Vercel and verify HTTPS/SSL.
- [ ] Run production smoke tests: public registration (`CAMPUS_ONLY` & `PUBLIC`), 409 conflict check, admin login, event creation, poster upload, CSV export, and Open Graph link preview in WhatsApp.
- [ ] Verify Supabase automated backup schedule and error monitoring.

### Subagent Review
- **`security-reviewer`** (final pre-launch security checklist)