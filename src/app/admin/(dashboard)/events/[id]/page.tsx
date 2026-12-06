import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventForm } from "@/components/admin/event-form";
import { EventRegistrantsTable } from "@/components/admin/event-registrants-table";
import { requireStaffOrRedirect } from "@/lib/auth";
import { isValidUuid } from "@/lib/http";
import {
  getAdminEventById,
  listEventRegistrants,
} from "@/lib/services/events";

export const dynamic = "force-dynamic";

interface AdminEventDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEventDetailPage({
  params,
}: AdminEventDetailPageProps) {
  await requireStaffOrRedirect();

  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const [event, registrants] = await Promise.all([
    getAdminEventById(id),
    listEventRegistrants(id),
  ]);

  if (!event) {
    notFound();
  }

  const serializedRegistrants = registrants.map((r) => ({
    registrationId: r.registrationId,
    participantId: r.participantId,
    fullName: r.fullName,
    nim: r.nim,
    whatsapp: r.whatsapp,
    email: r.email,
    prodi: r.prodi,
    institution: r.institution,
    customAnswers: r.customAnswers ?? [],
    registeredAtIso: r.registeredAt.toISOString(),
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/events"
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[var(--muted-ink)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Daftar Event</span>
          </Link>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            {event.title}
          </h1>
        </div>

        {event.status !== "DRAFT" ? (
          <Link
            href={`/events/${event.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
          >
            <span>Lihat Halaman Publik</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {/* Registrants Table + Export CSV */}
      <EventRegistrantsTable
        eventId={event.id}
        initialRegistrants={serializedRegistrants}
      />

      {/* Event Edit Settings + Custom Field Builder */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
            Pengaturan &amp; Form Event
          </h2>
          <p className="text-xs text-[var(--muted-ink)]">
            Ubah status lifecycle, kuota maksimal, detail acara, atau
            pertanyaan kustom.
          </p>
        </div>

        <EventForm
          mode="edit"
          initialEvent={{
            id: event.id,
            slug: event.slug,
            title: event.title,
            description: event.description,
            eventDateIso: event.eventDate.toISOString(),
            location: event.location,
            audienceType: event.audienceType,
            status: event.status,
            maxQuota: event.maxQuota,
            customFields: event.customFields ?? [],
            recapSummary: event.recapSummary,
            materialUrl: event.materialUrl,
            registeredCount: event.registeredCount,
          }}
        />
      </section>
    </div>
  );
}
