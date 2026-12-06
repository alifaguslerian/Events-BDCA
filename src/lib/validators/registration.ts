import { z } from "zod";
import type {
  AudienceType,
  CustomAnswerSnapshot,
  CustomFieldDefinition,
} from "@/db/schema";
import { ValidationError } from "@/lib/errors";

export const UBD_INSTITUTION_NAME = "Universitas Bina Darma";

const CANONICAL_WA_REGEX = /^628\d{7,12}$/;

export interface RawParticipantInput {
  fullName: string;
  whatsapp: string;
  email?: string | null;
  nim?: string | null;
  institution?: string | null;
  prodi?: string | null;
}

export interface NormalizedParticipantInput {
  fullName: string;
  whatsapp: string;
  email: string;
  nim: string | null;
  institution: string | null;
  prodi: string | null;
}

export const customAnswerSnapshotSchema = z.object({
  fieldId: z.string().trim().min(1, "ID pertanyaan tidak valid.").max(100),
  label: z.string().trim().min(1, "Label pertanyaan tidak valid.").max(255),
  value: z
    .string()
    .trim()
    .max(2000, "Jawaban maksimal 2000 karakter."),
});

export const registrationPayloadSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(255, "Nama lengkap maksimal 255 karakter."),
  whatsapp: z
    .string()
    .trim()
    .min(1, "Nomor WhatsApp wajib diisi.")
    .max(30, "Nomor WhatsApp terlalu panjang."),
  email: z
    .string()
    .trim()
    .max(255, "Alamat email maksimal 255 karakter.")
    .refine(
      (value) => value === "" || z.string().email().safeParse(value).success,
      "Format alamat email tidak valid.",
    )
    .optional()
    .default(""),
  nim: z.string().max(30, "NIM maksimal 30 karakter.").nullable().optional(),
  institution: z
    .string()
    .max(255, "Nama instansi maksimal 255 karakter.")
    .nullable()
    .optional(),
  prodi: z
    .string()
    .max(150, "Nama program studi maksimal 150 karakter.")
    .nullable()
    .optional(),
  customAnswers: z
    .array(customAnswerSnapshotSchema)
    .max(50, "Terlalu banyak jawaban tambahan.")
    .optional()
    .default([]),
});

export type RegistrationPayload = z.infer<typeof registrationPayloadSchema>;

function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value == null) {
    return null;
  }
  const collapsed = collapseSpaces(value);
  return collapsed.length > 0 ? collapsed : null;
}

/**
 * Normalizes WhatsApp numbers into canonical 628... format (10-15 digits).
 * Accepts formats like 0812-3456-7890, +62 812 3456 7890, and 6281234567890.
 */
export function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const canonical = digits.startsWith("08") ? `62${digits.slice(1)}` : digits;

  if (!CANONICAL_WA_REGEX.test(canonical)) {
    throw new ValidationError(
      "Nomor WhatsApp tidak valid. Gunakan format 08... atau 628... (10–15 digit).",
    );
  }

  return canonical;
}

/**
 * Normalizes NIM: trim, uppercase, strip non-alphanumeric, empty -> null.
 */
export function normalizeNim(raw: string | null | undefined): string | null {
  if (raw == null) {
    return null;
  }
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Mandatory input normalization pipeline executed before every DB lookup/write.
 */
export function normalizeParticipantInput(
  input: RawParticipantInput,
): NormalizedParticipantInput {
  const fullName = collapseSpaces(input.fullName);
  if (fullName.length < 2) {
    throw new ValidationError("Nama lengkap minimal 2 karakter.");
  }

  const email = (input.email ?? "").trim().toLowerCase();
  if (email.length > 0) {
    const emailCheck = z.string().email().safeParse(email);
    if (!emailCheck.success) {
      throw new ValidationError("Format alamat email tidak valid.");
    }
  }

  const whatsapp = normalizeWhatsapp(input.whatsapp);
  const nim = normalizeNim(input.nim);
  const institution = normalizeOptionalText(input.institution);
  const prodi = normalizeOptionalText(input.prodi);

  return {
    fullName,
    whatsapp,
    email,
    nim,
    institution,
    prodi,
  };
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export interface ValidatedEventRegistrationData {
  participant: NormalizedParticipantInput;
  customAnswers: CustomAnswerSnapshot[];
}

/**
 * Enforces audience-specific core field rules (CAMPUS_ONLY vs PUBLIC) and
 * builds an authoritative custom_answers snapshot array matching event.customFields.
 */
export function validateRegistrationForEvent(
  normalized: NormalizedParticipantInput,
  submittedCustomAnswers: readonly CustomAnswerSnapshot[],
  eventConfig: {
    audienceType: AudienceType;
    customFields: readonly CustomFieldDefinition[];
  },
): ValidatedEventRegistrationData {
  let participant: NormalizedParticipantInput;

  if (eventConfig.audienceType === "CAMPUS_ONLY") {
    if (!normalized.nim) {
      throw new ValidationError(
        "NIM wajib diisi untuk event khusus mahasiswa Universitas Bina Darma.",
      );
    }
    if (normalized.nim.length < 4 || normalized.nim.length > 30) {
      throw new ValidationError("NIM harus terdiri dari 4–30 karakter.");
    }
    if (!normalized.prodi) {
      throw new ValidationError(
        "Program studi wajib diisi untuk event khusus mahasiswa Universitas Bina Darma.",
      );
    }

    participant = {
      ...normalized,
      institution: UBD_INSTITUTION_NAME,
    };
  } else {
    if (!normalized.institution) {
      throw new ValidationError("Instansi atau asal wajib diisi.");
    }

    participant = {
      ...normalized,
      nim: null,
    };
  }

  const answersByFieldId = new Map<string, string>();
  for (const answer of submittedCustomAnswers) {
    answersByFieldId.set(answer.fieldId, answer.value.trim());
  }

  const customAnswers: CustomAnswerSnapshot[] = [];
  for (const field of eventConfig.customFields) {
    const rawValue = answersByFieldId.get(field.id) ?? "";

    if (field.required && rawValue.length === 0) {
      throw new ValidationError(`Kolom "${field.label}" wajib diisi.`);
    }

    if (rawValue.length > 0) {
      if (
        field.type === "select" &&
        Array.isArray(field.options) &&
        field.options.length > 0 &&
        !field.options.includes(rawValue)
      ) {
        throw new ValidationError(
          `Pilihan pada kolom "${field.label}" tidak valid.`,
        );
      }

      if (field.type === "url" && !isValidHttpUrl(rawValue)) {
        throw new ValidationError(
          `Kolom "${field.label}" harus berupa tautan URL yang valid (http:// atau https://).`,
        );
      }
    }

    customAnswers.push({
      fieldId: field.id,
      label: field.label,
      value: rawValue,
    });
  }

  return {
    participant,
    customAnswers,
  };
}
