import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import {
  handleApiError,
  isValidUuid,
  revalidateEventPaths,
} from "@/lib/http";
import {
  addEventDocumentations,
  listEventDocumentations,
  updateEventDocumentations,
} from "@/lib/services/documentation";
import {
  saveDocumentationSchema,
  updateDocumentationSchema,
} from "@/lib/validators/media";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireStaff(request.headers);
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }

    const docs = await listEventDocumentations(id);
    return NextResponse.json({ data: docs });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const staff = await requireStaff(request.headers, {
      disableCookieCache: true,
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }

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

    const parsed = saveDocumentationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Data foto dokumentasi tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const { eventSlug, created } = await addEventDocumentations({
      eventId: id,
      actorId: staff.user.id,
      items: parsed.data.items,
    });

    revalidateEventPaths([eventSlug]);
    revalidatePath(`/admin/events/${id}`);
    revalidatePath(`/admin/events/${id}/documentation`);

    return NextResponse.json(
      {
        message: `${created.length} foto dokumentasi berhasil disimpan.`,
        data: created,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const staff = await requireStaff(request.headers, {
      disableCookieCache: true,
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }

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

    const parsed = updateDocumentationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Data pembaruan dokumentasi tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const { eventSlug, updatedCount } = await updateEventDocumentations({
      eventId: id,
      actorId: staff.user.id,
      items: parsed.data.items,
    });

    revalidateEventPaths([eventSlug]);
    revalidatePath(`/admin/events/${id}`);
    revalidatePath(`/admin/events/${id}/documentation`);

    return NextResponse.json({
      message: "Urutan dan caption dokumentasi berhasil diperbarui.",
      data: { updatedCount },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
