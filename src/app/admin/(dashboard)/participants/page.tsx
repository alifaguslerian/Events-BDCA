import { RetentionTable } from "@/components/admin/retention-table";
import { requireStaffOrRedirect } from "@/lib/auth";
import { getCachedDefaultRetentionParticipants } from "@/lib/cache";

export const dynamic = "force-dynamic";

function toIsoStringSafe(value: Date | string): string {
  return typeof value === "string" ? value : value.toISOString();
}

export default async function AdminParticipantsPage() {
  const staff = await requireStaffOrRedirect();

  const initialData = await getCachedDefaultRetentionParticipants();

  const serializedEvents = initialData.availableEvents.map((evt) => ({
    id: evt.id,
    slug: evt.slug,
    title: evt.title,
    status: evt.status,
    eventDateIso: toIsoStringSafe(evt.eventDate),
  }));

  const serializedParticipants = initialData.participants.map((p) => ({
    id: p.id,
    nim: p.nim,
    whatsapp: p.whatsapp,
    fullName: p.fullName,
    email: p.email,
    institution: p.institution,
    prodi: p.prodi,
    totalValidEvents: p.totalValidEvents,
    isActiveInReference: p.isActiveInReference,
    events: p.events.map((evt) => ({
      eventId: evt.eventId,
      slug: evt.slug,
      title: evt.title,
      status: evt.status,
      eventDateIso: toIsoStringSafe(evt.eventDate),
    })),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
          Master Peserta &amp; Retention CRM
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-ink)]">
          Segmentasi peserta lintas event BDCA, salin nomor WhatsApp untuk
          outreach, dan ekspor hasil filter ke CSV.
        </p>
      </div>

      <RetentionTable
        initialReferenceEventId={initialData.referenceEvent?.id ?? null}
        availableEvents={serializedEvents}
        availableProdis={initialData.availableProdis}
        initialParticipants={serializedParticipants}
        isSuperAdmin={staff.user.role === "SUPER_ADMIN"}
      />
    </div>
  );
}
