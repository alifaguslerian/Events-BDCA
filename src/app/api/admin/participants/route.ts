import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { handleApiError, isValidUuid } from "@/lib/http";
import {
  getRetentionParticipants,
  parseRetentionSegments,
} from "@/lib/services/retention";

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

    return NextResponse.json({ data: result });
  } catch (error) {
    return handleApiError(error);
  }
}
