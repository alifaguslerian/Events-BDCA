# Design System — BDCA Events (`events.bidarcyberarmy.org`)

This document is the single source of truth for the visual language, design tokens, typography, brand assets, and component patterns of **BDCA Event Management & Participant Hub**. It adapts the official editorial-engineering identity of **`bidarcyberarmy.org`** for an interactive, form-heavy and table-heavy event application.

## 1. Visual Direction & Ecosystem Alignment
- **Mode:** Strictly **Light Mode** (`color-scheme: light`, `theme-color: #f7faff`). Do not build a dark mode toggle in v1.
- **Personality:** Visual-first, clean, minimalist, high-contrast event hub. Calm icy canvas (`#f7faff`), deep navy ink (`#101b31`), crisp `#d5e2f0` structural dividers, focused blue-to-cyan brand accents, and navy (`#101c33`) poster/date anchor blocks.
- **Consistency with `bidarcyberarmy.org`:** Shares the exact color palette, typography (`Plus Jakarta Sans` + `Inter`), primary button gradient, `.webp` brand logos, and footer identity—adapted specifically for an interactive event platform (without company-profile slogan heroes, `01 / 02 /` editorial prefixes, or large promotional banners).
- **Public vs. Admin Surface Discipline:**
  - **Public pages (`/` & `/events/[slug]`):** Use the signature soft radial blue/cyan ambient wash on `body`.
  - **Admin pages (`/admin/*`):** Use flat `#f7faff` canvas and crisp `#ffffff` surfaces **without** ambient radial washes so tables, retention filters, and forms remain sharp during long sessions.

---

## 2. Brand Assets & Placement (`public/assets/`)
All BDCA brand logos use `.webp` and MUST be placed inside `public/assets/`:

| File Path | Usage |
| --- | --- |
| `/assets/logo-emblem.webp` | Public Navbar brand mark, Admin Sidebar/Header, `/admin/login` card header |
| `/assets/bdca-full-footer.webp` | Public Footer horizontal logo (`Bina Darma Cyber Army`) |
| `/assets/bdca-emblem-96.webp` | Browser favicon & app icon (declared in `metadata.icons` inside `src/app/layout.tsx`) |
| `/assets/og-default.png` | *(Optional fallback)* Default Open Graph image (`.png`/`.jpg`, 1200×630) if an event has no poster |

> **Open Graph Crawler Note:** While on-page logos and Cloudinary thumbnails use `.webp` / `f_auto,q_auto`, Open Graph (`og:image`) URLs generated in `generateMetadata()` should deliver JPEG/PNG (e.g., Cloudinary `f_jpg,q_auto,w_1200,h_630,c_fill`) for maximum compatibility with WhatsApp and Instagram link previews.

---

## 3. Color Palette & CSS Tokens

### 3.1. Official BDCA Brand Tokens (Inherited from `bidarcyberarmy.org`)
| Token | Hex | Role |
| --- | --- | --- |
| `--paper` | `#f7faff` | Primary page canvas background |
| `--surface` | `#ffffff` | Cards, forms, modals, admin tables |
| `--surface-tinted` | `#edf5fd` | Ice-blue editorial feature cards & secondary callouts |
| `--ink` | `#101b31` | Primary headings & body text |
| `--muted` | `#485e7d` | Secondary descriptions, eyebrows, metadata, table headers |
| `--accent` | `#164fc2` | Interactive links, active states, focus rings |
| `--accent-deep` | `#0c3687` | Primary button hover, gradient start, deep blue badge text |
| `--accent-bright` | `#0054df` | Gradient midpoint, left vertical accent bars |
| `--accent-cyan` | `#007891` | Heading gradient endpoint, public audience accent |
| `--button-teal` | `#076982` | Primary CTA button gradient endpoint |
| `--wash-blue` | `#dce9fc` | Soft blue pills, hover tints, hero ambient wash |
| `--wash-cyan` | `#e1f6fc` | Soft cyan pills, hero ambient wash |
| `--line` | `#d5e2f0` | Structural borders, dividers, input outlines, table borders |
| `--night` | `#101c33` | Dark spotlight banners & skip-link background |

### 3.2. `src/app/globals.css` Token & shadcn/ui Mapping
Map the BDCA tokens directly into Tailwind v4 / shadcn CSS variables so all shadcn primitives inherit BDCA's exact palette automatically:

```css
:root {
  color-scheme: light;

  /* Official BDCA Brand Tokens */
  --paper: #f7faff;
  --surface: #ffffff;
  --surface-tinted: #edf5fd;
  --ink: #101b31;
  --muted-ink: #485e7d;
  --accent-brand: #164fc2;
  --accent-deep: #0c3687;
  --accent-bright: #0054df;
  --accent-cyan: #007891;
  --button-teal: #076982;
  --wash-blue: #dce9fc;
  --wash-cyan: #e1f6fc;
  --line: #d5e2f0;
  --night: #101c33;

  /* Layout Rhythm */
  --gutter: clamp(1.25rem, 4.7vw, 4.75rem);
  --content: 1390px;
  --header-height: clamp(4.25rem, 6vw, 6rem);
  --section-space: clamp(3rem, 5.6vw, 5.75rem);

  /* shadcn/ui Semantic Mapping */
  --background: #f7faff;
  --foreground: #101b31;
  --card: #ffffff;
  --card-foreground: #101b31;
  --popover: #ffffff;
  --popover-foreground: #101b31;
  --primary: #0c3687;
  --primary-foreground: #ffffff;
  --secondary: #dce9fc;
  --secondary-foreground: #0c3687;
  --muted: #edf5fd;
  --muted-foreground: #485e7d;
  --accent: #e1f6fc;
  --accent-foreground: #101b31;
  --destructive: #dc2626;
  --destructive-foreground: #ffffff;
  --border: #d5e2f0;
  --input: #d5e2f0;
  --ring: #164fc2;
  --radius: 0.6rem;
}
```

### 3.3. Signature Gradients & Ambient Canvas
- **Public Body Canvas (`.bdca-public-canvas`):**
  ```css
  background:
    radial-gradient(ellipse 36rem 21rem at 4% 0, var(--wash-blue), transparent),
    radial-gradient(ellipse 32rem 23rem at 100% 6rem, var(--wash-cyan), transparent),
    radial-gradient(ellipse 30rem 27rem at 0 35%, #e6f5fc, transparent),
    radial-gradient(ellipse 33rem 36rem at 100% 68%, #e8f3fd, transparent),
    linear-gradient(var(--paper) 78%, #edf6fd);
  ```
- **Split-Color Display Heading Accent (`.text-brand-gradient`):**
  ```css
  background-image: linear-gradient(95deg, var(--accent-deep), var(--accent-bright) 56%, var(--accent-cyan));
  background-clip: text;
  color: transparent;
  ```
  *(Always include `@media (forced-colors: active)` fallback to `CanvasText`.)*
- **Primary CTA Button Gradient (`.btn-bdca-primary`):**
  ```css
  background: linear-gradient(110deg, var(--accent-deep), var(--accent-bright) 60%, var(--button-teal));
  color: #ffffff;
  border-radius: 0.6rem;
  min-height: 44px;
  font-weight: 700;
  ```
  - Hover state: solid `var(--accent-deep)` (`#0c3687`).
- **Light CTA Button on Dark Banner (`.btn-bdca-light`):**
  - `background: linear-gradient(110deg, #ffffff 36%, #d8f2fc); color: var(--ink);`
  - Hover state: `#e1f2fc`.

---

## 4. Typography (Option B: `Plus Jakarta Sans` + `Inter`)

Load both fonts via `next/font/google` in `src/app/layout.tsx` and attach CSS variables to `<html>`:

```ts
import { Inter, Plus_Jakarta_Sans } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});
```

### Type Scale & Rules
| Element | Font Family | Size & Weight | Tracking / Line Height |
| --- | --- | --- | --- |
| **Hero / Display Title (`h1`)** | `Plus Jakarta Sans` | `clamp(2rem, 3.8vw, 3.55rem)` · `700/800` | `-0.045em` / `1.08` (`text-wrap: balance`) |
| **Section Heading (`h2`)** | `Plus Jakarta Sans` | `clamp(1.65rem, 2.8vw, 2.5rem)` · `700` | `-0.035em` / `1.12` |
| **Card Title (`h3`)** | `Plus Jakarta Sans` | `1.125rem–1.35rem` · `700` | `-0.02em` / `1.2` |
| **Numbered Eyebrow** | `Inter` | `0.75rem` (`12px`) · `700` · `UPPERCASE` | `0.16em` / `1.4` (`color: var(--muted-ink)`) |
| **Body & Form Labels** | `Inter` | `0.9375rem–1rem` · `400/500/600` | normal / `1.55` |
| **Numeric Data (NIM, WA, Kuota, Dates)** | `Inter` | `0.875rem–0.9375rem` · `500` | **`font-variant-numeric: tabular-nums`** (Mandatory in tables & quota badges) |

---

## 5. Layout, Spacing & Accessibility
- **Container Width:** Centered container `width: min(calc(100% - 2 * var(--gutter)), 1390px)` for public pages; readable `max-w-7xl` for admin dashboard.
- **Section Header Rhythm:** Clean single-row section header (`flex flex-wrap items-end justify-between gap-4`) with concise `Plus Jakarta Sans` heading (`Agenda Mendatang`, `Arsip & Dokumentasi`) paired with interactive filter pills or subtle metadata—no numbered `01 /` editorial prefixes.
- **Touch & Focus Standards:**
  - Minimum interactive tap target: **`44px`** height on all buttons, form inputs, and mobile nav links.
  - Focus ring: `outline: 2px solid var(--accent-brand); outline-offset: 4px;` on `:focus-visible`.
  - Skip link: Include `.skip-link` (`Loncat ke konten utama`) targeting `#main-content`.

---

## 6. Core Component Patterns

### 6.1. Public Navigation Bar
- Height: `var(--header-height)` (`68px–96px`), transparent (`bg-transparent`) with no bottom border so it blends directly into `.bdca-public-canvas`.
- **Left:** `/assets/logo-emblem.webp` (`32×32`) + bold `BDCA` wordmark + subtle divider `/ Events`.
- **Right (Desktop):** Lean navigation links (`Agenda`, `Arsip`, external `bidarcyberarmy.org ↗`) without redundant CTA buttons cluttering the header.
- **Mobile (`< 768px`):** Compact header with clean slide-down menu drawer.

### 6.2. Next Event Spotlight (Landing Page Section 1)
- Placed directly below the Navbar (no large slogan hero above it).
- Clean 2-column desktop card (`#ffffff`, `border: 1px solid #d5e2f0`, `rounded-2xl`), stacking vertically on mobile:
  - **Left (Visual Poster):** `4:5` or `1:1` poster container tailored for Instagram-ratio BDCA posters. When `poster_url` is `null`, renders **`EventPosterFallback`**—a deep navy (`#101c33`) typographic poster card with subtle blue radial depth, bold date block, BDCA emblem badge, and event title (never an empty pale box).
  - **Right (Ticket & Action Panel):** Status pill (`Pendaftaran Dibuka`) + relative countdown (`14 hari lagi` / `Hari ini`), `Plus Jakarta Sans` title, icon metadata (WIB schedule, location, audience badge), **visual quota progress bar** (`tabular-nums`), and full-width `.btn-bdca-primary` (`Daftar Sekarang`).

### 6.3. Agenda Mendatang (Horizontal Timeline + Filter Bar)
- Interactive client-side filter pills (`Semua`, `Dibuka`, `Khusus UBD`, `Umum`).
- Horizontal timeline rows (`bg-white border border-[#d5e2f0] rounded-xl`) that remain visually balanced even with only 1–2 events:
  - **Left:** Deep navy (`#101c33`) date block showing large day number + uppercase month abbreviation (`20 DES`) in `tabular-nums`.
  - **Center:** Event title, location, audience badge, and mini visual quota progress bar (`tabular-nums`).
  - **Right:** Compact vertical/square poster thumbnail (or mini `EventPosterFallback`) + outline `Detail` button.

### 6.4. Arsip & Dokumentasi (Photo-First Showcase Grid)
- Distinct 2-column grid of landscape photo cards (`aspect-[16/10]`, `rounded-xl overflow-hidden`).
- Image priority: first uploaded photo from `event_documentations` → `poster_url` → rich navy (`#101c33`) typographic archive fallback.
- Top-right pill showing photo count (`X Foto` or `Arsip`) and a high-contrast dark gradient scrim at the bottom for title, month/year, and participant count (`tabular-nums`).

### 6.5. Status & Audience Pill Badges
Always use soft tinted pills (`rounded-full px-3 py-1 text-xs font-semibold border`):
- **`OPEN` (Pendaftaran Dibuka):** `bg-[#e1f6fc] text-[#076982] border-[#b7e4f2]`
- **`UPCOMING` (Segera Dibuka — UI display label):** `bg-[#dce9fc] text-[#0c3687] border-[#bfd7fa]`
- **`CLOSED` (Pendaftaran Ditutup):** `bg-[#f1f5f9] text-[#485e7d] border-[#d5e2f0]`
- **`COMPLETED` (Selesai / Arsip):** `bg-[#edf5fd] text-[#164fc2] border-[#c7dcfa]`
- **`CANCELLED` (Dibatalkan):** `bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]`
- **Audience `CAMPUS_ONLY` (`Khusus Mahasiswa UBD`):** `bg-[#dce9fc] text-[#0c3687] border-[#bfd7fa]`
- **Audience `PUBLIC` (`Terbuka untuk Umum`):** `bg-[#e1f6fc] text-[#007891] border-[#b7e4f2]`

### 6.6. Native Registration Form (`/events/[slug]`)
- Optimized for mobile viewports (`360px–430px`) since most students open links from Instagram bio or WhatsApp groups.
- Crisp white card (`#ffffff`, `border: 1px solid #d5e2f0`, `rounded-xl`, `p-5 sm:p-7`).
- Input fields: `min-h-[44px]`, clear Indonesian labels, helper hints (e.g., *"Contoh: 081234567890 — dipakai sebagai identitas unik lintas event"*).
- **Conflict / Error Feedback (HTTP 409 / 429):** High-contrast inline alert banner above the submit button (`bg-[#fef2f2] border-[#fecaca] text-[#991b1b]` with icon). **Never clear user inputs** on error.
- **Submit Button:** Full-width `.btn-bdca-primary`, disabled with spinner while submitting to prevent accidental double clicks.

### 6.7. Public Footer
- Separated by `1px solid #d5e2f0` top rule on `#f7faff`.
- **Left Column:** `/assets/bdca-full-footer.webp` + `Universitas Bina Darma · Palembang, Indonesia`.
- **Middle Column (`EXPLORE`):** Event Mendatang, Arsip Dokumentasi, Web Utama BDCA (`bidarcyberarmy.org`).
- **Right Column (`FIND US`):** GitHub, Instagram, `bidarcyberarmy.org`, Email BDCA.

### 6.8. Admin Dashboard (`/admin/*`) & Login (`/admin/login`)
- Flat `#f7faff` background, `#ffffff` sidebar/topbar and data cards, `1px solid #d5e2f0` borders.
- **Retention Filter Bar (`/admin/participants`):** Independent combinable toggle pills (`Sudah Daftar`, `Loyalist ≥ 2`, `Belum Daftar Lagi`, `Peserta Baru`) paired with a prominent **"Copy Nomor WA"** button.
- **Tables:** Compact yet breathable row padding, sticky headers on scroll, `tabular-nums` on `NIM`, `No. WhatsApp`, `Total Event`, and timestamps.

---

## 7. UI/UX Blacklist & Review Checklist (Enforced by `ui-ux-reviewer`)
- **FORBIDDEN:**
  - Dark-mode "cyber/hacker/matrix" aesthetics, scanlines, or green terminal text.
  - Excessive neon glow (`box-shadow` neon) or loud multi-color AI-template gradients outside the official BDCA blue-to-cyan spectrum.
  - Heavy stacked glassmorphism clutter.
  - Decorative mock terminal windows.
- **MANDATORY CHECKS:**
  - Works seamlessly at `360px` mobile width without horizontal overflow.
  - All copy, buttons, status badges, and validation errors are in natural Indonesian.
  - Logo paths point strictly to `/assets/*.webp`.
  - Numeric columns and quota indicators use `tabular-nums`.