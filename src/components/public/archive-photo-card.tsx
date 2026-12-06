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
  const visualUrl = event.coverPhotoUrl ?? event.posterUrl;
  const pillLabel =
    event.status === "CANCELLED"
      ? "Dibatalkan"
      : event.photoCount > 0
        ? `${event.photoCount} Foto`
        : "Arsip";

  return (
    <article className="group relative overflow-hidden rounded-xl border border-[var(--line)] bg-[#101c33]">
      <Link
        href={`/events/${event.slug}`}
        prefetch={true}
        className="block aspect-[16/10] w-full overflow-hidden"
      >
        <div className="relative h-full w-full">
          {visualUrl ? (
            <Image
              src={resolveResponsiveImageUrl(visualUrl, 1200)}
              alt={`Dokumentasi ${event.title}`}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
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
          <div className="absolute top-3.5 right-3.5 z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#101c33]/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs tabular-nums">
              {event.photoCount > 0 ? (
                <Camera className="h-3.5 w-3.5 text-[#9ad9f0]" aria-hidden="true" />
              ) : null}
              <span>{pillLabel}</span>
            </span>
          </div>

          {/* Bottom High-Contrast Scrim & Archive Info */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#091224]/95 via-[#091224]/70 to-transparent px-5 pt-14 pb-5 text-white">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#cfe3fb] tabular-nums">
              <span>{formatMonthYear(event.eventDate)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#9ad9f0]" aria-hidden="true" />
                {event.registeredCount} Peserta
              </span>
            </div>
            <h3 className="mt-1.5 line-clamp-2 font-display text-lg font-bold leading-snug tracking-[-0.02em] text-white sm:text-xl">
              {event.title}
            </h3>
          </div>
        </div>
      </Link>
    </article>
  );
}
