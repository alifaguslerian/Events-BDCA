import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { createCommitteeUser, listAdminUsers } from "@/lib/services/users";
import { createCommitteeUserSchema } from "@/lib/validators/admin";

export async function GET(request: NextRequest) {
  try {
    await requireSuperAdmin(request.headers);
    const users = await listAdminUsers();
    return NextResponse.json({ data: users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const superAdmin = await requireSuperAdmin(request.headers);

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

    // Explicitly reject role escalation attempts even before Zod parsing.
    if (
      rawBody &&
      typeof rawBody === "object" &&
      "role" in rawBody &&
      (rawBody as Record<string, unknown>).role !== undefined
    ) {
      return NextResponse.json(
        {
          error: {
            code: "FORBIDDEN",
            message:
              "Penentuan atau promosi role tidak diizinkan. Akun baru selalu dibuat sebagai COMMITTEE.",
          },
        },
        { status: 403 },
      );
    }

    const parsed = createCommitteeUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Data akun panitia tidak valid.",
            fields: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const created = await createCommitteeUser({
      actorId: superAdmin.user.id,
      input: parsed.data,
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return NextResponse.json(
      {
        message: "Akun panitia berhasil dibuat.",
        data: created,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
