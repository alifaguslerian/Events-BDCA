import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { DELETE as deleteDocRoute } from "@/app/api/admin/events/[id]/documentation/[docId]/route";
import {
  GET as listDocsRoute,
  PATCH as updateDocsRoute,
  POST as addDocsRoute,
} from "@/app/api/admin/events/[id]/documentation/route";
import { POST as signUploadRoute } from "@/app/api/admin/upload/sign/route";
import {
  buildCloudinaryDeliveryUrl,
  destroyCloudinaryAsset,
  generateSignedUploadParams,
} from "@/lib/cloudinary";
import { ValidationError } from "@/lib/errors";
import type { AppDatabase } from "@/lib/services/rate-limit";
import {
  CLOUDINARY_FOLDERS,
  MEDIA_MAX_BYTES,
  validateCloudinaryAsset,
} from "@/lib/validators/media";

const MOCK_CONFIG = {
  cloudName: "bdca-demo-cloud",
  apiKey: "1234567890",
  apiSecret: "super-secret-do-not-expose",
};

describe("Cloudinary upload signing & delivery URL helpers (unit)", () => {
  it("generates signed upload params locked to whitelisted folders without leaking apiSecret", () => {
    const posterSigned = generateSignedUploadParams("poster", MOCK_CONFIG);
    expect(posterSigned.folder).toBe(CLOUDINARY_FOLDERS.poster);
    expect(posterSigned.cloudName).toBe(MOCK_CONFIG.cloudName);
    expect(posterSigned.apiKey).toBe(MOCK_CONFIG.apiKey);
    expect(posterSigned.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(JSON.stringify(posterSigned)).not.toContain(MOCK_CONFIG.apiSecret);

    const docSigned = generateSignedUploadParams("documentation", MOCK_CONFIG);
    expect(docSigned.folder).toBe(CLOUDINARY_FOLDERS.documentation);
    expect(docSigned.maxFileSizeBytes).toBe(MEDIA_MAX_BYTES.documentation);
  });

  it("applies f_auto,q_auto transformations idempotently and preserves non-Cloudinary URLs", () => {
    const original =
      "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1700000000/bdca-events/posters/event1.jpg";

    const posterUrl = buildCloudinaryDeliveryUrl(original, "poster");
    expect(posterUrl).toContain("/upload/f_auto,q_auto,w_1200,c_limit/");
    // Idempotent check
    expect(buildCloudinaryDeliveryUrl(posterUrl, "poster")).toBe(posterUrl);

    const thumbUrl = buildCloudinaryDeliveryUrl(original, "thumbnail");
    expect(thumbUrl).toContain("/upload/f_auto,q_auto,w_600,c_limit/");

    const ogUrl = buildCloudinaryDeliveryUrl(original, "og");
    expect(ogUrl).toContain("/upload/f_jpg,q_auto,w_1200,h_630,c_fill/");

    expect(buildCloudinaryDeliveryUrl("/assets/logo-emblem.webp", "poster")).toBe(
      "/assets/logo-emblem.webp",
    );
  });
});

describe("Cloudinary server-side asset validation (unit)", () => {
  it("accepts valid Cloudinary URL, matching whitelisted folder public_id, and allowed format", () => {
    const valid = validateCloudinaryAsset({
      secureUrl:
        "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1700000000/bdca-events/posters/ss5_poster.webp",
      publicId: "bdca-events/posters/ss5_poster",
      kind: "poster",
      cloudName: "bdca-demo-cloud",
      format: "webp",
      bytes: 1_200_000,
    });

    expect(valid.publicId).toBe("bdca-events/posters/ss5_poster");
  });

  it("rejects foreign domains, wrong cloud name, wrong folder, path traversal, disallowed formats, and oversized files", () => {
    // Foreign host
    expect(() =>
      validateCloudinaryAsset({
        secureUrl: "https://evil.example.com/bdca-events/posters/a.jpg",
        publicId: "bdca-events/posters/a",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Wrong cloud name
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/other-cloud/image/upload/v1/bdca-events/posters/a.jpg",
        publicId: "bdca-events/posters/a",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Wrong folder prefix
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/docs/a.jpg",
        publicId: "bdca-events/docs/a",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Path traversal
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/posters/../secret.jpg",
        publicId: "bdca-events/posters/../secret",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Disallowed format (.svg)
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/posters/xss.svg",
        publicId: "bdca-events/posters/xss",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
        format: "svg",
      }),
    ).toThrow(ValidationError);

    // Exceeds poster 5 MB limit
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/posters/huge.png",
        publicId: "bdca-events/posters/huge",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
        format: "png",
        bytes: 6 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // Prefix collision / mismatched public_id
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/posters/abc_other.jpg",
        publicId: "bdca-events/posters/abc",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Percent-encoded path traversal in URL
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/posters/abc/%2e%2e/%2e%2e/other/x.jpg",
        publicId: "bdca-events/posters/abc",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Transformation injection in URL (e.g. l_fetch overlay)
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/l_fetch:aHR0cHM6Ly9ldmlsLmNvbS94LnBuZw==/v1/bdca-events/posters/abc.jpg",
        publicId: "bdca-events/posters/abc",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);

    // Malformed percent-encoding should throw ValidationError (not URIError)
    expect(() =>
      validateCloudinaryAsset({
        secureUrl:
          "https://res.cloudinary.com/bdca-demo-cloud/image/upload/v1/bdca-events/posters/%E0%A4%A.jpg",
        publicId: "bdca-events/posters/abc",
        kind: "poster",
        cloudName: "bdca-demo-cloud",
      }),
    ).toThrow(ValidationError);
  });
});

describe("destroyCloudinaryAsset() MEDIA_CLEANUP_FAILED fallback (unit)", () => {
  it("logs MEDIA_CLEANUP_FAILED to audit_logs without throwing when Cloudinary destroy fails", async () => {
    const insertedAuditRows: Array<Record<string, unknown>> = [];
    const mockDb = {
      insert: vi.fn(() => ({
        values: vi.fn(async (row: Record<string, unknown>) => {
          insertedAuditRows.push(row);
        }),
      })),
    } as unknown as AppDatabase;

    const ok = await destroyCloudinaryAsset({
      publicId: "bdca-events/docs/broken_photo",
      actorId: "admin_1",
      entityType: "event_documentation",
      entityId: "doc_1",
      db: mockDb,
      destroyFn: async () => {
        throw new Error("Cloudinary network timeout");
      },
    });

    expect(ok).toBe(false);
    expect(insertedAuditRows).toHaveLength(1);
    expect(insertedAuditRows[0]?.action).toBe("MEDIA_CLEANUP_FAILED");
    expect(
      (insertedAuditRows[0]?.metadata as Record<string, unknown>)?.publicId,
    ).toBe("bdca-events/docs/broken_photo");
  });
});

describe("Phase 5 upload & documentation endpoints requireStaff() enforcement", () => {
  it("rejects unauthenticated requests with HTTP 401 on upload sign and documentation CRUD", async () => {
    const eventId = crypto.randomUUID();
    const docId = crypto.randomUUID();

    const responses = await Promise.all([
      signUploadRoute(
        new NextRequest("http://localhost:3000/api/admin/upload/sign", {
          method: "POST",
          body: JSON.stringify({ kind: "poster" }),
        }),
      ),
      listDocsRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/events/${eventId}/documentation`,
        ),
        { params: Promise.resolve({ id: eventId }) },
      ),
      addDocsRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/events/${eventId}/documentation`,
          {
            method: "POST",
            body: JSON.stringify({ items: [] }),
          },
        ),
        { params: Promise.resolve({ id: eventId }) },
      ),
      updateDocsRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/events/${eventId}/documentation`,
          {
            method: "PATCH",
            body: JSON.stringify({ items: [] }),
          },
        ),
        { params: Promise.resolve({ id: eventId }) },
      ),
      deleteDocRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/events/${eventId}/documentation/${docId}`,
          { method: "DELETE" },
        ),
        { params: Promise.resolve({ id: eventId, docId }) },
      ),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });
});
