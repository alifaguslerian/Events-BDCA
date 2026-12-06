import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { invalidateAdminCacheTags } from "@/lib/cache";
import { ValidationError } from "@/lib/errors";
import { handleApiError, isValidUuid } from "@/lib/http";
import { correctParticipantIdentity } from "@/lib/services/participants";
import { correctParticipantSchema } from "@/lib/validators/admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const superAdmin = await requireSuperAdmin(request.headers);
    const { id } = await context.params;

    if (!isValidUuid(id)) {
      throw new ValidationError("ID peserta tidak valid.");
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

    const parsed = correctParticipantSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Data koreksi peserta tidak valid.",
            fields: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const updated = await correctParticipantIdentity({
      participantId: id,
      actorId: superAdmin.user.id,
      input: parsed.data,
    });

    invalidateAdminCacheTags();
    revalidatePath("/admin");
    revalidatePath("/admin/participants");
    revalidatePath("/admin/events");
    revalidatePath("/admin/audit-logs");

    return NextResponse.json({
      message: "Identitas peserta berhasil dikoreksi dan dicatat di Audit Log.",
      data: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
