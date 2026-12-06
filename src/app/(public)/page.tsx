import { asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { ArrowRight, Calendar, Clock, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  AgendaTimeline,
  type AgendaTimelineItem,
} from "@/components/public/agenda-timeline";
import {
  ArchivePhotoCard,
  type ArchivePhotoCardItem,
} from "@/components/public/archive-photo-card";
import { EventPosterFallback } from "@/components/public/event-poster-fallback";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { db } from "@/db";
import {
  eventDocumentations,
  eventRegistrations,
  events,
} from "@/db/schema";
import {
  formatEventDate,
  formatEventTimeWib,
  formatRelativeCountdown,
  getDisplayEventStatus,
  resolveResponsiveImageUrl,
} from "@/lib/format";

export const revalidate = 60;

async function getPublicHubData() {
  const allEvents = await db
    .select({
      id: events.id,
      slug: events.slug,
      title: events.title,
      description: events.description,
      posterUrl: events.posterUrl,
      eventDate: events.eventDate,
      location: events.location,
      audienceType: events.audienceType,
      status: events.status,
      maxQuota: events.maxQuota,
      registeredCount: sql<number>`count(${eventRegistrations.id})::int`,
    })
    .from(events)
    .leftJoin(eventRegistrations, eq(eventRegistrations.eventId, events.id))
    .where(ne(events.status, "DRAFT"))
    .groupBy(events.id)
    .orderBy(asc(events.eventDate), desc(events.createdAt));

  const pastEventIds = allEvents
    .filter(
      (event) => event.status === "COMPLETED" || event.status === "CANCELLED",
    )
    .map((event) => event.id);

  // Single batch query for archive cover photos + counts (zero N+1).
  const docSummaryByEventId = new Map<
    string,
    { coverPhotoUrl: string | null; photoCount: number }
  >();

  if (pastEventIds.length > 0) {
    const docRows = await db
      .select({
        eventId: eventDocumentations.eventId,
        imageUrl: eventDocumentations.imageUrl,
      })
      .from(eventDocumentations)
      .where(inArray(eventDocumentations.eventId, pastEventIds))
      .orderBy(
        asc(eventDocumentations.sortOrder),
        asc(eventDocumentations.uploadedAt),
      );

    for (const row of docRows) {
      const existing = docSummaryByEventId.get(row.eventId);
      if (!existing) {
        docSummaryByEventId.set(row.eventId, {
          coverPhotoUrl: row.imageUrl,
          photoCount: 1,
        });
      } else {
        existing.photoCount += 1;
      }
    }
  }

  return { allEvents, docSummaryByEventId };
}

export default async function PublicEventHubPage() {
  const { allEvents, docSummaryByEventId } = await getPublicHubData();

  const upcomingEvents = allEvents.filter(
    (event) => event.status === "OPEN" || event.status === "CLOSED",
  );
  const spotlightEvent =
    upcomingEvents.find((event) => event.status === "OPEN") ?? null;

  const timelineItems: AgendaTimelineItem[] = upcomingEvents.map((event) => ({
    id: event.id,
    slug: event.slug,
    title: event.title,
    posterUrl: event.posterUrl,
    eventDateIso: event.eventDate.toISOString(),
    location: event.location,
    audienceType: event.audienceType,
    status: event.status,
    maxQuota: event.maxQuota,
    registeredCount: event.registeredCount,
  }));

  const archiveItems: ArchivePhotoCardItem[] = allEvents
    .filter(
      (event) => event.status === "COMPLETED" || event.status === "CANCELLED",
    )
    .sort((a, b) => b.eventDate.getTime() - a.eventDate.getTime())
    .map((event) => {
      const docs = docSummaryByEventId.get(event.id);
      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        eventDate: event.eventDate,
        audienceType: event.audienceType,
        status: event.status,
        registeredCount: event.registeredCount,
        coverPhotoUrl: docs?.coverPhotoUrl ?? null,
        posterUrl: event.posterUrl,
        photoCount: docs?.photoCount ?? 0,
      };
    });

  const spotlightCountdown = spotlightEvent
    ? formatRelativeCountdown(spotlightEvent.eventDate)
    : null;
  const spotlightIsFull =
    spotlightEvent !== null &&
    spotlightEvent.maxQuota !== null &&
    spotlightEvent.registeredCount >= spotlightEvent.maxQuota;

  return (
    <div className="pb-16">
      {/* Section 1: Next Event Spotlight (directly below Navbar) */}
      <section
        id="spotlight"
        className="bdca-container pt-4 pb-8 sm:pt-6 sm:pb-10"
      >
        {spotlightEvent ? (
          <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left: 4:5 Visual Poster Slot */}
              <div className="relative aspect-[4/5] w-full overflow-hidden border-b border-[var(--line)] bg-[#101c33] sm:aspect-[16/10] lg:col-span-5 lg:aspect-[4/5] lg:border-r lg:border-b-0">
                {spotlightEvent.posterUrl ? (
                  <Image
                    src={resolveResponsiveImageUrl(
                      spotlightEvent.posterUrl,
                      1200,
                    )}
                    alt={`Poster ${spotlightEvent.title}`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover"
                    priority
                  />
                ) : (
                  <EventPosterFallback
                    title={spotlightEvent.title}
                    eventDate={spotlightEvent.eventDate}
                    audienceType={spotlightEvent.audienceType}
                    location={spotlightEvent.location}
                    variant="spotlight"
                  />
                )}
              </div>

              {/* Right: Ticket & Action Panel */}
              <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7 lg:p-10">
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <EventStatusBadge
                      status={getDisplayEventStatus(spotlightEvent.status)}
                    />
                    {spotlightCountdown ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#d5e2f0] bg-[var(--surface-tinted)] px-3 py-1 text-xs font-semibold text-[var(--accent-deep)] tabular-nums">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{spotlightCountdown}</span>
                      </span>
                    ) : null}
                    <AudienceBadge audienceType={spotlightEvent.audienceType} />
                  </div>

                  <div className="space-y-2.5">
                    <h1
                      className="font-display font-extrabold tracking-[-0.04em] text-[var(--ink)] [text-wrap:balance]"
                      style={{
                        fontSize: "clamp(1.65rem, 2.8vw, 2.5rem)",
                        lineHeight: 1.12,
                      }}
                    >
                      <Link
                        href={`/events/${spotlightEvent.slug}`}
                        className="rounded-sm transition-colors hover:text-[var(--accent-brand)]"
                      >
                        {spotlightEvent.title}
                      </Link>
                    </h1>
                    <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--muted-ink)] sm:text-base">
                      {spotlightEvent.description}
                    </p>
                  </div>

                  {/* Metadata List */}
                  <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 sm:grid-cols-2">
                    <div className="flex items-start gap-2.5">
                      <Calendar
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brand)]"
                        aria-hidden="true"
                      />
                      <div>
                        <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                          Jadwal
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)] tabular-nums">
                          {formatEventDate(spotlightEvent.eventDate)}
                        </dd>
                        <dd className="text-xs text-[var(--muted-ink)] tabular-nums">
                          {formatEventTimeWib(spotlightEvent.eventDate)}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brand)]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                          Lokasi
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                          {spotlightEvent.location}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>

                {/* Primary Action */}
                <div className="mt-7 border-t border-[var(--line)] pt-6">
                    <Link
                      href={`/events/${spotlightEvent.slug}#daftar`}
                      prefetch={true}
                      className="btn-bdca-primary flex w-full items-center justify-center gap-2 px-6 text-sm"
                    >
                    <span>
                      {spotlightIsFull
                        ? "Lihat Info Event"
                        : "Daftar Sekarang"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--line)] bg-white p-8 text-center sm:p-10">
            <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
              Belum ada pendaftaran event yang sedang dibuka
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[var(--muted-ink)]">
              Saat ini seluruh agenda BDCA sedang dalam tahap persiapan. Kamu
              tetap bisa melihat dokumentasi kegiatan sebelumnya pada bagian
              arsip di bawah.
            </p>
            <div className="mt-5">
              <Link
                href="#archive"
                className="btn-bdca-primary inline-flex items-center justify-center px-5 text-sm"
              >
                Lihat Arsip Dokumentasi
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Agenda Mendatang (Horizontal Timeline + Filter Bar) */}
      <AgendaTimeline
        events={timelineItems}
        spotlightEventId={spotlightEvent?.id ?? null}
      />

      {/* Section 3: Arsip & Dokumentasi (Photo-First Showcase) */}
      <section
        id="archive"
        className="bdca-container scroll-mt-16 py-10 sm:py-12"
      >
        <div className="flex flex-col gap-1 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-[1.75rem]">
              Arsip &amp; Dokumentasi
            </h2>
            <p className="mt-1 text-sm text-[var(--muted-ink)]">
              Rekap materi dan momen dari kegiatan BDCA yang telah berlangsung.
            </p>
          </div>
          {archiveItems.length > 0 ? (
            <p className="text-xs font-semibold text-[var(--muted-ink)] tabular-nums">
              {archiveItems.length} Kegiatan Terarsip
            </p>
          ) : null}
        </div>

        {archiveItems.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            {archiveItems.map((event) => (
              <ArchivePhotoCard key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-[var(--line)] bg-white px-6 py-8 text-center">
            <p className="font-display text-base font-bold text-[var(--ink)]">
              Arsip dokumentasi belum tersedia
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--muted-ink)]">
              Dokumentasi foto dan ringkasan materi akan tampil otomatis setelah
              kegiatan selesai dilaksanakan.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
