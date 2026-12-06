import { v2 as cloudinary } from "cloudinary";
import { AppError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env";
import { writeAuditLog } from "@/lib/services/audit";
import type { AppDatabase } from "@/lib/services/rate-limit";
import {
  ALLOWED_MEDIA_FORMATS,
  CLOUDINARY_FOLDERS,
  MEDIA_MAX_BYTES,
  type MediaUploadKind,
} from "@/lib/validators/media";

export interface CloudinaryServerConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface SignedUploadResponse {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
  allowedFormats: string;
  maxFileSizeBytes: number;
  uploadUrl: string;
}

export type CloudinaryDeliveryPreset =
  | "thumbnail"
  | "poster"
  | "gallery"
  | "og";

const DELIVERY_TRANSFORMS: Record<CloudinaryDeliveryPreset, string> = {
  thumbnail: "f_auto,q_auto,w_600,c_limit",
  poster: "f_auto,q_auto,w_1200,c_limit",
  gallery: "f_auto,q_auto,w_1200,c_limit",
  og: "f_jpg,q_auto,w_1200,h_630,c_fill",
};

/**
 * Reads and validates server-only Cloudinary credentials.
 * Never expose CLOUDINARY_API_SECRET to client bundles.
 */
export function getCloudinaryConfig(): CloudinaryServerConfig {
  const env = getServerEnv();
  const cloudName =
    env.CLOUDINARY_CLOUD_NAME?.trim() ||
    env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      "Konfigurasi Cloudinary belum lengkap di server. Hubungi administrator.",
      503,
      "CLOUDINARY_NOT_CONFIGURED",
    );
  }

  return { cloudName, apiKey, apiSecret };
}

/**
 * Generates short-lived server-side upload signature for direct browser-to-Cloudinary
 * uploads locked strictly to the allowed folder prefix and image formats.
 */
export function generateSignedUploadParams(
  kind: MediaUploadKind,
  configOverride?: CloudinaryServerConfig,
): SignedUploadResponse {
  const cfg = configOverride ?? getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = CLOUDINARY_FOLDERS[kind];
  const allowedFormats = ALLOWED_MEDIA_FORMATS.join(",");

  const paramsToSign = {
    allowed_formats: allowedFormats,
    folder,
    timestamp,
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    cfg.apiSecret,
  );

  return {
    signature,
    timestamp,
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    folder,
    allowedFormats,
    maxFileSizeBytes: MEDIA_MAX_BYTES[kind],
    uploadUrl: `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`,
  };
}

/**
 * Transforms a stored original Cloudinary URL into an optimized delivery URL
 * (`f_auto,q_auto` + responsive width limit, or JPEG 1200x630 for Open Graph).
 * Non-Cloudinary URLs are returned unchanged.
 */
export function buildCloudinaryDeliveryUrl(
  imageUrl: string,
  preset: CloudinaryDeliveryPreset = "poster",
): string {
  const trimmed = imageUrl.trim();
  if (!trimmed.includes("res.cloudinary.com") || !trimmed.includes("/upload/")) {
    return trimmed;
  }

  const transform = DELIVERY_TRANSFORMS[preset];
  // Avoid duplicating transformations if already present.
  if (trimmed.includes(`/upload/${transform}/`)) {
    return trimmed;
  }

  return trimmed.replace("/upload/", `/upload/${transform}/`);
}

export interface DestroyCloudinaryAssetParams {
  publicId: string;
  actorId: string;
  entityType: string;
  entityId: string;
  db?: AppDatabase;
  destroyFn?: (
    publicId: string,
  ) => Promise<{ result?: string } | Record<string, unknown>>;
}

/**
 * Best-effort server-side Cloudinary deletion. Never throws an unhandled error
 * or corrupts completed DB transactions; logs `MEDIA_CLEANUP_FAILED` to
 * `audit_logs` on any failure for manual follow-up.
 */
export async function destroyCloudinaryAsset(
  params: DestroyCloudinaryAssetParams,
): Promise<boolean> {
  const publicId = params.publicId.trim();
  if (!publicId) {
    return false;
  }

  try {
    let result: { result?: string } | Record<string, unknown>;

    if (params.destroyFn) {
      result = await params.destroyFn(publicId);
    } else {
      const cfg = getCloudinaryConfig();
      cloudinary.config({
        cloud_name: cfg.cloudName,
        api_key: cfg.apiKey,
        api_secret: cfg.apiSecret,
        secure: true,
      });
      result = await cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
      });
    }

    const status = typeof result?.result === "string" ? result.result : "";
    if (status === "ok" || status === "not found") {
      return true;
    }

    await writeAuditLog(
      {
        actorId: params.actorId,
        action: "MEDIA_CLEANUP_FAILED",
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: {
          publicId,
          reason: status || "Unexpected Cloudinary destroy response",
        },
      },
      params.db,
    );
    return false;
  } catch (error) {
    const reason =
      error instanceof Error ? error.message.slice(0, 200) : "Unknown error";

    try {
      await writeAuditLog(
        {
          actorId: params.actorId,
          action: "MEDIA_CLEANUP_FAILED",
          entityType: params.entityType,
          entityId: params.entityId,
          metadata: {
            publicId,
            reason,
          },
        },
        params.db,
      );
    } catch {
      // Never crash caller on fallback audit failure.
    }

    return false;
  }
}
