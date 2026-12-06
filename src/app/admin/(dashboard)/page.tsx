import {
  CalendarDays,
  Download,
  Plus,
  Repeat2,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ProdiChartsLazy } from "@/components/admin/prodi-charts-lazy";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { requireStaffOrRedirect } from "@/lib/auth";
import {
  getCachedAdminEvents,
  getCachedDashboardKpis,
  getCachedProdiAnalytics,
} from "@/lib/cache";
import { formatEventShortDate, getDisplayEventStatus } from "@/lib/format";

export const dynamic = "force-dynamic";

function ChartsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-6 w-56 animate-pulse rounded bg-[#e6effa]" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-[310px] animate-pulse rounded-xl border border-[var(--line)] bg-white" />
        <div className="h-[310px] animate-pulse rounded-xl border border-[var(--line)] bg-white" />
      </div>
    </div>
  );
}

async function ProdiChartsSection({
  events,
}: {
  events: Array<{ id: string; title: string }>;
}) {
  const prodiAnalytics = await getCachedProdiAnalytics(null);
  return <ProdiChartsLazy initialData={prodiAnalytics} events={events} />;
}

export default async function AdminOverviewPage() {
  await requireStaffOrRedirect();

  const [kpis, allEvents] = await Promise.all([
    getCachedDashboardKpis(),
    getCachedAdminEvents(),
  ]);

  const nonCancelledEvents = allEvents
    .filter((evt) => evt.status !== "CANCELLED")
    .map((evt) => ({ id: evt.id, title: evt.title }));

  const recentEvents = allEvents.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-ink)]">
            Ringkasan performa event, sebaran program studi, dan pendaftaran
            BDCA secara real-time.
          </p>
        </div>

        <Link
          href="/admin/events/new"
          prefetch={true}
          className="btn-bdca-primary inline-flex items-center justify-center gap-2 px-4 text-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Buat Event Baru</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <section
        aria-label="Ringkasan metrik utama"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-[var(--line)] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
              Total Event
            </span>
            <CalendarDays
              className="h-4 w-4 text-[var(--accent-brand)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {kpis.totalEvents}
          </p>
          <p className="mt-1 text-xs font-medium text-[#076982] tabular-nums">
            {kpis.openEvents} event sedang OPEN
          </p>
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
              Peserta Unik
            </span>
            <Users
              className="h-4 w-4 text-[var(--accent-brand)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {kpis.totalUniqueParticipants}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ink)]">
            Tercatat di Master Database
          </p>
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
              Pendaftaran Valid
            </span>
            <UserCheck
              className="h-4 w-4 text-[var(--accent-brand)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {kpis.totalValidRegistrations}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ink)]">
            Kumulatif (non-cancelled)
          </p>
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
              Repeat Rate
            </span>
            <Repeat2
              className="h-4 w-4 text-[var(--accent-brand)]"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[var(--ink)] tabular-nums">
            {kpis.repeatParticipantRate}%
          </p>
          <p className="mt-1 text-xs text-[var(--muted-ink)]">
            Peserta ikut ≥ 2 event BDCA
          </p>
        </div>
      </section>

      {/* Prodi Analytics Charts streamed independently via Suspense */}
      <Suspense fallback={<ChartsSkeleton />}>
        <ProdiChartsSection events={nonCancelledEvents} />
      </Suspense>

      {/* Recent Events Table with Quick Export CSV */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
              Event Terbaru
            </h2>
            <p className="text-xs text-[var(--muted-ink)]">
              Akses cepat pengelolaan event dan unduh data pendaftar (CSV).
            </p>
          </div>
          <Link
            href="/admin/events"
            prefetch={true}
            className="text-xs font-semibold text-[var(--accent-brand)] hover:text-[var(--accent-deep)]"
          >
            Lihat Semua Event →
          </Link>
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
          {recentEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--muted-ink)]">
              Belum ada event dibuat. Klik <strong>Buat Event Baru</strong>{" "}
              untuk memulai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[#f7faff] text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted-ink)]">
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Jadwal</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Pendaftar</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {recentEvents.map((event) => (
                    <tr key={event.id} className="hover:bg-[#f7faff]/60">
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          <Link
                            href={`/admin/events/${event.id}`}
                            className="font-semibold text-[var(--ink)] hover:text-[var(--accent-brand)]"
                          >
                            {event.title}
                          </Link>
                          <div>
                            <AudienceBadge audienceType={event.audienceType} />
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-[var(--muted-ink)] tabular-nums">
                        {formatEventShortDate(new Date(event.eventDate))}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <EventStatusBadge
                          status={getDisplayEventStatus(event.status)}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold text-[var(--ink)] tabular-nums">
                        {event.registeredCount}
                        {event.maxQuota !== null ? ` / ${event.maxQuota}` : ""}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <a
                            href={`/api/admin/events/${event.id}/export`}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--line)] bg-white px-2.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>CSV</span>
                          </a>
                          <Link
                            href={`/admin/events/${event.id}`}
                            className="inline-flex min-h-[36px] items-center rounded-md bg-[var(--surface-tinted)] px-3 text-xs font-semibold text-[var(--accent-deep)] hover:bg-[#dce9fc]"
                          >
                            Kelola
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
