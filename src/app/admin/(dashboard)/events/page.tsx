import { Download, Plus } from "lucide-react";
import Link from "next/link";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { requireStaffOrRedirect } from "@/lib/auth";
import { getCachedAdminEvents } from "@/lib/cache";
import {
  formatEventShortDate,
  formatEventTimeWib,
  getDisplayEventStatus,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  await requireStaffOrRedirect();

  const allEvents = await getCachedAdminEvents();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            Manajemen Event
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-ink)]">
            Kelola seluruh event BDCA, atur status pendaftaran, kuota, dan
            unduh daftar peserta.
          </p>
        </div>

        <Link
          href="/admin/events/new"
          className="btn-bdca-primary inline-flex items-center justify-center gap-2 px-4 text-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Buat Event Baru</span>
        </Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        {allEvents.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--muted-ink)]">
            Belum ada event di database. Klik <strong>Buat Event Baru</strong>{" "}
            untuk menambahkan kegiatan pertama.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[#f7faff] text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted-ink)]">
                  <th className="px-4 py-3">Judul &amp; Slug</th>
                  <th className="px-4 py-3">Jadwal</th>
                  <th className="px-4 py-3">Audiens</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pendaftar</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {allEvents.map((event) => (
                  <tr key={event.id} className="hover:bg-[#f7faff]/60">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/admin/events/${event.id}`}
                        className="font-semibold text-[var(--ink)] hover:text-[var(--accent-brand)]"
                      >
                        {event.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-[var(--muted-ink)]">
                        /events/{event.slug}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[var(--muted-ink)] tabular-nums">
                      <p className="font-medium text-[var(--ink)]">
                        {formatEventShortDate(new Date(event.eventDate))}
                      </p>
                      <p>{formatEventTimeWib(new Date(event.eventDate))}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <AudienceBadge audienceType={event.audienceType} />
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
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--line)] bg-white px-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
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
    </div>
  );
}
