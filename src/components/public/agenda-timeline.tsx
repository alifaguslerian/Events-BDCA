"use client";

import { ArrowRight, Clock, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";
import { EventPosterFallback } from "@/components/public/event-poster-fallback";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import type { AudienceType, EventStatus } from "@/db/schema";
import {
  formatDayNumber,
  formatEventTimeWib,
  formatMonthShortUpper,
  getDisplayEventStatus,
  resolveResponsiveImageUrl,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export interface AgendaTimelineItem {
  id: string;
  slug: string;
  title: string;
  posterUrl: string | null;
  eventDateIso: string;
  location: string;
  audienceType: AudienceType;
  status: EventStatus;
  maxQuota: number | null;
  registeredCount: number;
}

type AgendaFilter = "ALL" | "OPEN" | "CAMPUS_ONLY" | "PUBLIC";

const FILTER_OPTIONS: ReadonlyArray<{ id: AgendaFilter; label: string }> = [
  { id: "ALL", label: "Semua" },
  { id: "OPEN", label: "Dibuka" },
  { id: "CAMPUS_ONLY", label: "Khusus UBD" },
  { id: "PUBLIC", label: "Umum" },
];

interface AgendaTimelineProps {
  events: AgendaTimelineItem[];
  spotlightEventId: string | null;
}

export function AgendaTimeline({
  events,
  spotlightEventId,
}: AgendaTimelineProps) {
  const [activeFilter, setActiveFilter] = React.useState<AgendaFilter>("ALL");

  const filteredEvents = React.useMemo(() => {
    if (activeFilter === "ALL") {
      // Avoid repeating the spotlight event directly below itself in default view.
      return events.filter((event) => event.id !== spotlightEventId);
    }
    if (activeFilter === "OPEN") {
      return events.filter((event) => event.status === "OPEN");
    }
    if (activeFilter === "CAMPUS_ONLY") {
      return events.filter((event) => event.audienceType === "CAMPUS_ONLY");
    }
    return events.filter((event) => event.audienceType === "PUBLIC");
  }, [activeFilter, events, spotlightEventId]);

  const onlySpotlightExists =
    activeFilter === "ALL" &&
    events.length === 1 &&
    spotlightEventId !== null &&
    filteredEvents.length === 0;

  return (
    <section id="agenda" className="bdca-container scroll-mt-16 py-10 sm:py-12">
      <div className="flex flex-col gap-4 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-[1.75rem]">
            Agenda Mendatang
          </h2>
          <p className="text-sm text-[var(--muted-ink)]">
            Jadwal kegiatan dan workshop BDCA yang akan berlangsung.
          </p>
        </div>

        {/* Interactive Filter Pills */}
        <div
          role="group"
          aria-label="Filter agenda mendatang"
          className="flex flex-wrap items-center gap-2"
        >
          {FILTER_OPTIONS.map((option) => {
            const isActive = activeFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(option.id)}
                className={cn(
                  "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border px-4 text-xs font-semibold transition-colors",
                  isActive
                    ? "border-[var(--accent-deep)] bg-[var(--accent-deep)] text-white"
                    : "border-[var(--line)] bg-white text-[var(--muted-ink)] hover:border-[var(--accent-brand)]/50 hover:text-[var(--ink)]",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredEvents.length > 0 ? (
        <div className="mt-6 space-y-4">
          {filteredEvents.map((event) => {
            const eventDate = new Date(event.eventDateIso);
            const day = formatDayNumber(eventDate);
            const month = formatMonthShortUpper(eventDate);
            const timeWib = formatEventTimeWib(eventDate);

            return (
              <article
                key={event.id}
                className="group flex flex-col gap-4 rounded-xl border border-[var(--line)] bg-white p-4 transition-colors hover:border-[var(--accent-brand)]/45 sm:flex-row sm:items-center sm:gap-5 sm:p-5"
              >
                {/* Left: Deep Navy Date Block */}
                <div className="flex items-center gap-4 sm:block">
                  <div className="flex h-[68px] w-[72px] shrink-0 flex-col items-center justify-center rounded-lg bg-[#101c33] text-white tabular-nums sm:h-[76px] sm:w-[78px]">
                    <span className="font-display text-2xl font-extrabold leading-none tracking-[-0.04em]">
                      {day}
                    </span>
                    <span className="mt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#9ad9f0]">
                      {month}
                    </span>
                  </div>

                  {/* Mobile-only title beside date block */}
                  <div className="min-w-0 flex-1 sm:hidden">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <AudienceBadge audienceType={event.audienceType} />
                      {event.status !== "OPEN" ? (
                        <EventStatusBadge
                          status={getDisplayEventStatus(event.status)}
                        />
                      ) : null}
                    </div>
                    <h3 className="font-display text-base font-bold leading-snug tracking-[-0.02em] text-[var(--ink)]">
                      <Link
                        href={`/events/${event.slug}`}
                        className="rounded-sm"
                      >
                        {event.title}
                      </Link>
                    </h3>
                  </div>
                </div>

                {/* Center: Event Info & Mini Quota Progress */}
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="hidden flex-wrap items-center gap-2 sm:flex">
                    <AudienceBadge audienceType={event.audienceType} />
                    <EventStatusBadge
                      status={getDisplayEventStatus(event.status)}
                    />
                  </div>

                  <h3 className="hidden font-display text-lg font-bold leading-snug tracking-[-0.02em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent-brand)] sm:block">
                    <Link href={`/events/${event.slug}`} className="rounded-sm">
                      {event.title}
                    </Link>
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted-ink)]">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Clock
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent-brand)]"
                        aria-hidden="true"
                      />
                      {timeWib}
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent-brand)]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{event.location}</span>
                    </span>
                  </div>
                </div>

                {/* Right: Compact Poster Thumbnail + Outline Detail CTA */}
                <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
                  <div className="relative h-[68px] w-[54px] shrink-0 overflow-hidden rounded-lg border border-[var(--line)] bg-[#101c33]">
                    {event.posterUrl ? (
                      <Image
                        src={resolveResponsiveImageUrl(event.posterUrl, 600)}
                        alt=""
                        fill
                        sizes="54px"
                        className="object-cover"
                      />
                    ) : (
                      <EventPosterFallback
                        title={event.title}
                        eventDate={eventDate}
                        audienceType={event.audienceType}
                        variant="thumbnail"
                      />
                    )}
                  </div>

                  <Link
                    href={`/events/${event.slug}`}
                    prefetch={true}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                  >
                    <span>Detail</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : onlySpotlightExists ? (
        <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-white px-5 py-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="font-display text-sm font-bold text-[var(--ink)]">
              Agenda aktif sedang ditampilkan pada sorotan utama di atas
            </p>
            <p className="text-xs leading-relaxed text-[var(--muted-ink)]">
              Jadwal kegiatan BDCA berikutnya akan muncul otomatis di daftar ini
              segera setelah dibuka panitia.
            </p>
          </div>
          <Link
            href="#spotlight"
            className="inline-flex min-h-[44px] shrink-0 items-center text-xs font-semibold text-[var(--accent-brand)] hover:text-[var(--accent-deep)]"
          >
            Lihat Sorotan ↑
          </Link>
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-[var(--line)] bg-white px-6 py-8 text-center">
          <p className="font-display text-base font-bold text-[var(--ink)]">
            {activeFilter === "ALL"
              ? "Belum ada agenda mendatang"
              : "Tidak ada agenda yang sesuai filter ini"}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--muted-ink)]">
            {activeFilter === "ALL"
              ? "Pantau Instagram resmi BDCA atau lihat arsip dokumentasi kegiatan terdahulu di bawah."
              : "Coba pilih filter lain untuk melihat seluruh jadwal kegiatan yang tersedia."}
          </p>
        </div>
      )}
    </section>
  );
}
