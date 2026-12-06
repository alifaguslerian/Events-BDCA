import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handleApiError, revalidateEventPaths } from "@/lib/http";
import { createAdminEvent, listAdminEvents } from "@/lib/services/events";
import { createEventSchema } from "@/lib/validators/event";

export async function GET(request: NextRequest) {
  try {
    await requireStaff(request.headers);
    const data = await listAdminEvents();
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const staff = await requireStaff(request.headers, {
      disableCookieCache: true,
    });

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Format body JSON tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const parsed = createEventSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Data event tidak valid.",
            fields: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const created = await createAdminEvent({
      actorId: staff.user.id,
      input: parsed.data,
    });

    revalidateEventPaths([created.slug]);

    return NextResponse.json(
      {
        message: "Event berhasil dibuat.",
        data: created,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
