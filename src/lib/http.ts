import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { invalidateAdminCacheTags } from "@/lib/cache";
import { AppError, RateLimitError } from "@/lib/errors";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Revalidates public and admin routes affected by event or registration changes.
 */
export function revalidateEventPaths(slugs: readonly (string | null | undefined)[]): void {
  invalidateAdminCacheTags();
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  revalidatePath("/admin/participants");

  const uniqueSlugs = new Set(
    slugs.map((s) => s?.trim()).filter((s): s is string => Boolean(s)),
  );
  for (const slug of uniqueSlugs) {
    revalidatePath(`/events/${slug}`);
  }
}

/**
 * Standardized safe API error mapper. Never exposes raw PostgreSQL, Drizzle,
 * or stack trace strings to HTTP clients.
 */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof RateLimitError) {
    const headers = new Headers();
    if (error.retryAfterSeconds !== undefined) {
      headers.set("Retry-After", String(error.retryAfterSeconds));
    }
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.statusCode, headers },
    );
  }

  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.statusCode },
    );
  }

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Terjadi kesalahan pada server. Silakan coba lagi nanti.",
      },
    },
    { status: 500 },
  );
}
