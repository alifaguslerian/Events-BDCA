import type { AudienceType, EventStatus } from "@/db/schema";

const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

const DAY_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  timeZone: "Asia/Jakarta",
});

const MONTH_SHORT_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  timeZone: "Asia/Jakarta",
});

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const JAKARTA_YMD_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Jakarta",
});

export function formatEventDate(date: Date): string {
  return DATE_FORMATTER.format(date);
}

export function formatEventShortDate(date: Date): string {
  return SHORT_DATE_FORMATTER.format(date);
}

export function formatEventTimeWib(date: Date): string {
  return `${TIME_FORMATTER.format(date)} WIB`;
}

export function formatDateTimeWib(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${SHORT_DATE_FORMATTER.format(date)}, ${TIME_FORMATTER.format(date)} WIB`;
}

export function formatDayNumber(date: Date): string {
  return DAY_FORMATTER.format(date);
}

export function formatMonthShortUpper(date: Date): string {
  return MONTH_SHORT_FORMATTER.format(date).replace(/\.$/, "").toUpperCase();
}

export function formatMonthYear(date: Date): string {
  return MONTH_YEAR_FORMATTER.format(date);
}

/**
 * Computes a natural Indonesian countdown label relative to Jakarta calendar days.
 */
export function formatRelativeCountdown(
  eventDate: Date,
  now: Date = new Date(),
): string | null {
  const eventDay = Date.parse(`${JAKARTA_YMD_FORMATTER.format(eventDate)}T00:00:00Z`);
  const todayDay = Date.parse(`${JAKARTA_YMD_FORMATTER.format(now)}T00:00:00Z`);
  const diffDays = Math.round((eventDay - todayDay) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) {
    return null;
  }
  if (diffDays === 0) {
    return "Hari ini";
  }
  if (diffDays === 1) {
    return "Besok";
  }
  return `${diffDays} hari lagi`;
}

export function getQuotaPercentage(
  registeredCount: number,
  maxQuota: number | null,
): number {
  if (maxQuota === null || maxQuota <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((registeredCount / maxQuota) * 100)));
}

export function formatQuotaLabel(
  registeredCount: number,
  maxQuota: number | null,
): string {
  if (maxQuota === null) {
    return `${registeredCount} Peserta Terdaftar`;
  }
  const remaining = Math.max(0, maxQuota - registeredCount);
  if (remaining === 0) {
    return `Penuh (${registeredCount} / ${maxQuota})`;
  }
  return `${registeredCount} / ${maxQuota} Peserta · Sisa ${remaining}`;
}

export function formatQuotaCompact(
  registeredCount: number,
  maxQuota: number | null,
): string {
  if (maxQuota === null) {
    return `${registeredCount} Peserta`;
  }
  return `${registeredCount} / ${maxQuota} Peserta`;
}

export type DisplayEventStatus = EventStatus | "UPCOMING";

export function getDisplayEventStatus(status: EventStatus): DisplayEventStatus {
  if (status === "DRAFT") {
    return "UPCOMING";
  }
  return status;
}

export function getAudienceLabel(audienceType: AudienceType): string {
  return audienceType === "CAMPUS_ONLY"
    ? "Khusus Mahasiswa UBD"
    : "Terbuka untuk Umum";
}

export function getAppBaseUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "https://events.bidarcyberarmy.org";
  return configured.replace(/\/+$/, "");
}

/**
 * Returns an absolute crawler-friendly Open Graph image URL (JPEG/PNG).
 * Rewrites Cloudinary URLs to f_jpg,q_auto,w_1200,h_630,c_fill for WhatsApp/IG previews.
 */
export function resolveOpenGraphImageUrl(posterUrl: string | null): string {
  if (posterUrl) {
    const trimmed = posterUrl.trim();
    if (trimmed.includes("res.cloudinary.com") && trimmed.includes("/upload/")) {
      return trimmed.replace(
        "/upload/",
        "/upload/f_jpg,q_auto,w_1200,h_630,c_fill/",
      );
    }
    if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
      return trimmed;
    }
  }

  return `${getAppBaseUrl()}/assets/bdca-emblem-96.webp`;
}

/**
 * Applies Cloudinary responsive f_auto,q_auto delivery transformations for on-page images.
 */
export function resolveResponsiveImageUrl(
  imageUrl: string,
  width: 600 | 1200 = 1200,
): string {
  if (imageUrl.includes("res.cloudinary.com") && imageUrl.includes("/upload/")) {
    return imageUrl.replace(
      "/upload/",
      `/upload/f_auto,q_auto,w_${width},c_limit/`,
    );
  }
  return imageUrl;
}

export function truncateDescription(text: string, maxLength = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}
