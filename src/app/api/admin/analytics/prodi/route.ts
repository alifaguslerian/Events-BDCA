import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { getCachedProdiAnalytics } from "@/lib/cache";
import { ValidationError } from "@/lib/errors";
import { handleApiError, isValidUuid } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    await requireStaff(request.headers);

    const rawEventId = request.nextUrl.searchParams.get("eventId")?.trim();
    const eventId = rawEventId && rawEventId !== "all" ? rawEventId : null;

    if (eventId && !isValidUuid(eventId)) {
      throw new ValidationError("Parameter eventId tidak valid.");
    }

    const data = await getCachedProdiAnalytics(eventId);
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}
