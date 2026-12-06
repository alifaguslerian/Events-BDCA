import { Camera, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { EventPosterFallback } from "@/components/public/event-poster-fallback";
import type { AudienceType, EventStatus } from "@/db/schema";
import { formatMonthYear, resolveResponsiveImageUrl } from "@/lib/format";

export interface ArchivePhotoCardItem {
  id: string;
  slug: string;
  title: string;
  eventDate: Date;
  audienceType: AudienceType;
  status: EventStatus;
  registeredCount: number;
  coverPhotoUrl: string | null;
  posterUrl: string | null;
  photoCount: number;
}

export function ArchivePhotoCard({ event }: { event: ArchivePhotoCardItem }) {
  // Prefer official event poster so archive cards stay crisp and recognizable;
  // fall back to the first documentation photo if no poster is set.
  const visualUrl = event.posterUrl ?? event.coverPhotoUrl;
  const pillLabel =
    event.status === "CANCELLED"
      ? "Dibatalkan"
      : event.photoCount > 0
        ? `${event.photoCount} Foto`
        : "Arsip";

  return (
    <article className="group overflow-hidden rounded-xl border border-[var(--line)] bg-white transition-colors hover:border-[var(--accent-brand)]/50">
      <Link
        href={`/events/${event.slug}`}
        prefetch={true}
        className="flex h-full flex-col"
      >
        {/* Full-bleed Navy Frame with object-contain so 4:5 posters & landscape photos never crop */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#101c33]">
          {visualUrl ? (
            <Image
              src={resolveResponsiveImageUrl(visualUrl, 1200)}
              alt={`Dokumentasi ${event.title}`}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-contain p-2 transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <EventPosterFallback
              title={event.title}
              eventDate={event.eventDate}
              audienceType={event.audienceType}
              variant="archive"
            />
          )}

          {/* Top-right Photo Count / Archive Pill */}
          <div className="absolute top-3 right-3 z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#101c33]/85 px-3 py-1 text-xs font-semibold text-white tabular-nums">
              {event.photoCount > 0 ? (
                <Camera className="h-3.5 w-3.5 text-[#9ad9f0]" aria-hidden="true" />
              ) : null}
              <span>{pillLabel}</span>
            </span>
          </div>
        </div>

        {/* Clean High-Contrast Info Block Below Image (Zero Text Overlap) */}
        <div className="flex flex-1 flex-col justify-between gap-2 p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--muted-ink)] tabular-nums">
            <span>{formatMonthYear(event.eventDate)}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
              {event.registeredCount} Peserta
            </span>
          </div>
          <h3 className="line-clamp-2 font-display text-lg font-bold leading-snug tracking-[-0.02em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent-brand)] sm:text-xl">
            {event.title}
          </h3>
        </div>
      </Link>
    </article>
  );
}
