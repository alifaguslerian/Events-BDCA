import { type NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { handleApiError, isValidUuid } from "@/lib/http";
import { buildRetentionParticipantsCsv } from "@/lib/services/export";
import {
  getRetentionParticipants,
  parseRetentionSegments,
} from "@/lib/services/retention";
import { createCsvResponse } from "@/lib/utils/csv";

export async function GET(request: NextRequest) {
  try {
    await requireStaff(request.headers, { disableCookieCache: true });

    const sp = request.nextUrl.searchParams;
    const segments = parseRetentionSegments(sp.getAll("segment"));
    const rawEventId = sp.get("eventId")?.trim() || null;

    if (rawEventId && !isValidUuid(rawEventId)) {
      throw new ValidationError("Parameter eventId tidak valid.");
    }

    const search = sp.get("search")?.trim() || null;
    const prodi = sp.get("prodi")?.trim() || null;

    const result = await getRetentionParticipants({
      segments,
      referenceEventId: rawEventId,
      search,
      prodi,
    });

    const csv = buildRetentionParticipantsCsv(result.participants);
    const suffix =
      segments.length > 0 ? segments.join("-").toLowerCase() : "semua";

    return createCsvResponse(csv, `peserta-bdca-${suffix}.csv`);
  } catch (error) {
    return handleApiError(error);
  }
}
