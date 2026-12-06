import { and, eq, or, sql } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { eventRegistrations, events, participants } from "@/db/schema";
import { ConflictError, NotFoundError } from "@/lib/errors";
import type { AppDatabase } from "@/lib/services/rate-limit";
import {
  normalizeParticipantInput,
  type RegistrationPayload,
  validateRegistrationForEvent,
} from "@/lib/validators/registration";

export const DUPLICATE_EVENT_REGISTRATION_MESSAGE =
  "Kamu sudah terdaftar pada event ini.";

export const CONFLICT_WA_NIM_MESSAGE =
  "Data bentrok: NIM dan No. WhatsApp terhubung dengan data peserta yang berbeda. Gunakan data yang sama dengan pendaftaran sebelumnya, atau hubungi panitia.";

export const EVENT_QUOTA_FULL_MESSAGE =
  "Mohon maaf, kuota peserta untuk event ini sudah penuh.";

export const EVENT_NOT_OPEN_MESSAGE =
  "Pendaftaran untuk event ini sedang tidak dibuka.";

export interface RegisterParticipantParams {
  eventSlug: string;
  input: RegistrationPayload;
  db?: AppDatabase;
}

export interface RegisterParticipantResult {
  registrationId: string;
  participantId: string;
  eventId: string;
  eventSlug: string;
  registeredAt: Date;
}

interface PostgresErrorLike {
  code?: string;
  constraint?: string;
  constraint_name?: string;
  cause?: PostgresErrorLike;
}

/**
 * Extracts PostgreSQL error code & constraint name even when wrapped inside
 * DrizzleQueryError.cause. Maps 23505 strictly by constraint name.
 */
export function mapPostgresUniqueViolation(error: unknown): ConflictError | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const err = error as PostgresErrorLike;
  const pgErr = err.code ? err : err.cause;

  if (!pgErr || pgErr.code !== "23505") {
    return null;
  }

  const constraint = pgErr.constraint ?? pgErr.constraint_name;

  if (constraint === "event_registrations_event_participant_unique") {
    return new ConflictError(DUPLICATE_EVENT_REGISTRATION_MESSAGE);
  }

  if (
    constraint === "participants_whatsapp_unique" ||
    constraint === "participants_nim_unique"
  ) {
    return new ConflictError(CONFLICT_WA_NIM_MESSAGE);
  }

  return new ConflictError(
    "Data pendaftaran bentrok dengan data yang sudah ada. Silakan periksa kembali atau hubungi panitia.",
  );
}

/**
 * Transactional participant registration engine with:
 * 1. Input normalization pipeline (WA -> 628..., NIM -> uppercase/null)
 * 2. Row-level lock `SELECT ... FOR UPDATE` on target `events` row
 * 3. Quota & OPEN status verification inside the same transaction
 * 4. Strict WA + partial NIM anti-double & identity resolution (Scenarios 1-3)
 * 5. Specific PostgreSQL 23505 constraint-name conflict mapping
 */
export async function registerParticipantToEvent(
  params: RegisterParticipantParams,
): Promise<RegisterParticipantResult> {
  const database = params.db ?? defaultDb;

  // Normalize & validate core fields before opening a DB transaction.
  const normalizedInput = normalizeParticipantInput({
    fullName: params.input.fullName,
    whatsapp: params.input.whatsapp,
    email: params.input.email,
    nim: params.input.nim,
    institution: params.input.institution,
    prodi: params.input.prodi,
  });

  try {
    return await database.transaction(async (tx) => {
      // 1. Lock the target event row to serialize all quota-sensitive operations.
      const [lockedEvent] = await tx
        .select({
          id: events.id,
          slug: events.slug,
          status: events.status,
          maxQuota: events.maxQuota,
          audienceType: events.audienceType,
          customFields: events.customFields,
        })
        .from(events)
        .where(eq(events.slug, params.eventSlug))
        .for("update")
        .limit(1);

      if (!lockedEvent) {
        throw new NotFoundError("Event tidak ditemukan.");
      }

      if (lockedEvent.status !== "OPEN") {
        throw new ConflictError(EVENT_NOT_OPEN_MESSAGE);
      }

      // 2. Enforce CAMPUS_ONLY vs PUBLIC rules and build authoritative custom_answers snapshot.
      const { participant: validatedParticipant, customAnswers } =
        validateRegistrationForEvent(
          normalizedInput,
          params.input.customAnswers ?? [],
          {
            audienceType: lockedEvent.audienceType,
            customFields: lockedEvent.customFields ?? [],
          },
        );

      // 3. Enforce max_quota under the active FOR UPDATE lock.
      if (lockedEvent.maxQuota !== null) {
        const [countRow] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(eventRegistrations)
          .where(eq(eventRegistrations.eventId, lockedEvent.id));

        const currentCount = countRow?.count ?? 0;
        if (currentCount >= lockedEvent.maxQuota) {
          throw new ConflictError(EVENT_QUOTA_FULL_MESSAGE);
        }
      }

      // 4. Identity resolution & anti-double lookup on whatsapp + partial nim.
      const matchCondition =
        validatedParticipant.nim !== null
          ? or(
              eq(participants.whatsapp, validatedParticipant.whatsapp),
              eq(participants.nim, validatedParticipant.nim),
            )
          : eq(participants.whatsapp, validatedParticipant.whatsapp);

      const matchedParticipants = await tx
        .select({
          id: participants.id,
          nim: participants.nim,
          whatsapp: participants.whatsapp,
          email: participants.email,
          institution: participants.institution,
          prodi: participants.prodi,
        })
        .from(participants)
        .where(matchCondition)
        .for("update");

      let participantId: string;

      if (matchedParticipants.length === 0) {
        // Scenario 1: Brand new participant.
        const [created] = await tx
          .insert(participants)
          .values({
            whatsapp: validatedParticipant.whatsapp,
            nim: validatedParticipant.nim,
            fullName: validatedParticipant.fullName,
            email: validatedParticipant.email,
            institution: validatedParticipant.institution,
            prodi: validatedParticipant.prodi,
          })
          .returning({ id: participants.id });

        if (!created) {
          throw new Error("Failed to insert new participant.");
        }
        participantId = created.id;
      } else if (matchedParticipants.length > 1) {
        // Scenario 3A: WA matches Participant A while NIM matches Participant B.
        throw new ConflictError(CONFLICT_WA_NIM_MESSAGE);
      } else {
        const existing = matchedParticipants[0]!;

        // Scenario 3B: NIM matches existing record, but WA differs.
        if (existing.whatsapp !== validatedParticipant.whatsapp) {
          throw new ConflictError(CONFLICT_WA_NIM_MESSAGE);
        }

        // Scenario 3C: WA matches existing record, and existing NIM conflicts with submitted NIM.
        if (
          validatedParticipant.nim !== null &&
          existing.nim !== null &&
          existing.nim !== validatedParticipant.nim
        ) {
          throw new ConflictError(CONFLICT_WA_NIM_MESSAGE);
        }

        // Scenario 2: Clean match on single existing participant.
        const [duplicateRegistration] = await tx
          .select({ id: eventRegistrations.id })
          .from(eventRegistrations)
          .where(
            and(
              eq(eventRegistrations.eventId, lockedEvent.id),
              eq(eventRegistrations.participantId, existing.id),
            ),
          )
          .limit(1);

        if (duplicateRegistration) {
          throw new ConflictError(DUPLICATE_EVENT_REGISTRATION_MESSAGE);
        }

        await tx
          .update(participants)
          .set({
            fullName: validatedParticipant.fullName,
            email: validatedParticipant.email || existing.email,
            nim: existing.nim ?? validatedParticipant.nim,
            prodi: validatedParticipant.prodi ?? existing.prodi,
            institution: validatedParticipant.institution ?? existing.institution,
            updatedAt: new Date(),
          })
          .where(eq(participants.id, existing.id));

        participantId = existing.id;
      }

      // 5. Insert event registration with snapshot custom_answers.
      const [createdRegistration] = await tx
        .insert(eventRegistrations)
        .values({
          eventId: lockedEvent.id,
          participantId,
          customAnswers,
        })
        .returning({
          id: eventRegistrations.id,
          registeredAt: eventRegistrations.registeredAt,
        });

      if (!createdRegistration) {
        throw new Error("Failed to insert event registration.");
      }

      return {
        registrationId: createdRegistration.id,
        participantId,
        eventId: lockedEvent.id,
        eventSlug: lockedEvent.slug,
        registeredAt: createdRegistration.registeredAt,
      };
    });
  } catch (error) {
    const mappedConflict = mapPostgresUniqueViolation(error);
    if (mappedConflict) {
      throw mappedConflict;
    }
    throw error;
  }
}
