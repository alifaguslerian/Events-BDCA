import { z } from "zod";
import { ValidationError } from "@/lib/errors";

export const CLOUDINARY_FOLDERS = {
  poster: "bdca-events/posters",
  documentation: "bdca-events/docs",
} as const;

export type MediaUploadKind = keyof typeof CLOUDINARY_FOLDERS;

export const ALLOWED_MEDIA_FORMATS = ["jpg", "jpeg", "png", "webp"] as const;
export const ALLOWED_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MEDIA_MAX_BYTES: Record<MediaUploadKind, number> = {
  poster: 5 * 1024 * 1024, // 5 MB
  documentation: 8 * 1024 * 1024, // 8 MB
};

const SAFE_PUBLIC_ID_REGEX = /^[a-zA-Z0-9/_-]+$/;
const ALLOWED_FORMAT_SET = new Set<string>(ALLOWED_MEDIA_FORMATS);

export const signUploadRequestSchema = z.object({
  kind: z.enum(["poster", "documentation"]),
  fileSize: z.number().int().positive().optional(),
  format: z.string().trim().toLowerCase().optional(),
});

export const documentationUploadItemSchema = z.object({
  imageUrl: z.string().trim().url("URL foto dokumentasi tidak valid."),
  imagePublicId: z
    .string()
    .trim()
    .min(1, "Public ID foto wajib diisi.")
    .max(255, "Public ID foto terlalu panjang."),
  caption: z
    .string()
    .trim()
    .max(255, "Caption maksimal 255 karakter.")
    .nullable()
    .optional(),
  format: z.string().trim().toLowerCase().optional(),
  bytes: z.number().int().positive().optional(),
});

export const saveDocumentationSchema = z.object({
  items: z
    .array(documentationUploadItemSchema)
    .min(1, "Minimal 1 foto dokumentasi wajib diunggah.")
    .max(30, "Maksimal 30 foto dalam satu kali simpan."),
});

export const updateDocumentationSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid("ID dokumentasi tidak valid."),
        caption: z
          .string()
          .trim()
          .max(255, "Caption maksimal 255 karakter.")
          .nullable()
          .optional(),
        sortOrder: z
          .number()
          .int("Urutan harus bilangan bulat.")
          .min(0, "Urutan minimal 0."),
      }),
    )
    .min(1, "Tidak ada data dokumentasi yang diperbarui.")
    .max(100),
});

export interface ValidateCloudinaryAssetParams {
  secureUrl: string;
  publicId: string;
  kind: MediaUploadKind;
  cloudName: string;
  format?: string;
  bytes?: number;
}

/**
 * Strictly validates client-submitted Cloudinary metadata before persisting to DB:
 * - URL must be HTTPS on res.cloudinary.com/<cloudName>/image/upload/...
 * - public_id must start with the allowed folder prefix without path traversal
 * - format must be jpg/jpeg/png/webp and bytes within the configured limit
 */
export function validateCloudinaryAsset(
  params: ValidateCloudinaryAssetParams,
): { secureUrl: string; publicId: string } {
  const { kind, cloudName } = params;
  const secureUrl = params.secureUrl.trim();
  const publicId = params.publicId.trim();
  const allowedFolder = CLOUDINARY_FOLDERS[kind];

  if (!cloudName || cloudName.trim().length === 0) {
    throw new ValidationError("Konfigurasi Cloudinary cloud name belum tersedia.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(secureUrl);
  } catch {
    throw new ValidationError("URL media tidak valid.");
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "res.cloudinary.com" ||
    parsedUrl.port !== "" ||
    parsedUrl.username !== "" ||
    parsedUrl.password !== "" ||
    parsedUrl.search !== "" ||
    parsedUrl.hash !== ""
  ) {
    throw new ValidationError(
      "URL media harus berasal dari host resmi Cloudinary (res.cloudinary.com) tanpa parameter tambahan.",
    );
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    throw new ValidationError("Format path URL media tidak valid.");
  }

  if (decodedPathname.includes("..") || decodedPathname.includes("\\")) {
    throw new ValidationError("Path URL media tidak valid.");
  }

  const expectedPathPrefix = `/${cloudName}/image/upload/`;
  if (!decodedPathname.startsWith(expectedPathPrefix)) {
    throw new ValidationError(
      "URL media tidak sesuai dengan akun Cloudinary proyek ini.",
    );
  }

  if (
    publicId.includes("..") ||
    publicId.includes("\\") ||
    publicId.startsWith("/") ||
    !SAFE_PUBLIC_ID_REGEX.test(publicId)
  ) {
    throw new ValidationError("Format public_id media tidak valid.");
  }

  if (!publicId.startsWith(`${allowedFolder}/`)) {
    throw new ValidationError(
      `Folder media tidak diizinkan. Asset harus berada di dalam folder ${allowedFolder}/.`,
    );
  }

  // Extract the exact asset path after /<cloudName>/image/upload/ and strip at
  // most one optional Cloudinary version segment (v1234567890/). This blocks
  // arbitrary transformation injection (e.g. l_fetch:...) and prefix collisions.
  const uploadSuffix = decodedPathname.slice(expectedPathPrefix.length);
  const assetPath = uploadSuffix.replace(/^v\d+\//, "");

  // Validate format from explicit metadata and/or URL extension.
  const urlExtMatch = assetPath.match(/\.([a-zA-Z0-9]+)$/);
  const urlExt = urlExtMatch?.[1]?.toLowerCase();
  const expectedAssetPath = urlExt ? `${publicId}.${urlExt}` : publicId;

  if (assetPath !== expectedAssetPath) {
    throw new ValidationError(
      "URL media tidak cocok dengan public_id yang dikirim.",
    );
  }

  const normalizedFormat = params.format?.trim().toLowerCase() || urlExt;

  if (!normalizedFormat || !ALLOWED_FORMAT_SET.has(normalizedFormat)) {
    throw new ValidationError(
      "Format gambar tidak didukung. Gunakan file JPG, PNG, atau WebP.",
    );
  }

  if (urlExt && !ALLOWED_FORMAT_SET.has(urlExt)) {
    throw new ValidationError(
      "Ekstensi file gambar tidak didukung. Gunakan JPG, PNG, atau WebP.",
    );
  }

  if (
    params.bytes !== undefined &&
    params.bytes > MEDIA_MAX_BYTES[kind]
  ) {
    const maxMb = Math.round(MEDIA_MAX_BYTES[kind] / (1024 * 1024));
    throw new ValidationError(
      `Ukuran gambar melebihi batas maksimal ${maxMb} MB.`,
    );
  }

  return { secureUrl, publicId };
}
