import { type NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { listAuditLogs } from "@/lib/services/audit";
import { auditLogQuerySchema } from "@/lib/validators/admin";

export async function GET(request: NextRequest) {
  try {
    await requireSuperAdmin(request.headers);

    const searchParams = request.nextUrl.searchParams;
    const parsed = auditLogQuerySchema.safeParse({
      action: searchParams.get("action") ?? undefined,
      entityType: searchParams.get("entityType") ?? undefined,
      actorId: searchParams.get("actorId") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Parameter filter audit log tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const result = await listAuditLogs(parsed.data);
    return NextResponse.json({ data: result });
  } catch (error) {
    return handleApiError(error);
  }
}
