import { eq } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { participants } from "@/db/schema";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { writeAuditLog } from "@/lib/services/audit";
import type { AppDatabase } from "@/lib/services/rate-limit";
import type { CorrectParticipantInput } from "@/lib/validators/admin";
import { normalizeParticipantInput } from "@/lib/validators/registration";

export interface CorrectedParticipantResult {
  id: string;
  nim: string | null;
  whatsapp: string;
  fullName: string;
  email: string;
  institution: string | null;
  prodi: string | null;
  updatedAt: Date;
}

function extractPgErrorInfo(error: unknown): {
  code?: string;
  constraint?: string;
} {
  if (!error || typeof error !== "object") {
    return {};
  }
  const direct = error as {
    code?: string;
    constraint?: string;
    constraint_name?: string;
    cause?: unknown;
  };
  if (direct.code) {
    return {
      code: direct.code,
      constraint: direct.constraint ?? direct.constraint_name,
    };
  }
  if (direct.cause && typeof direct.cause === "object") {
    return extractPgErrorInfo(direct.cause);
  }
  return {};
}

/**
 * Super Admin manual correction of master participant identity (full_name,
 * whatsapp, nim, email, institution, prodi).
 * - Always runs normalizeParticipantInput() first.
 * - Executes transactionally with FOR UPDATE lock.
 * - Maps PostgreSQL 23505 on participants_whatsapp_unique / participants_nim_unique
 *   to HTTP 409 Conflict without auto-merging.
 * - Records mandatory before/after snapshot in audit_logs (PARTICIPANT_CORRECTED).
 */
export async function correctParticipantIdentity(
  params: {
    participantId: string;
    actorId: string;
    input: CorrectParticipantInput;
  },
  db: AppDatabase = defaultDb,
): Promise<CorrectedParticipantResult> {
  const normalized = normalizeParticipantInput({
    fullName: params.input.fullName,
    whatsapp: params.input.whatsapp,
    email: params.input.email,
    nim: params.input.nim,
    institution: params.input.institution,
    prodi: params.input.prodi,
  });

  const reason = params.input.reason?.trim() || null;

  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: participants.id,
          nim: participants.nim,
          whatsapp: participants.whatsapp,
          fullName: participants.fullName,
          email: participants.email,
          institution: participants.institution,
          prodi: participants.prodi,
        })
        .from(participants)
        .where(eq(participants.id, params.participantId))
        .for("update")
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Data peserta tidak ditemukan.");
      }

      const [updated] = await tx
        .update(participants)
        .set({
          fullName: normalized.fullName,
          whatsapp: normalized.whatsapp,
          nim: normalized.nim,
          email: normalized.email,
          institution: normalized.institution,
          prodi: normalized.prodi,
          updatedAt: new Date(),
        })
        .where(eq(participants.id, existing.id))
        .returning({
          id: participants.id,
          nim: participants.nim,
          whatsapp: participants.whatsapp,
          fullName: participants.fullName,
          email: participants.email,
          institution: participants.institution,
          prodi: participants.prodi,
          updatedAt: participants.updatedAt,
        });

      if (!updated) {
        throw new NotFoundError("Data peserta tidak ditemukan.");
      }

      await writeAuditLog(
        {
          actorId: params.actorId,
          action: "PARTICIPANT_CORRECTED",
          entityType: "participant",
          entityId: updated.id,
          metadata: {
            before: {
              fullName: existing.fullName,
              whatsapp: existing.whatsapp,
              nim: existing.nim,
              email: existing.email,
              institution: existing.institution,
              prodi: existing.prodi,
            },
            after: {
              fullName: updated.fullName,
              whatsapp: updated.whatsapp,
              nim: updated.nim,
              email: updated.email,
              institution: updated.institution,
              prodi: updated.prodi,
            },
            ...(reason ? { reason } : {}),
          },
        },
        tx,
      );

      return updated;
    });
  } catch (error) {
    const pg = extractPgErrorInfo(error);
    if (pg.code === "23505") {
      if (pg.constraint === "participants_whatsapp_unique") {
        throw new ConflictError(
          "Nomor WhatsApp tersebut sudah terdaftar pada peserta lain. Koreksi dibatalkan untuk mencegah duplikasi data.",
        );
      }
      if (pg.constraint === "participants_nim_unique") {
        throw new ConflictError(
          "NIM tersebut sudah terdaftar pada peserta lain. Koreksi dibatalkan untuk mencegah duplikasi data.",
        );
      }
      throw new ConflictError(
        "Data identitas peserta bertabrakan dengan peserta lain.",
      );
    }
    throw error;
  }
}
