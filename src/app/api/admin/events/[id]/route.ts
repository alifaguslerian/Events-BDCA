import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  handleApiError,
  isValidUuid,
  revalidateEventPaths,
} from "@/lib/http";
import {
  deleteAdminEvent,
  getAdminEventById,
  updateAdminEvent,
} from "@/lib/services/events";
import { updateEventSchema } from "@/lib/validators/event";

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

    const event = await getAdminEventById(id);
    if (!event) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    return NextResponse.json({ data: event });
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

    const parsed = updateEventSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Data pembaruan event tidak valid.",
            fields: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const { updated, previousSlug } = await updateAdminEvent({
      eventId: id,
      actorId: staff.user.id,
      input: parsed.data,
    });

    revalidateEventPaths([previousSlug, updated.slug]);
    revalidatePath(`/admin/events/${updated.id}`);
    revalidatePath(`/admin/events/${updated.id}/documentation`);

    return NextResponse.json({
      message: "Event berhasil diperbarui.",
      data: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const staff = await requireStaff(request.headers, {
      disableCookieCache: true,
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }

    const deleted = await deleteAdminEvent({
      eventId: id,
      actorId: staff.user.id,
    });

    revalidateEventPaths([deleted.slug]);

    return NextResponse.json({
      message: "Event berhasil dihapus.",
      data: deleted,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
