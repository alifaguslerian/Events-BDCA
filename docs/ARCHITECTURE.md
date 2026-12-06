# Technical Architecture — BDCA Events (`events.bidarcyberarmy.org`)

This document is the technical contract for **BDCA Event Management & Participant Hub**. All AI coding agents and developers must follow these structural, security, database, and Next.js 16 conventions.

## 1. Architecture Decision Record (ADR Summary)

| # | Area | Final Decision |
| --- | --- | --- |
| 01 | **Framework** | Next.js 16 (App Router, TypeScript strict mode, `src/proxy.ts`, awaited Request APIs) |
| 02 | **Database & ORM** | Supabase PostgreSQL (Transaction Pooler) + Drizzle ORM + `postgres` (`max: 5` prod / `10` dev, `prepare: false`, `globalThis` HMR singleton) |
| 03 | **Authentication** | Better-Auth (`emailAndPassword` enabled, `disableSignUp: true`), seeded accounts |
| 04 | **Authorization** | 2 Roles (`SUPER_ADMIN` & `COMMITTEE`) enforced server-side via `requireStaff()` / `requireSuperAdmin()` |
| 05 | **API & Read Strategy** | RSC for direct Drizzle reads; Route Handlers (`src/app/api/...`) for all mutations, exports, filters, and upload signing |
| 06 | **Business Logic** | Strictly isolated in `src/lib/services/` (never embedded inside `route.ts` or UI components) |
| 07 | **Concurrency & Anti-Double** | `db.transaction()` + `SELECT ... FOR UPDATE` on `events` row + strict unique constraints on `whatsapp` & partial `nim` |
| 08 | **Media Upload & Cleanup** | Cloudinary Signed Direct Upload (store original, deliver `f_auto,q_auto`), server-side `public_id` validation, best-effort `destroy()` with `audit_logs` fallback |
| 09 | **Public Anti-Spam** | PostgreSQL-backed `rate_limits` table (per IP + per event); no CAPTCHA in v1 to keep student registration frictionless |
| 10 | **Audit & Export Safety** | `audit_logs` table for all admin mutations + CSV formula injection escaping |

## 2. Directory Structure

```text
src/
├── proxy.ts                                     # Next.js 16 lightweight session-cookie redirect for /admin/*
├── app/
│   ├── (public)/
│   │   ├── page.tsx                             # Public Event Hub (Featured, Upcoming & Past Archive)
│   │   └── events/[slug]/page.tsx               # Event Detail, OG Metadata, Registration Form, or Recap Gallery
│   ├── admin/
│   │   ├── login/page.tsx                       # Admin sign-in page
│   │   └── (dashboard)/
│   │       ├── layout.tsx                       # Server-guarded admin shell (requireStaff)
│   │       ├── page.tsx                         # Overview KPIs, Prodi Donut/Bar charts & recent events
│   │       ├── events/
│   │       │   ├── page.tsx                     # Events management list
│   │       │   ├── new/page.tsx                 # Create event + dynamic custom fields builder
│   │       │   └── [id]/
│   │       │       ├── page.tsx                 # Edit event, registrant list & CSV export
│   │       │       └── documentation/page.tsx   # Post-event photo & recap manager
│   │       ├── participants/
│   │       │   └── page.tsx                     # Master Participant DB + 4 Independent Retention Filters
│   │       ├── users/
│   │       │   └── page.tsx                     # [SUPER_ADMIN] Manage COMMITTEE accounts
│   │       └── audit-logs/
│   │           └── page.tsx                     # [SUPER_ADMIN] View admin activity & failed media cleanups
│   └── api/
│       ├── auth/[...all]/route.ts               # Better-Auth handler
│       ├── events/[slug]/register/route.ts      # Public POST registration endpoint (rate-limited)
│       └── admin/
│           ├── analytics/prodi/route.ts         # GET prodi/jurusan distribution (all or by eventId)
│           ├── events/
│           │   ├── route.ts                     # GET list, POST create event
│           │   └── [id]/
│           │       ├── route.ts                 # GET detail, PATCH update event, DELETE event
│           │       ├── registrants/route.ts     # GET registrants (?format=csv), DELETE cancel registration
│           │       ├── export/route.ts          # GET safe CSV export of event registrants
│           │       └── documentation/
│           │           ├── route.ts             # POST save uploaded photo metadata, PATCH reorder
│           │           └── [docId]/route.ts     # DELETE photo (DB + Cloudinary destroy)
│           ├── participants/
│           │   ├── route.ts                     # GET master DB with retention segment filters
│           │   ├── export/route.ts              # GET safe CSV export of filtered CRM participants
│           │   └── [id]/route.ts                # [SUPER_ADMIN] PATCH/DELETE participant record
│           ├── users/route.ts                   # [SUPER_ADMIN] Create/deactivate COMMITTEE users
│           └── upload/sign/route.ts             # POST generate Cloudinary upload signature
├── db/
│   ├── index.ts                                 # Module-scoped Postgres.js + Drizzle client
│   ├── schema.ts                                # All tables, enums, relations, and indexes
│   ├── seed.ts                                  # Development/initial admin seed script
│   └── migrations/                              # Generated Drizzle Kit SQL migrations
├── lib/
│   ├── env.ts                                   # Startup environment variable validation
│   ├── auth-guards.ts                           # Pure requireStaff/requireSuperAdmin session evaluators
│   ├── auth.ts                                  # Better-Auth config + requireStaff() / requireSuperAdmin()
│   ├── auth-client.ts                           # Better-Auth browser client
│   ├── cache.ts                                 # Next.js unstable_cache wrappers & revalidateTag invalidation
│   ├── cloudinary.ts                            # Server-side signing, folder validation, URL helpers & destroy()
│   ├── errors.ts                                # Typed app errors (UnauthorizedError, ForbiddenError, ConflictError, etc.)
│   ├── format.ts                                # Indonesian date/time, quota, status & OG URL formatters
│   ├── http.ts                                  # UUID validation, revalidateEventPaths(), and safe handleApiError()
│   ├── utils/
│   │   └── csv.ts                               # Safe UTF-8 BOM CSV generator with formula injection escaping
│   ├── validators/
│   │   ├── admin.ts                             # Zod schemas for Super Admin users, audit log filters, and participant correction
│   │   ├── event.ts                             # Zod schemas for events & custom_fields
│   │   ├── registration.ts                      # Zod schemas + normalizeParticipantInput()
│   │   └── media.ts                             # Zod schemas + strict validateCloudinaryAsset()
│   └── services/
│       ├── rate-limit.ts                        # PostgreSQL-backed atomic rate limiter for public endpoints
│       ├── registration.ts                      # Transactional registerParticipantToEvent()
│       ├── events.ts                            # Event CRUD, quota-safe updates, and audit logging
│       ├── analytics.ts                         # Dashboard KPIs & case-insensitive prodi/jurusan distribution
│       ├── export.ts                            # Event registrants & CRM participants CSV builders
│       ├── retention.ts                         # Master DB & 4 independent retention segment queries
│       ├── documentation.ts                     # Documentation save/reorder/delete + Cloudinary cleanup
│       ├── users.ts                             # Super Admin COMMITTEE CRUD, Last Super Admin guard & instant session revocation
│       ├── participants.ts                      # Transactional Super Admin master participant identity correction + audit diff
│       └── audit.ts                             # Centralized writeAuditLog(), sanitizeAuditMetadata(), and paginated listAuditLogs()
└── components/
    ├── ui/                                      # shadcn/ui primitives
    ├── public/                                  # public-navbar, public-footer, status-badges, event-poster-fallback, quota-progress, agenda-timeline, archive-photo-card, registration-form, doc-gallery, markdown-recap
    └── admin/                                   # admin-shell, prodi-charts, custom-field-builder, event-form, event-detail-tabs, event-registrants-table, retention-table, copy-wa-button, copy-event-link-button, poster-uploader, documentation-manager, users-manager, audit-logs-viewer, participant-correction-modal
```

## 3. Next.js 16 Conventions
1. **Use `src/proxy.ts` (Not `middleware.ts`):**
   - Export `proxy(request: NextRequest)` in `src/proxy.ts`.
   - Its sole responsibility is checking for the presence of a Better-Auth session cookie on `/admin/*` (excluding `/admin/login`) and redirecting unauthenticated visitors to `/admin/login`.
   - `proxy.ts` is **NOT** a security boundary; real authorization happens server-side via `requireStaff()` / `requireSuperAdmin()`.
2. **Async Request APIs:**
   - Always `await` dynamic APIs in pages, layouts, and route handlers: `await params`, `await searchParams`, `await headers()`, and `await cookies()`.
3. **Rendering & Cache Invalidation:**
   - Public Event Detail (`/events/[slug]`) and all `/admin/*` pages render dynamically so remaining quota and registrant lists are never stale.
   - `/events/[slug]` MUST implement `generateMetadata()` returning Open Graph tags (`title`, `description`, publicly accessible `poster_url`) for clean link previews in WhatsApp groups.
   - After any admin mutation (`POST`/`PATCH`/`DELETE` on events or documentation), call `revalidatePath("/")` and `revalidatePath(\`/events/\${slug}\`)`.

## 4. Database Connection & Schema Architecture

### 4.1. Supabase Transaction Pooler Client (`src/db/index.ts`)
Instantiate the Postgres.js client **once at module scope** (cached on `globalThis` in development to prevent HMR leaks) with `max: 5` in production (`10` in development) so parallel `Promise.all()` queries execute concurrently without serial queueing:

```ts
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getServerEnv } from "@/lib/env";
import * as schema from "./schema";

const client = postgres(getServerEnv().DATABASE_URL, {
  max: process.env.NODE_ENV === "production" ? 5 : 10,
  prepare: false,
  ssl: "require",
});

export const db = drizzle(client, { schema });
```

### 4.2. Tables & Indexing Strategy
1. **`events`**:
   - `PRIMARY KEY (id)`, `UNIQUE (slug)`.
   - `status` enum: `'DRAFT' | 'OPEN' | 'CLOSED' | 'COMPLETED' | 'CANCELLED'`.
   - `audience_type` enum: `'CAMPUS_ONLY' | 'PUBLIC'`.
   - Includes `poster_url` and `poster_public_id` (nullable `varchar(255)` for Cloudinary cleanup).
2. **`participants`**:
   - `PRIMARY KEY (id)`.
   - `UNIQUE (whatsapp)` — named constraint `participants_whatsapp_unique`.
   - Partial `UNIQUE` index on `nim` (`WHERE nim IS NOT NULL`) — named `participants_nim_unique`.
   - **`full_name` and `email` MUST NOT have unique constraints** (per PRD Section 3.3).
3. **`event_registrations`**:
   - `PRIMARY KEY (id)`.
   - `UNIQUE (event_id, participant_id)` — named `event_registrations_event_participant_unique`.
   - Separate `INDEX (participant_id)` to speed up participant history and retention queries.
   - `custom_answers` (`jsonb`): Stores snapshots as `Array<{ fieldId: string; label: string; value: string }>` so later edits to event `custom_fields` never corrupt historical answers.
4. **`event_documentations`**:
   - `PRIMARY KEY (id)`, `INDEX (event_id)`.
   - Includes `image_url` and `image_public_id` (`varchar(255)`, not null).
5. **`audit_logs`**:
   - `id` (`uuid` PK), `actor_id` (`text` FK -> `user.id`), `action` (`varchar(100)`), `entity_type` (`varchar(50)`), `entity_id` (`varchar(100)`), `metadata` (`jsonb`, sanitized — never store passwords, tokens, or cookies), `created_at` (`timestamp`).
6. **`rate_limits`**:
   - `key` (`varchar(255)` PK, e.g., `reg:ip:<ip>` or `reg:event:<eventId>:<ip>`), `count` (`integer`), `reset_at` (`timestamp`).
7. **Better-Auth Tables**:
   - `user` (extended with `role` enum: `'SUPER_ADMIN' | 'COMMITTEE'`, default `'COMMITTEE'`, and `is_active` boolean), `session`, `account`, `verification`.

### 4.3. Exact Drizzle Pattern for `participants`
```ts
import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    nim: varchar("nim", { length: 30 }),
    whatsapp: varchar("whatsapp", { length: 25 }).notNull().unique("participants_whatsapp_unique"),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    institution: varchar("institution", { length: 255 }),
    prodi: varchar("prodi", { length: 150 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("participants_nim_unique")
      .on(table.nim)
      .where(sql`${table.nim} IS NOT NULL`),
  ]
);
```

## 5. Authentication & Role-Based Authorization

### 5.1. Better-Auth Configuration (`src/lib/auth.ts`)
- Configure `emailAndPassword: { enabled: true, disableSignUp: true }`.
- Enable signed `session.cookieCache: { enabled: true, maxAge: 60 }` + per-request `React.cache` deduplication for fast RSC navigation.
- Always bypass cookie cache (`disableCookieCache: true`) in `requireSuperAdmin()` and all admin write/mutation endpoints (`POST`/`PATCH`/`DELETE`) so deactivated accounts are blocked immediately.
- If any OAuth provider is ever added in the future, explicitly set `disableSignUp: true` and `disableImplicitSignUp: true`.

### 5.2. Server-Side Authorization Helpers
Every `/admin/*` Server Component and `/api/admin/*` Route Handler MUST call one of these helpers:
- `requireStaff()`: Verifies valid Better-Auth session, `user.isActive === true`, and `user.role` is `'COMMITTEE'` or `'SUPER_ADMIN'`. Throws `UnauthorizedError` (401) or `ForbiddenError` (403).
- `requireSuperAdmin()`: Verifies valid Better-Auth session, `user.isActive === true`, and `user.role === 'SUPER_ADMIN'`.

### 5.3. Permission Matrix
| Capability | `COMMITTEE` | `SUPER_ADMIN` |
| --- | --- | --- |
| Create, edit, change status & quota of events | Yes | Yes |
| View registrants, retention filters, Copy WA, Export CSV | Yes | Yes |
| Upload, reorder, and delete event documentation & recaps | Yes | Yes |
| View `audit_logs` | No | Yes |
| Create, deactivate, or reset `COMMITTEE` accounts | No | Yes |
| Force-edit or delete records in Master `participants` | No | Yes |

## 6. Concurrency, Anti-Double & Retention Queries

### 6.1. Row-Level Locking for All Quota Operations
Inside `db.transaction()`, **every** operation that affects event capacity MUST lock the target event row first (`SELECT id, status, max_quota, audience_type FROM events WHERE id = $1 FOR UPDATE`):
- `registerParticipantToEvent()` (public registration)
- `updateEvent()` when changing `max_quota` (reject lowering below current registrant count)
- `deleteRegistration()` (admin registration cancellation)

### 6.2. Specific PostgreSQL `23505` Constraint Mapping
Never map all `23505` unique violations to a single generic message and never expose raw PostgreSQL errors. Inspect `error.constraint`:
- `event_registrations_event_participant_unique` -> HTTP `409`: `"Kamu sudah terdaftar pada event ini."`
- `participants_whatsapp_unique` or `participants_nim_unique` -> HTTP `409`: `"Data bentrok: NIM dan No. WhatsApp terhubung dengan data peserta yang berbeda. Gunakan data yang sama dengan pendaftaran sebelumnya, atau hubungi panitia."`

### 6.3. Retention Segment Definitions (`src/lib/services/retention.ts`)
Only registrations linked to non-cancelled events (`events.status !== 'CANCELLED'`) count as **valid registrations**. All 4 filters are **independent and combinable**:
- `RETENTION_CONFIG = { LOYALIST_MIN_EVENTS: 2 } as const`
- **`ACTIVE`**: Has a valid registration in the selected/latest `OPEN` event.
- **`DROPOFF`**: Has $\ge 1$ valid registration in past events, and does NOT have a registration in the selected/latest `OPEN` event.
- **`LOYALIST`**: Has $\ge 2$ valid registrations across BDCA history.
- **`FIRST_TIMER`**: Has exactly `1` valid registration.

## 7. Cloudinary Signed Direct Upload & Cleanup
1. **Signing (`POST /api/admin/upload/sign`):** Protected by `requireStaff()`. Returns a short-lived signature restricted to `bdca-events/posters` or `bdca-events/docs`, formats (`jpg`, `png`, `webp`), and max size (5 MB). Never expose `CLOUDINARY_API_SECRET`.
2. **Storage & Delivery:** Store original image; deliver via `f_auto,q_auto` with responsive width limits (`w_1200,c_limit` for posters/gallery, `w_600,c_limit` for cards).
3. **Server-Side Verification:** Validate `secure_url` host matches `CLOUDINARY_CLOUD_NAME` and `public_id` starts with the allowed folder prefix before saving to DB.
4. **Deletion & Fallback:** Update/delete DB first, then call `cloudinary.uploader.destroy(oldPublicId)` server-side. On failure, record `MEDIA_CLEANUP_FAILED` in `audit_logs` for manual cleanup.

## 8. Security, Rate Limiting & CSV Export
- **Rate Limiting (`src/lib/services/rate-limit.ts`):** Atomic PostgreSQL upsert against `rate_limits` with hashed event scope keys and post-response expired-row cleanup (per IP: 10 req/10m; per IP + event: 5 req/10m -> HTTP `429`). No CAPTCHA in v1.
- **CSV Protection (`src/lib/csv.ts`):** Prefix cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
- **Environment Separation:** Separate Dev, Preview, and Prod `DATABASE_URL` values. `drizzle.config.ts` prefers optional `DIRECT_URL` (port 5432 Session Pooler/Direct) for DDL migrations and falls back to `DATABASE_URL`. `src/db/seed.ts` aborts in `production` unless an explicit override flag is provided.