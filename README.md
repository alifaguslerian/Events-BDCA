<div align="center">
  <img src="./public/assets/bdca-full-footer.webp" alt="Bina Darma Cyber Army" height="64" />

  <h1>BDCA Events — Event Management &amp; Participant Hub</h1>

  <p>
    Platform resmi pendaftaran kegiatan, arsip dokumentasi, analitik program studi, dan <em>Retention CRM</em> milik <strong>Bina Darma Cyber Army (BDCA)</strong> — Universitas Bina Darma, Palembang.
  </p>

  <p>
    <a href="https://events.bidarcyberarmy.org">
      <img src="https://img.shields.io/badge/Live-events.bidarcyberarmy.org-0C3687?style=flat-square" alt="Live Site" />
    </a>
    <img src="https://img.shields.io/badge/Next.js-16_App_Router-101C33?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-164FC2?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-088DB0?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL + Drizzle" />
    <img src="https://img.shields.io/badge/Auth-Better--Auth-0C3687?style=flat-square" alt="Better-Auth" />
    <img src="https://img.shields.io/badge/Media-Cloudinary_Signed_Upload-3448C5?style=flat-square&logo=cloudinary&logoColor=white" alt="Cloudinary" />
    <img src="https://img.shields.io/badge/Tests-Vitest_40%2F40_Passing-076982?style=flat-square&logo=vitest&logoColor=white" alt="Vitest" />
  </p>
</div>

---

## Preview Tampilan

### Beranda Publik & Arsip Dokumentasi
Tampilan publik *light-mode* editorial dengan filter agenda (`Semua`, `Dibuka`, `Khusus UBD`, `Umum`), *empty state* informatif, serta galeri arsip kegiatan BDCA lengkap dengan poster `4:5` tanpa terpotong.

<p align="center">
  <img src="./docs/screenshots/home-hub.png" alt="BDCA Events — Halaman Beranda & Arsip Dokumentasi" width="100%" />
</p>

### Halaman Detail Event, Rekap Markdown & Galeri Lightbox
Menampilkan poster utama utuh pada latar `#101c33`, formulir pendaftaran *mobile-first* dengan progres kuota real-time (untuk event `OPEN`), serta ringkasan rekap Markdown aman dan galeri foto dengan Lightbox aksesibel (untuk event `COMPLETED`).

<p align="center">
  <img src="./docs/screenshots/event-detail.png" alt="BDCA Events — Detail Event & Arsip Sharing Session" width="100%" />
</p>

### Portal Masuk Pengurus (`/admin/login`)
Portal khusus pengurus BDCA (`SUPER_ADMIN` & `COMMITTEE`) yang dilindungi *rate limiter* anti brute-force berbasis PostgreSQL, pesan error generik anti-enumerasi, serta proteksi anti-indexing (`robots.txt` + `X-Robots-Tag`).

<p align="center">
  <img src="./docs/screenshots/admin-login.png" alt="BDCA Events — Portal Login Pengurus" width="72%" />
</p>

---

## Fitur Utama

### 1. Public Event Hub & Anti-Duplicate Registration Engine
- **Registrasi Tanpa Akun (Frictionless):** Mahasiswa cukup mengisi form *mobile-first* tanpa perlu membuat akun, mendukung target **Khusus Mahasiswa UBD (`CAMPUS_ONLY`)** maupun **Terbuka Umum (`PUBLIC`)**.
- **Normalisasi & Anti-Duplikasi Ketat:** Setiap input melewati `normalizeParticipantInput()` (WhatsApp kanonis `628...`, NIM uppercase alfanumerik dengan `"" → null`, email lowercase). Identitas peserta disatukan lintas event menggunakan `UNIQUE(whatsapp)` dan *partial unique index* `WHERE nim IS NOT NULL`.
- **Anti-Overselling & Concurrency Safe:** Pendaftaran berjalan di dalam `db.transaction()` dengan row-level lock `SELECT ... FOR UPDATE` pada baris `events` sehingga slot terakhir tidak pernah tembus oleh permintaan bersamaan.
- **Custom Fields Snapshot:** Setiap event dapat memiliki pertanyaan tambahan (`text`, `textarea`, `select`, `url`) yang jawabannya disimpan sebagai snapshot historis pada `event_registrations.custom_answers`.
- **Open Graph Preview:** Metadata dinamis (`generateMetadata`) dengan transformasi Cloudinary `1200×630` agar tautan event tampil rapi saat dibagikan ke grup WhatsApp.

### 2. Admin Dashboard, Analitik Prodi & Retention CRM (`/admin`)
- **Dashboard KPI & Analitik Prodi:** Grafik Donut & Bar interaktif (*Recharts*) yang mengelompokkan distribusi Program Studi secara *case-insensitive* (dengan fallback `Umum / Eksternal`) serta filter per event.
- **Manajemen Event & Pendaftar:** CRUD event, *Custom Field Builder*, manajemen kuota dengan proteksi anti-underflow, *quick action* Salin Link & Copy WA Pendaftar, pembatalan registrasi transaksional, dan **Export CSV** aman dari *formula injection* (`=`, `+`, `-`, `@`).
- **Retention CRM (`/admin/participants`):** Direktori master peserta unik lintas event dengan 4 segmen retensi yang dapat dikombinasikan (`ACTIVE`, `LOYALIST`, `DROPOFF`, `FIRST_TIMER`), filter Prodi/event acuan, Copy WA massal, dan Export CSV hasil filter.

### 3. Cloudinary Signed Direct Upload & Dokumentasi Event
- **Signed Direct Upload:** Browser mengunggah poster (`bdca-events/posters`, maks 5 MB) dan foto dokumentasi (`bdca-events/docs`, maks 8 MB) langsung ke Cloudinary menggunakan *signature* dari server tanpa pernah mengekspos `CLOUDINARY_API_SECRET`.
- **Validasi Asset Server-Side & Auto-Cleanup:** Server memvalidasi host, `cloudName`, prefix folder, ekstensi (`jpg/jpeg/png/webp`), serta mencegah *path traversal* dan injeksi transformasi sebelum menulis ke DB. Penggantian/penghapusan media otomatis membersihkan asset lama di Cloudinary secara *best-effort* dengan fallback `MEDIA_CLEANUP_FAILED` di `audit_logs`.
- **Optimized Delivery (`f_auto,q_auto`):** Seluruh gambar publik disajikan secara adaptif dengan format & kualitas otomatis.

### 4. Super Admin Governance & Keamanan Berlapis
- **Role-Based Access Control (`SUPER_ADMIN` vs `COMMITTEE`):** Verifikasi ketat sisi server via `requireStaff()` dan `requireSuperAdmin()` (bypass *cookie cache* langsung ke PostgreSQL pada seluruh mutasi, PII/export, dan rute Super Admin).
- **Manajemen Akun Panitia (`/admin/users`):** Pembuatan akun terkunci ke role `COMMITTEE`, **Last Super Admin Guard** (mencegah penonaktifan/penurunan role satu-satunya Super Admin aktif), serta **Instant Session Revocation** saat akun dinonaktifkan atau kata sandi direset.
- **Koreksi Identitas Master Peserta:** Super Admin dapat mengoreksi typo nama, WA, NIM, email, prodi, atau instansi secara transaksional dengan deteksi konflik `409` dan pencatatan snapshot **`before` / `after`** wajib ke `audit_logs`.
- **Audit Log Viewer (`/admin/audit-logs`):** Pemantauan seluruh aksi administratif dengan filter aksi, entitas, pelaku, pencarian, detail JSON *expandable*, dan pagination.
- **Pre-Deploy Hardening:** Rate limiter atomik dual-key (SHA-256) pada registrasi publik & login admin (anti brute-force sekaligus anti-lockout Wi-Fi kampus), HTTP Security Headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS production), serta anti-indexing `/admin` & `/api/`.

---

## Tech Stack

| Layer | Teknologi |
| --- | --- |
| **Framework** | Next.js 16 (App Router, TypeScript Strict, Turbopack, `src/proxy.ts`) |
| **Database & ORM** | PostgreSQL (Supabase Transaction Pooler) + Drizzle ORM (`postgres.js`) |
| **Authentication** | Better-Auth (`emailAndPassword`, `disableSignUp: true`, RBAC) |
| **Media & CDN** | Cloudinary (Signed Direct Upload + `f_auto,q_auto` delivery) |
| **Validation** | Zod v4 |
| **UI & Charts** | Tailwind CSS v4, shadcn/ui primitives, Lucide Icons, Recharts, `react-markdown` |
| **Testing** | Vitest (Unit & Real PostgreSQL Integration Tests) |
| **Deployment** | Vercel (`events.bidarcyberarmy.org`) |

---

## Struktur Proyek

```text
src/
├── proxy.ts                              # Optimistic session redirect untuk /admin/*
├── db/
│   ├── index.ts                          # Singleton Drizzle + Postgres.js pooler client
│   ├── schema.ts                         # Tabel Better-Auth + domain (events, participants, dll.)
│   ├── seed.ts                           # Seed development (dengan guard anti-production)
│   └── bootstrap-admin.ts                # Script idempoten khusus 1 akun SUPER_ADMIN production
├── app/
│   ├── robots.ts                         # Anti-indexing /admin & /api/
│   ├── (public)/                         # Beranda Hub & /events/[slug]
│   ├── admin/
│   │   ├── login/                        # Portal masuk pengurus
│   │   └── (dashboard)/                  # Overview, Events, Documentation, Participants, Users, Audit Logs
│   └── api/
│       ├── auth/[...all]/                # Better-Auth handler + dual-key login rate limiter
│       ├── events/[slug]/register/       # Endpoint registrasi publik (transaksional + rate limit)
│       └── admin/                        # Events, Registrants, Export CSV, Analytics, Upload Sign, Users, Audit Logs
├── lib/
│   ├── auth.ts                           # Konfigurasi Better-Auth, requireStaff(), requireSuperAdmin()
│   ├── cloudinary.ts                     # Upload signing, delivery URL helper, best-effort destroy()
│   ├── cache.ts                          # Next.js unstable_cache + tag invalidation
│   ├── validators/                       # Skema Zod (event, registration, media, admin)
│   └── services/                         # Isolated business logic (registration, events, retention, analytics, users, participants, documentation, audit, rate-limit)
└── components/
    ├── ui/                               # Primitif UI (Button, Card, Input, Label, Select)
    ├── public/                           # Navbar, Footer, AgendaTimeline, ArchivePhotoCard, RegistrationForm, DocGallery, MarkdownRecap
    └── admin/                            # AdminShell, ProdiCharts, EventForm, EventDetailTabs, RetentionTable, PosterUploader, DocumentationManager, UsersManager, AuditLogsViewer, ParticipantCorrectionModal
```

---

## Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js 20+ & npm
- Database PostgreSQL (direkomendasikan Supabase PostgreSQL)
- Akun Cloudinary (untuk upload poster & foto dokumentasi)

### 2. Instalasi & Konfigurasi Environment
```bash
git clone https://github.com/alifaguslerian/Events-BDCA.git
cd Events-BDCA
npm install
cp .env.example .env.local
```

Lengkapi variabel di `.env.local` (lihat [`.env.example`](./.env.example) untuk daftar lengkap):
- `NEXT_PUBLIC_APP_URL` & `BETTER_AUTH_URL`
- `DATABASE_URL` (port `6543` Transaction Pooler) & `DIRECT_URL` (port `5432` untuk migrasi Drizzle)
- `BETTER_AUTH_SECRET` *(generate dengan `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)*
- `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

### 3. Migrasi Database & Bootstrap Admin
```bash
# Jalankan migrasi Drizzle
npm run db:migrate

# Untuk development lokal (termasuk sample events & participants):
npm run db:seed

# Untuk production (HANYA membuat 1 akun SUPER_ADMIN awal, 0 data dummy):
npm run db:bootstrap-admin
```

### 4. Jalankan Development Server
```bash
npm run dev
```
Buka `http://localhost:3000` untuk halaman publik dan `http://localhost:3000/admin/login` untuk panel pengurus.

---

## Daftar Perintah Penting

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server development Next.js (Turbopack) |
| `npm run build` | Membangun production build |
| `npm run lint` | Menjalankan ESLint |
| `npm run typecheck` | Menjalankan `tsc --noEmit` |
| `npm run test` | Menjalankan seluruh Vitest unit & real PostgreSQL integration tests |
| `npm run db:generate` | Menghasilkan file migrasi SQL Drizzle dari `src/db/schema.ts` |
| `npm run db:migrate` | Menerapkan migrasi SQL ke database |
| `npm run db:bootstrap-admin` | Membuat 1 akun `SUPER_ADMIN` awal secara idempoten (aman untuk production) |

---

## Dokumentasi Internal

- [Product Requirements Document (`docs/PRD.md`)](./docs/PRD.md)
- [System Architecture (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)
- [Design System (`docs/DESIGN_SYSTEM.md`)](./docs/DESIGN_SYSTEM.md)
- [Implementation Plan (`docs/IMPLEMENTATION_PLAN.md`)](./docs/IMPLEMENTATION_PLAN.md)

---

<div align="center">
  <sub>Dibangun dan dikelola oleh <strong>Bina Darma Cyber Army (BDCA)</strong> · Universitas Bina Darma, Palembang</sub>
</div>
