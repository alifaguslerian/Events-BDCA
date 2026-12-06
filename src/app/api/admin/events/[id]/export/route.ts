import { type NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { handleApiError, isValidUuid } from "@/lib/http";
import {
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
    const registrants = await listEventRegistrants(id, { search });
    const csv = buildEventRegistrantsCsv(event, registrants);

    return createCsvResponse(csv, `pendaftar-${event.slug}.csv`);
  } catch (error) {
    return handleApiError(error);
  }
}
