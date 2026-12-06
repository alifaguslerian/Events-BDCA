import { type NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { generateSignedUploadParams } from "@/lib/cloudinary";
import { ValidationError } from "@/lib/errors";
import { handleApiError } from "@/lib/http";
import {
  ALLOWED_MEDIA_FORMATS,
  MEDIA_MAX_BYTES,
  signUploadRequestSchema,
} from "@/lib/validators/media";

const ALLOWED_FORMAT_SET = new Set<string>(ALLOWED_MEDIA_FORMATS);

export async function POST(request: NextRequest) {
  try {
    await requireStaff(request.headers, { disableCookieCache: true });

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

    const parsed = signUploadRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Parameter upload tidak valid.",
          },
        },
        { status: 400 },
      );
    }

    const { kind, fileSize, format } = parsed.data;

    if (fileSize !== undefined && fileSize > MEDIA_MAX_BYTES[kind]) {
      const maxMb = Math.round(MEDIA_MAX_BYTES[kind] / (1024 * 1024));
      throw new ValidationError(
        `Ukuran file melebihi batas maksimal ${maxMb} MB.`,
      );
    }

    if (format !== undefined && !ALLOWED_FORMAT_SET.has(format)) {
      throw new ValidationError(
        "Format gambar tidak didukung. Gunakan file JPG, PNG, atau WebP.",
      );
    }

    const signed = generateSignedUploadParams(kind);

    return NextResponse.json({ data: signed });
  } catch (error) {
    return handleApiError(error);
  }
}
