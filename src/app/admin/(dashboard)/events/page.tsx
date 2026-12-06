import { Plus } from "lucide-react";
import Link from "next/link";
import { AdminEventsTable } from "@/components/admin/admin-events-table";
import { requireStaffOrRedirect } from "@/lib/auth";
import { getCachedAdminEvents } from "@/lib/cache";

export const dynamic = "force-dynamic";

function toIsoStringSafe(value: Date | string): string {
  return typeof value === "string" ? value : value.toISOString();
}

export default async function AdminEventsPage() {
  await requireStaffOrRedirect();

  const allEvents = await getCachedAdminEvents();

  const serializedEvents = allEvents.map((event) => ({
    id: event.id,
    slug: event.slug,
    title: event.title,
    eventDateIso: toIsoStringSafe(event.eventDate),
    audienceType: event.audienceType,
    status: event.status,
    maxQuota: event.maxQuota,
    registeredCount: event.registeredCount,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            Manajemen Event
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-ink)]">
            Kelola seluruh event BDCA, salin tautan pendaftaran, atur status,
            dan unduh daftar peserta.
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

      <AdminEventsTable events={serializedEvents} />
    </div>
  );
}
