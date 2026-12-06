import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import {
  handleApiError,
  isValidUuid,
  revalidateEventPaths,
} from "@/lib/http";
import { deleteEventDocumentation } from "@/lib/services/documentation";

interface RouteContext {
  params: Promise<{ id: string; docId: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const staff = await requireStaff(request.headers, {
      disableCookieCache: true,
    });
    const { id, docId } = await context.params;
    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }
    if (!isValidUuid(docId)) {
      throw new ValidationError("ID dokumentasi tidak valid.");
    }

    const result = await deleteEventDocumentation({
      eventId: id,
      docId,
      actorId: staff.user.id,
    });

    revalidateEventPaths([result.eventSlug]);
    revalidatePath(`/admin/events/${id}`);
    revalidatePath(`/admin/events/${id}/documentation`);

    return NextResponse.json({
      message: "Foto dokumentasi berhasil dihapus.",
      data: result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
