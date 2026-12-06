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
  cancelEventRegistration,
  getAdminEventById,
  listEventRegistrants,
} from "@/lib/services/events";
import { buildEventRegistrantsCsv } from "@/lib/services/export";
import { createCsvResponse } from "@/lib/utils/csv";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireStaff(request.headers, { disableCookieCache: true });
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }

    const event = await getAdminEventById(id);
    if (!event) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const format = request.nextUrl.searchParams.get("format");

    const registrants = await listEventRegistrants(id, { search });

    if (format === "csv") {
      const csv = buildEventRegistrantsCsv(event, registrants);
      return createCsvResponse(csv, `pendaftar-${event.slug}.csv`);
    }

    return NextResponse.json({
      data: registrants,
      meta: { total: registrants.length },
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
    const registrationId = request.nextUrl.searchParams.get("registrationId");

    if (!isValidUuid(id)) {
      throw new ValidationError("ID event tidak valid.");
    }
    if (!registrationId || !isValidUuid(registrationId)) {
      throw new ValidationError("ID pendaftaran tidak valid.");
    }

    const result = await cancelEventRegistration({
      eventId: id,
      registrationId,
      actorId: staff.user.id,
    });

    revalidateEventPaths([result.eventSlug]);
    revalidatePath(`/admin/events/${id}`);

    return NextResponse.json({
      message: "Pendaftaran peserta berhasil dibatalkan.",
      data: result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
