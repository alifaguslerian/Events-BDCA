import { ArrowLeft, ArrowUpRight, Images } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyEventLinkButton } from "@/components/admin/copy-event-link-button";
import { EventDetailTabs } from "@/components/admin/event-detail-tabs";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { requireStaffOrRedirect } from "@/lib/auth";
import { getDisplayEventStatus } from "@/lib/format";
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
    <div className="space-y-6">
      {/* Persistent Event Header with Status Badge & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            href="/admin/events"
            className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[var(--muted-ink)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Daftar Event</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <EventStatusBadge status={getDisplayEventStatus(event.status)} />
            <AudienceBadge audienceType={event.audienceType} />
          </div>

          <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            {event.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:pt-8">
          <Link
            href={`/admin/events/${event.id}/documentation`}
            prefetch={true}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#bfd7fa] bg-[#edf5fd] px-3.5 text-xs font-semibold text-[#0c3687] transition-colors hover:bg-[#dce9fc]"
          >
            <Images className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dokumentasi &amp; Rekap</span>
          </Link>
          <CopyEventLinkButton slug={event.slug} size="md" />
          {event.status !== "DRAFT" ? (
            <Link
              href={`/events/${event.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
            >
              <span>Lihat Halaman Publik</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* 2-Tab Detail Workspace */}
      <EventDetailTabs
        event={{
          id: event.id,
          slug: event.slug,
          title: event.title,
          description: event.description,
          posterUrl: event.posterUrl,
          posterPublicId: event.posterPublicId,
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
        registrants={serializedRegistrants}
      />
    </div>
  );
}
