import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { handleApiError } from "@/lib/http";
import { updateAdminUser } from "@/lib/services/users";
import { updateAdminUserSchema } from "@/lib/validators/admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const superAdmin = await requireSuperAdmin(request.headers);
    const { id } = await context.params;

    if (!id || id.trim().length === 0 || id.length > 100) {
      throw new ValidationError("ID akun tidak valid.");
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

    const parsed = updateAdminUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Data pembaruan akun tidak valid.",
            fields: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const result = await updateAdminUser({
      targetUserId: id.trim(),
      actorId: superAdmin.user.id,
      input: parsed.data,
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return NextResponse.json({
      message: result.sessionsRevoked
        ? "Akun berhasil diperbarui dan seluruh sesi aktifnya telah diputus."
        : "Akun berhasil diperbarui.",
      data: result.user,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
