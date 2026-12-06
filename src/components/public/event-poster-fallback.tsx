import Image from "next/image";
import type { AudienceType } from "@/db/schema";
import {
  formatDayNumber,
  formatMonthShortUpper,
  formatMonthYear,
  getAudienceLabel,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface EventPosterFallbackProps {
  title: string;
  eventDate: Date;
  audienceType: AudienceType;
  location?: string;
  variant?: "spotlight" | "detail" | "thumbnail" | "archive";
  className?: string;
}

const POSTER_SURFACE_STYLE = {
  background:
    "radial-gradient(circle at 88% 14%, rgba(0, 84, 223, 0.36), transparent 52%), radial-gradient(circle at 12% 92%, rgba(0, 120, 145, 0.3), transparent 50%), #101c33",
} as const;

/**
 * Rich deep-navy typographic poster fallback displayed when an event has no
 * uploaded poster or documentation cover image yet.
 */
export function EventPosterFallback({
  title,
  eventDate,
  audienceType,
  location,
  variant = "spotlight",
  className,
}: EventPosterFallbackProps) {
  const day = formatDayNumber(eventDate);
  const month = formatMonthShortUpper(eventDate);

  if (variant === "thumbnail") {
    return (
      <div
        style={POSTER_SURFACE_STYLE}
        className={cn(
          "relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-2 text-center text-white select-none",
          className,
        )}
        aria-hidden="true"
      >
        <Image
          src="/assets/logo-emblem.webp"
          alt=""
          width={24}
          height={24}
          className="h-5 w-5 object-contain opacity-90"
        />
        <span className="mt-1 font-display text-[10px] font-bold tracking-[0.14em] text-[#b7e4f2] tabular-nums">
          {day} {month}
        </span>
      </div>
    );
  }

  if (variant === "archive") {
    return (
      <div
        style={POSTER_SURFACE_STYLE}
        className={cn(
          "relative flex h-full w-full flex-col justify-between overflow-hidden p-5 text-white select-none sm:p-6",
          className,
        )}
        aria-hidden="true"
      >
        <div className="flex items-center gap-2">
          <Image
            src="/assets/logo-emblem.webp"
            alt=""
            width={24}
            height={24}
            className="h-6 w-6 object-contain"
          />
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#b7e4f2]">
            BDCA Archive
          </span>
        </div>

        <div className="my-auto py-2">
          <p className="font-display text-3xl font-extrabold tracking-[-0.04em] text-white/15 tabular-nums sm:text-4xl">
            {formatMonthYear(eventDate).toUpperCase()}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={POSTER_SURFACE_STYLE}
      className={cn(
        "relative flex h-full w-full flex-col justify-between overflow-hidden p-5 text-white sm:p-7",
        className,
      )}
    >
      {/* Top Brand & Audience Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <Image
            src="/assets/logo-emblem.webp"
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 object-contain"
          />
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#dce9fc]">
            BDCA Events
          </span>
        </div>
        <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#e1f6fc]">
          {getAudienceLabel(audienceType)}
        </span>
      </div>

      {/* Center Date Block & Poster Title */}
      <div className="my-auto space-y-3.5 py-4 sm:space-y-4 sm:py-6">
        <div className="inline-flex items-baseline gap-2 rounded-lg border border-white/15 bg-white/8 px-3.5 py-2 tabular-nums">
          <span className="font-display text-3xl font-extrabold leading-none tracking-[-0.04em] text-white sm:text-4xl">
            {day}
          </span>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#9ad9f0]">
            {month}
          </span>
        </div>

        <p
          className={cn(
            "font-display font-extrabold tracking-[-0.03em] text-white [text-wrap:balance]",
            variant === "detail"
              ? "text-2xl leading-tight sm:text-3xl"
              : "text-xl leading-snug sm:text-2xl",
          )}
        >
          {title}
        </p>
      </div>

      {/* Bottom Accent Rule & Location */}
      <div className="space-y-2 border-t border-white/15 pt-4">
        {location ? (
          <p className="truncate text-xs font-medium text-[#dce9fc]">
            {location}
          </p>
        ) : null}
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9ad9f0]">
          Bina Darma Cyber Army · Palembang
        </p>
      </div>
    </div>
  );
}
