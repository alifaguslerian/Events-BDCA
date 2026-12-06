import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import {
  type AudienceType,
  type CustomAnswerSnapshot,
  type CustomFieldDefinition,
  eventDocumentations,
  eventRegistrations,
  events,
  type EventStatus,
  participants,
} from "@/db/schema";
import {
  destroyCloudinaryAsset,
  getCloudinaryConfig,
} from "@/lib/cloudinary";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/lib/services/audit";
import type { AppDatabase } from "@/lib/services/rate-limit";
import {
  type CreateEventInput,
  normalizeCustomFields,
  slugifyEventTitle,
  type UpdateEventInput,
} from "@/lib/validators/event";
import { validateCloudinaryAsset } from "@/lib/validators/media";

export interface AdminEventListItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  posterUrl: string | null;
  posterPublicId: string | null;
  eventDate: Date;
  location: string;
  audienceType: AudienceType;
  status: EventStatus;
  maxQuota: number | null;
  customFields: CustomFieldDefinition[];
  recapSummary: string | null;
  materialUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  registeredCount: number;
}

export interface EventRegistrantRow {
  registrationId: string;
  participantId: string;
  fullName: string;
  nim: string | null;
  whatsapp: string;
  email: string;
  prodi: string | null;
  institution: string | null;
  customAnswers: CustomAnswerSnapshot[];
  registeredAt: Date;
}

interface PostgresErrorLike {
  code?: string;
  constraint?: string;
  constraint_name?: string;
  cause?: PostgresErrorLike;
}

function isSlugUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const err = error as PostgresErrorLike;
  const pgErr = err.code ? err : err.cause;
  if (!pgErr || pgErr.code !== "23505") {
    return false;
  }
  const constraint = pgErr.constraint ?? pgErr.constraint_name;
  return constraint === "events_slug_unique";
}

export async function listAdminEvents(
  database: AppDatabase = defaultDb,
): Promise<AdminEventListItem[]> {
  return database
    .select({
      id: events.id,
      slug: events.slug,
      title: events.title,
      description: events.description,
      posterUrl: events.posterUrl,
      posterPublicId: events.posterPublicId,
      eventDate: events.eventDate,
      location: events.location,
      audienceType: events.audienceType,
      status: events.status,
      maxQuota: events.maxQuota,
      customFields: events.customFields,
      recapSummary: events.recapSummary,
      materialUrl: events.materialUrl,
      createdAt: events.createdAt,
      updatedAt: events.updatedAt,
      registeredCount: sql<number>`count(${eventRegistrations.id})::int`,
    })
    .from(events)
    .leftJoin(eventRegistrations, eq(eventRegistrations.eventId, events.id))
    .groupBy(events.id)
    .orderBy(desc(events.eventDate), desc(events.createdAt));
}

export async function getAdminEventById(
  eventId: string,
  database: AppDatabase = defaultDb,
): Promise<AdminEventListItem | null> {
  const [row] = await database
    .select({
      id: events.id,
      slug: events.slug,
      title: events.title,
      description: events.description,
      posterUrl: events.posterUrl,
      posterPublicId: events.posterPublicId,
      eventDate: events.eventDate,
      location: events.location,
      audienceType: events.audienceType,
      status: events.status,
      maxQuota: events.maxQuota,
      customFields: events.customFields,
      recapSummary: events.recapSummary,
      materialUrl: events.materialUrl,
      createdAt: events.createdAt,
      updatedAt: events.updatedAt,
      registeredCount: sql<number>`count(${eventRegistrations.id})::int`,
    })
    .from(events)
    .leftJoin(eventRegistrations, eq(eventRegistrations.eventId, events.id))
    .where(eq(events.id, eventId))
    .groupBy(events.id)
    .limit(1);

  return row ?? null;
}

export async function listEventRegistrants(
  eventId: string,
  options: { search?: string; db?: AppDatabase } = {},
): Promise<EventRegistrantRow[]> {
  const database = options.db ?? defaultDb;
  const trimmedSearch = options.search?.trim();

  const whereClause = trimmedSearch
    ? and(
        eq(eventRegistrations.eventId, eventId),
        or(
          ilike(participants.fullName, `%${trimmedSearch}%`),
          ilike(participants.nim, `%${trimmedSearch}%`),
          ilike(participants.whatsapp, `%${trimmedSearch}%`),
          ilike(participants.email, `%${trimmedSearch}%`),
          ilike(participants.prodi, `%${trimmedSearch}%`),
          ilike(participants.institution, `%${trimmedSearch}%`),
        ),
      )
    : eq(eventRegistrations.eventId, eventId);

  return database
    .select({
      registrationId: eventRegistrations.id,
      participantId: participants.id,
      fullName: participants.fullName,
      nim: participants.nim,
      whatsapp: participants.whatsapp,
      email: participants.email,
      prodi: participants.prodi,
      institution: participants.institution,
      customAnswers: eventRegistrations.customAnswers,
      registeredAt: eventRegistrations.registeredAt,
    })
    .from(eventRegistrations)
    .innerJoin(
      participants,
      eq(participants.id, eventRegistrations.participantId),
    )
    .where(whereClause)
    .orderBy(desc(eventRegistrations.registeredAt));
}

export async function createAdminEvent(params: {
  actorId: string;
  input: CreateEventInput;
  db?: AppDatabase;
}) {
  const database = params.db ?? defaultDb;
  const slug =
    params.input.slug && params.input.slug.trim().length > 0
      ? params.input.slug.trim().toLowerCase()
      : slugifyEventTitle(params.input.title);
  const customFields = normalizeCustomFields(params.input.customFields ?? []);

  let validatedPosterUrl: string | null = null;
  let validatedPosterPublicId: string | null = null;

  if (params.input.posterUrl || params.input.posterPublicId) {
    if (!params.input.posterUrl || !params.input.posterPublicId) {
      throw new ValidationError(
        "Poster URL dan public_id harus dikirim bersamaan.",
      );
    }
    const cfg = getCloudinaryConfig();
    const validated = validateCloudinaryAsset({
      secureUrl: params.input.posterUrl,
      publicId: params.input.posterPublicId,
      kind: "poster",
      cloudName: cfg.cloudName,
      format: params.input.posterFormat,
      bytes: params.input.posterBytes,
    });
    validatedPosterUrl = validated.secureUrl;
    validatedPosterPublicId = validated.publicId;
  }

  try {
    return await database.transaction(async (tx) => {
      const [created] = await tx
        .insert(events)
        .values({
          slug,
          title: params.input.title,
          description: params.input.description,
          posterUrl: validatedPosterUrl,
          posterPublicId: validatedPosterPublicId,
          eventDate: params.input.eventDate,
          location: params.input.location,
          audienceType: params.input.audienceType,
          status: params.input.status,
          maxQuota: params.input.maxQuota ?? null,
          customFields,
          recapSummary: params.input.recapSummary || null,
          materialUrl: params.input.materialUrl || null,
        })
        .returning();

      if (!created) {
        throw new Error("Failed to create event.");
      }

      await writeAuditLog(
        {
          actorId: params.actorId,
          action: "EVENT_CREATED",
          entityType: "event",
          entityId: created.id,
          metadata: {
            slug: created.slug,
            title: created.title,
            status: created.status,
            audienceType: created.audienceType,
            maxQuota: created.maxQuota,
          },
        },
        tx,
      );

      return created;
    });
  } catch (error) {
    if (isSlugUniqueViolation(error)) {
      throw new ConflictError(
        "Slug event sudah digunakan. Silakan gunakan slug lain.",
      );
    }
    throw error;
  }
}

export async function updateAdminEvent(params: {
  eventId: string;
  actorId: string;
  input: UpdateEventInput;
  db?: AppDatabase;
}) {
  const database = params.db ?? defaultDb;

  const hasPosterUpdate =
    params.input.posterUrl !== undefined ||
    params.input.posterPublicId !== undefined;

  let nextPosterUrl: string | null | undefined = undefined;
  let nextPosterPublicId: string | null | undefined = undefined;

  if (hasPosterUpdate) {
    if (!params.input.posterUrl && !params.input.posterPublicId) {
      nextPosterUrl = null;
      nextPosterPublicId = null;
    } else if (params.input.posterUrl && params.input.posterPublicId) {
      const cfg = getCloudinaryConfig();
      const validated = validateCloudinaryAsset({
        secureUrl: params.input.posterUrl,
        publicId: params.input.posterPublicId,
        kind: "poster",
        cloudName: cfg.cloudName,
        format: params.input.posterFormat,
        bytes: params.input.posterBytes,
      });
      nextPosterUrl = validated.secureUrl;
      nextPosterPublicId = validated.publicId;
    } else {
      throw new ValidationError(
        "Poster URL dan public_id harus dikirim bersamaan.",
      );
    }
  }

  try {
    const result = await database.transaction(async (tx) => {
      // Lock the target event row before validating quota or mutating state.
      const [existing] = await tx
        .select()
        .from(events)
        .where(eq(events.id, params.eventId))
        .for("update")
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Event tidak ditemukan.");
      }

      // Enforce quota-safe update under the FOR UPDATE lock.
      if (
        params.input.maxQuota !== undefined &&
        params.input.maxQuota !== null
      ) {
        const [countRow] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(eventRegistrations)
          .where(eq(eventRegistrations.eventId, existing.id));

        const currentRegistrants = countRow?.count ?? 0;
        if (params.input.maxQuota < currentRegistrants) {
          throw new ConflictError(
            `Kuota maksimal (${params.input.maxQuota}) tidak boleh lebih kecil dari jumlah pendaftar saat ini (${currentRegistrants} peserta).`,
          );
        }
      }

      const nextSlug =
        params.input.slug !== undefined && params.input.slug.trim().length > 0
          ? params.input.slug.trim().toLowerCase()
          : existing.slug;

      const nextCustomFields =
        params.input.customFields !== undefined
          ? normalizeCustomFields(params.input.customFields)
          : existing.customFields;

      const [updated] = await tx
        .update(events)
        .set({
          slug: nextSlug,
          title: params.input.title ?? existing.title,
          description: params.input.description ?? existing.description,
          posterUrl:
            nextPosterUrl !== undefined ? nextPosterUrl : existing.posterUrl,
          posterPublicId:
            nextPosterPublicId !== undefined
              ? nextPosterPublicId
              : existing.posterPublicId,
          eventDate: params.input.eventDate ?? existing.eventDate,
          location: params.input.location ?? existing.location,
          audienceType: params.input.audienceType ?? existing.audienceType,
          status: params.input.status ?? existing.status,
          maxQuota:
            params.input.maxQuota !== undefined
              ? params.input.maxQuota
              : existing.maxQuota,
          customFields: nextCustomFields,
          recapSummary:
            params.input.recapSummary !== undefined
              ? params.input.recapSummary || null
              : existing.recapSummary,
          materialUrl:
            params.input.materialUrl !== undefined
              ? params.input.materialUrl || null
              : existing.materialUrl,
          updatedAt: new Date(),
        })
        .where(eq(events.id, existing.id))
        .returning();

      if (!updated) {
        throw new Error("Failed to update event.");
      }

      const action =
        params.input.status !== undefined &&
        params.input.status !== existing.status
          ? "EVENT_STATUS_CHANGED"
          : params.input.maxQuota !== undefined &&
              params.input.maxQuota !== existing.maxQuota
            ? "EVENT_QUOTA_UPDATED"
            : "EVENT_UPDATED";

      await writeAuditLog(
        {
          actorId: params.actorId,
          action,
          entityType: "event",
          entityId: updated.id,
          metadata: {
            before: {
              slug: existing.slug,
              title: existing.title,
              status: existing.status,
              maxQuota: existing.maxQuota,
              audienceType: existing.audienceType,
              posterPublicId: existing.posterPublicId,
            },
            after: {
              slug: updated.slug,
              title: updated.title,
              status: updated.status,
              maxQuota: updated.maxQuota,
              audienceType: updated.audienceType,
              posterPublicId: updated.posterPublicId,
            },
          },
        },
        tx,
      );

      return {
        updated,
        previousSlug: existing.slug,
        oldPosterPublicId:
          existing.posterPublicId &&
          existing.posterPublicId !== updated.posterPublicId
            ? existing.posterPublicId
            : null,
      };
    });

    // Best-effort Cloudinary cleanup after DB transaction succeeds.
    if (result.oldPosterPublicId) {
      await destroyCloudinaryAsset({
        publicId: result.oldPosterPublicId,
        actorId: params.actorId,
        entityType: "event",
        entityId: result.updated.id,
        db: database,
      });
    }

    return {
      updated: result.updated,
      previousSlug: result.previousSlug,
    };
  } catch (error) {
    if (isSlugUniqueViolation(error)) {
      throw new ConflictError(
        "Slug event sudah digunakan. Silakan gunakan slug lain.",
      );
    }
    throw error;
  }
}

export async function deleteAdminEvent(params: {
  eventId: string;
  actorId: string;
  db?: AppDatabase;
}) {
  const database = params.db ?? defaultDb;

  const { deleted, mediaPublicIds } = await database.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: events.id,
        slug: events.slug,
        title: events.title,
        status: events.status,
        posterPublicId: events.posterPublicId,
      })
      .from(events)
      .where(eq(events.id, params.eventId))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    const docs = await tx
      .select({ imagePublicId: eventDocumentations.imagePublicId })
      .from(eventDocumentations)
      .where(eq(eventDocumentations.eventId, existing.id));

    await tx.delete(events).where(eq(events.id, existing.id));

    await writeAuditLog(
      {
        actorId: params.actorId,
        action: "EVENT_DELETED",
        entityType: "event",
        entityId: existing.id,
        metadata: {
          slug: existing.slug,
          title: existing.title,
          status: existing.status,
        },
      },
      tx,
    );

    const publicIds: string[] = [];
    if (existing.posterPublicId) {
      publicIds.push(existing.posterPublicId);
    }
    for (const doc of docs) {
      if (doc.imagePublicId) {
        publicIds.push(doc.imagePublicId);
      }
    }

    return { deleted: existing, mediaPublicIds: publicIds };
  });

  // Best-effort cleanup of poster and documentation photos after DB commit.
  for (const publicId of mediaPublicIds) {
    await destroyCloudinaryAsset({
      publicId,
      actorId: params.actorId,
      entityType: "event",
      entityId: deleted.id,
      db: database,
    });
  }

  return deleted;
}

export async function cancelEventRegistration(params: {
  eventId: string;
  registrationId: string;
  actorId: string;
  db?: AppDatabase;
}) {
  const database = params.db ?? defaultDb;

  return database.transaction(async (tx) => {
    // Lock target event row before mutating registration count.
    const [lockedEvent] = await tx
      .select({ id: events.id, slug: events.slug })
      .from(events)
      .where(eq(events.id, params.eventId))
      .for("update")
      .limit(1);

    if (!lockedEvent) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    const [deleted] = await tx
      .delete(eventRegistrations)
      .where(
        and(
          eq(eventRegistrations.id, params.registrationId),
          eq(eventRegistrations.eventId, lockedEvent.id),
        ),
      )
      .returning({
        id: eventRegistrations.id,
        participantId: eventRegistrations.participantId,
      });

    if (!deleted) {
      throw new NotFoundError("Data pendaftaran tidak ditemukan.");
    }

    await writeAuditLog(
      {
        actorId: params.actorId,
        action: "REGISTRATION_CANCELLED",
        entityType: "event_registration",
        entityId: deleted.id,
        metadata: {
          eventId: lockedEvent.id,
          eventSlug: lockedEvent.slug,
          participantId: deleted.participantId,
        },
      },
      tx,
    );

    return {
      registrationId: deleted.id,
      participantId: deleted.participantId,
      eventSlug: lockedEvent.slug,
    };
  });
}
