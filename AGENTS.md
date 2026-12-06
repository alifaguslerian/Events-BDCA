# AGENTS.md — BDCA Events (`events.bidarcyberarmy.org`)

This file defines the non-negotiable engineering rules, guardrails, and review workflows for any AI coding agent working on the **BDCA Event Management & Participant Hub**.

## 1. Docs-First Rule (MANDATORY)
Before writing or modifying any code—especially at the start of a new session or prompt—always read:
1. `docs/PRD.md` — Functional specs & anti-duplicate rules.
2. `docs/ARCHITECTURE.md` — Folder structure, DB index patterns, and route contracts.
3. `docs/IMPLEMENTATION_PLAN.md` — Current execution phase and task checklist.
4. `docs/DESIGN_SYSTEM.md` — Visual tokens, typography (Plus Jakarta Sans + Inter), UI patterns, and BDCA `.webp` logo assets in `public/assets/` (MANDATORY for all UI work and `ui-ux-reviewer` audits starting Phase 3).

## 2. Locked Tech Stack
Do not substitute these core technologies without explicit user approval:
- **Framework:** Next.js 16 (App Router, TypeScript strict mode, `src/proxy.ts`, awaited Request APIs)
- **Database & ORM:** PostgreSQL (Supabase Transaction Pooler) + Drizzle ORM
- **Authentication & Roles:** Better-Auth (`disableSignUp: true`, 2 roles: `COMMITTEE` & `SUPER_ADMIN`, server-side guards `requireStaff()` & `requireSuperAdmin()`)
- **API & Logic Layer:** RSC for direct Drizzle reads; Route Handlers (`src/app/api/...`) for mutations/exports/signing; isolated business logic in `src/lib/services/`
- **Media Storage:** Cloudinary (Signed Direct Upload, `f_auto,q_auto` delivery)
- **Validation:** Zod
- **Styling & UI:** Tailwind CSS + shadcn/ui
- **Testing:** Vitest (including real PostgreSQL integration tests for concurrency)
- **Deployment Target:** Vercel (`events.bidarcyberarmy.org`)

## 3. Git, Secret & Package Guardrails (STRICT)
1. **NO Git Write Operations:** NEVER run `git commit`, `git push`, `git checkout`, `git branch`, `git merge`, `git rebase`, `git reset`, or any history-altering command. Only read-only inspection commands (`git status`, `git diff`, `git log`) are allowed. All commits and pushes are handled exclusively by the human developer.
2. **Secret Protection:** NEVER read, print, log, or edit `.env` or `.env.local`. When a new environment variable is needed, document its key and placeholder in `.env.example` only.
3. **Package Discipline:** NEVER run `npm install` (or `pnpm`/`bun add`) to introduce new third-party libraries outside the locked tech stack without asking the user first.
4. **Database Safety:** NEVER run destructive database commands (e.g., `drizzle-kit push --force`, dropping tables, or truncating data) against remote/production databases without explicit confirmation.

## 4. Scope & Ask-Before-Assuming
- Execute ONLY the phase or task currently requested in `docs/IMPLEMENTATION_PLAN.md`. Do not opportunistically refactor unrelated files.
- If a requirement conflicts with existing code or an architectural edge case is ambiguous, **stop and ask the user** instead of silently guessing.

## 5. Backend, Database & Anti-Duplicate Rules
1. **Transaction & Lock Safety:** Participant registration, `max_quota` updates, and registration cancellations MUST run inside `db.transaction()` with `SELECT ... FOR UPDATE` on the target `events` row.
2. **Input Normalization Pipeline:** Every registration submission MUST pass through `normalizeParticipantInput()` before any database lookup or write:
   - `whatsapp`: Strip non-digits; convert leading `08` or `+628` into canonical `628...` format.
   - `nim`: Trim whitespace, uppercase, strip non-alphanumeric characters; coerce empty string `""` to `null`.
   - `full_name`: Trim whitespace and collapse repeated spaces.
   - `email`: Trim whitespace and convert to lowercase.
3. **Strict Uniqueness Policy (`participants`):**
   - `whatsapp`: STRICT `UNIQUE` constraint.
   - `nim`: STRICT partial `UNIQUE` index (`WHERE nim IS NOT NULL`). Verify this exact clause exists in generated Drizzle SQL migrations.
   - `full_name` and `email`: NEVER unique.
   - `event_registrations`: Composite `UNIQUE(event_id, participant_id)`.
4. **Conflict & Error Handling:** Map PostgreSQL `23505` errors by specific constraint name and return HTTP `409 Conflict` with clear Indonesian messages. Never leak raw PostgreSQL/Drizzle error strings to the client.
5. **Server Validation & Auth:** Validate all inputs with Zod and enforce `requireStaff()` or `requireSuperAdmin()` on every admin page and `/api/admin/*` route.

## 6. Code vs. UI Language Policy
- **Codebase (English):** All file names, variables, functions, TypeScript types, database tables/columns, API routes, and code comments MUST be written in clean **English**.
- **User Interface (Indonesian):** All user-facing text—navigation, page copy, form labels, placeholders, validation messages, HTTP 409 alerts, toast notifications, and admin dashboard labels—MUST be written in clear, natural **Indonesian**.

## 7. UI/UX & Design Guardrails
- **Aesthetic Direction:** Clean, minimalist, lowkey editorial & engineering style consistent with `bidarcyberarmy.org`.
- **Layout Standards:** Disciplined typography, high-contrast readability, structured grids, and **mobile-first registration flows** (primary student traffic arrives from Instagram bio links and WhatsApp groups).
- **STRICT BLACKLIST:**
  - NO cliché "cyber/hacker/matrix" aesthetics.
  - NO excessive neon glows or loud AI-template gradients.
  - NO stacked glassmorphism clutter.
  - NO decorative mock terminal windows.

## 8. Selective Subagent Review Protocol
NEVER invoke subagents mid-implementation. Follow this strict 5-step phase workflow:
1. Main agent implements the phase scope.
2. Main agent runs local verification gates (`tsc --noEmit`, `vitest run`, `npm run lint`, etc.) until all pass.
3. Main agent invokes ONLY the read-only subagent(s) assigned to that phase in `docs/IMPLEMENTATION_PLAN.md`, passing specific changed file paths and checklist scope.
4. Main agent fixes any `High`/`Medium` findings reported by the subagent(s) and re-runs affected gates.
5. Main agent syncs documentation and reports completion.

| Subagent | Audit Focus |
| --- | --- |
| **`db-logic-reviewer`** | Drizzle schema, `WHERE nim IS NOT NULL` partial unique index, `SELECT ... FOR UPDATE`, WA/NIM anti-double logic, `23505` constraint mapping, and retention SQL queries. |
| **`security-reviewer`** | `requireStaff()`/`requireSuperAdmin()` coverage, privilege escalation guards, Better-Auth `disableSignUp`, Zod validation, rate limiter atomicity, CSV escaping, Cloudinary `public_id` validation, and zero secret/error leakage. |
| **`ui-ux-reviewer`** | `docs/DESIGN_SYSTEM.md` compliance (tokens, typography, `.webp` logo assets), mobile-first usability (360px–430px), design blacklist compliance, natural Indonesian copy, form input preservation on 409/network errors, and Open Graph metadata. |

**When to SKIP Subagents:** Minor copy/text edits, typo fixes, small CSS spacing adjustments, or documentation-only (`.md`) updates.

## 9. Mandatory Documentation Sync
Whenever your code changes affect the system, you MUST sync the relevant documentation before concluding the task:
- Update checkboxes in `docs/IMPLEMENTATION_PLAN.md` only after all phase gates and reviews pass.
- Update `docs/ARCHITECTURE.md` if you add/rename routes, services, tables, or columns.
- Update `docs/PRD.md` if a user-approved functional adjustment occurs.
- Update `.env.example` whenever a new environment variable is introduced.

## 10. Commit Plan & Grouping Rules (Manual Execution by User)
While you are strictly FORBIDDEN from running `git commit` or `git push`, at the end of every completed task or phase you MUST provide a **Suggested Commit Plan** ready for the user to execute manually.

Rules for grouping and writing commits:
1. **Atomic & Logical Grouping:** Group related files by cohesive layer, feature, or concern (e.g., database schema + migration together, auth config + helpers together, service logic + its unit/integration tests together, documentation updates together).
   - **NEVER** propose 1 commit per individual file.
   - **NEVER** dump an entire phase or unrelated changes into 1 giant commit (never suggest `git add .` across mixed concerns).
2. **Conventional Commits Format:** Use `<type>(<scope>): <imperative summary>` (max 72 chars, lowercase, no trailing period).
   - Allowed types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `style`, `perf`.
   - Add a brief bulleted commit body (`-m "..." -m "..."`) only when the change involves non-obvious architectural decisions or strict rules.
3. **Actionable Output:** Present the commit plan as ordered, copy-pasteable `git add <exact-file-paths>` and `git commit` commands.

## 11. Verification Gate & Reporting Format
Never report a task or phase as complete until all required verification commands pass. End every completed task with a concise summary containing ONLY:
1. **Changed Files:** Bullet list of created/modified code files.
2. **Docs Synced:** Which `.md` / `.env.example` files were updated (or `None`).
3. **Subagent Review:** Which subagent(s) ran and their verdict (or `Skipped — minor change`).
4. **Verification:** Commands run and pass/fail status.
5. **Suggested Commit Plan:** Ordered, logically grouped `git add` + `git commit` commands following Section 10.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
