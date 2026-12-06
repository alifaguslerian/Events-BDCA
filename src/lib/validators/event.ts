import { z } from "zod";
import type { CustomFieldDefinition } from "@/db/schema";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FIELD_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function isValidOptionalHttpUrl(value: string | null | undefined): boolean {
  if (!value || value.trim() === "") {
    return true;
  }
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const customFieldDefinitionSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "ID kolom wajib diisi.")
      .max(60, "ID kolom maksimal 60 karakter.")
      .regex(FIELD_ID_REGEX, "ID kolom hanya boleh huruf, angka, _ atau -."),
    label: z
      .string()
      .trim()
      .min(1, "Label pertanyaan wajib diisi.")
      .max(255, "Label pertanyaan maksimal 255 karakter."),
    type: z.enum(["text", "textarea", "select", "url"]),
    required: z.boolean().default(false),
    options: z
      .array(z.string().trim().min(1).max(120))
      .max(30)
      .optional(),
  })
  .superRefine((field, ctx) => {
    if (field.type === "select") {
      if (!field.options || field.options.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "Field pilihan (select) wajib memiliki minimal 1 opsi.",
        });
      }
    }
  });

export const eventStatusSchema = z.enum([
  "DRAFT",
  "OPEN",
  "CLOSED",
  "COMPLETED",
  "CANCELLED",
]);

export const audienceTypeSchema = z.enum(["CAMPUS_ONLY", "PUBLIC"]);

export const createEventSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul event minimal 3 karakter.")
    .max(255, "Judul event maksimal 255 karakter."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(255, "Slug maksimal 255 karakter.")
    .refine(
      (val) => val === "" || SLUG_REGEX.test(val),
      "Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).",
    )
    .optional(),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi event minimal 10 karakter."),
  eventDate: z.coerce.date({
    message: "Tanggal dan waktu event tidak valid.",
  }),
  location: z
    .string()
    .trim()
    .min(2, "Lokasi event minimal 2 karakter.")
    .max(255, "Lokasi event maksimal 255 karakter."),
  audienceType: audienceTypeSchema,
  status: eventStatusSchema.default("DRAFT"),
  maxQuota: z
    .union([
      z.number().int("Kuota harus bilangan bulat.").positive("Kuota minimal 1."),
      z.null(),
    ])
    .optional()
    .default(null),
  customFields: z
    .array(customFieldDefinitionSchema)
    .max(30, "Maksimal 30 pertanyaan kustom per event.")
    .default([]),
  recapSummary: z.string().trim().nullable().optional(),
  materialUrl: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(
      isValidOptionalHttpUrl,
      "Link materi harus berupa URL http:// atau https:// yang valid.",
    ),
  posterUrl: z.string().trim().nullable().optional(),
  posterPublicId: z.string().trim().max(255).nullable().optional(),
  posterFormat: z.string().trim().toLowerCase().optional(),
  posterBytes: z.number().int().positive().optional(),
});

export const updateEventSchema = createEventSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Tidak ada perubahan yang dikirim.",
);

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

/**
 * Generates a clean URL-safe slug from an event title.
 */
export function slugifyEventTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

  return base || `event-${Date.now()}`;
}

export function normalizeCustomFields(
  fields: readonly CustomFieldDefinition[],
): CustomFieldDefinition[] {
  const seenIds = new Set<string>();
  return fields.map((field, index) => {
    const baseId =
      field.id.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || `field_${index + 1}`;
    let uniqueId = baseId;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${baseId}_${suffix}`;
      suffix += 1;
    }
    seenIds.add(uniqueId);

    return {
      id: uniqueId,
      label: field.label.trim(),
      type: field.type,
      required: Boolean(field.required),
      ...(field.type === "select"
        ? {
            options: (field.options ?? [])
              .map((opt) => opt.trim())
              .filter(Boolean),
          }
        : {}),
    };
  });
}
