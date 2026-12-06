import { after, type NextRequest, NextResponse } from "next/server";
import { AppError, RateLimitError } from "@/lib/errors";
import { revalidateEventPaths } from "@/lib/http";
import {
  cleanupExpiredRateLimits,
  enforceRegistrationRateLimit,
  extractClientIp,
} from "@/lib/services/rate-limit";
import { registerParticipantToEvent } from "@/lib/services/registration";
import { registrationPayloadSchema } from "@/lib/validators/registration";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const trimmedSlug = slug.trim();
    if (!trimmedSlug || trimmedSlug.length > 255) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Slug event tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const clientIp = extractClientIp(request.headers);
    await enforceRegistrationRateLimit({
      ip: clientIp,
      eventScope: trimmedSlug,
    });

    // Run expired rate-limit row cleanup post-response in Next.js 16 serverless runtime.
    if (Math.random() < 0.05) {
      after(async () => {
        try {
          await cleanupExpiredRateLimits();
        } catch {
          // Non-critical housekeeping; never fail user requests.
        }
      });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Format data pendaftaran (JSON) tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const parsed = registrationPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Data pendaftaran tidak valid.",
            fields: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const result = await registerParticipantToEvent({
      eventSlug: trimmedSlug,
      input: parsed.data,
    });

    revalidateEventPaths([result.eventSlug]);

    return NextResponse.json(
      {
        message: "Pendaftaran berhasil.",
        data: result,
      },
      { status: 201 },
    );
  } catch (error) {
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

    // Never leak raw PostgreSQL, Drizzle, or internal error messages to clients.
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
}
