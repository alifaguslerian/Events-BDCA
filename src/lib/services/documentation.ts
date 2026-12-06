import { and, asc, eq, sql } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { eventDocumentations, events } from "@/db/schema";
import {
  destroyCloudinaryAsset,
  getCloudinaryConfig,
} from "@/lib/cloudinary";
import { NotFoundError } from "@/lib/errors";
import { writeAuditLog } from "@/lib/services/audit";
import type { AppDatabase } from "@/lib/services/rate-limit";
import { validateCloudinaryAsset } from "@/lib/validators/media";

export interface EventDocumentationRow {
  id: string;
  eventId: string;
  imageUrl: string;
  imagePublicId: string;
  caption: string | null;
  sortOrder: number;
  uploadedAt: Date;
}

export async function listEventDocumentations(
  eventId: string,
  database: AppDatabase = defaultDb,
): Promise<EventDocumentationRow[]> {
  return database
    .select({
      id: eventDocumentations.id,
      eventId: eventDocumentations.eventId,
      imageUrl: eventDocumentations.imageUrl,
      imagePublicId: eventDocumentations.imagePublicId,
      caption: eventDocumentations.caption,
      sortOrder: eventDocumentations.sortOrder,
      uploadedAt: eventDocumentations.uploadedAt,
    })
    .from(eventDocumentations)
    .where(eq(eventDocumentations.eventId, eventId))
    .orderBy(
      asc(eventDocumentations.sortOrder),
      asc(eventDocumentations.uploadedAt),
    );
}

export async function addEventDocumentations(params: {
  eventId: string;
  actorId: string;
  items: ReadonlyArray<{
    imageUrl: string;
    imagePublicId: string;
    caption?: string | null;
    format?: string;
    bytes?: number;
  }>;
  db?: AppDatabase;
  cloudNameOverride?: string;
}): Promise<{ eventSlug: string; created: EventDocumentationRow[] }> {
  const database = params.db ?? defaultDb;
  const cloudName = params.cloudNameOverride ?? getCloudinaryConfig().cloudName;

  // Validate every uploaded asset strictly before touching DB.
  const validatedItems = params.items.map((item) => {
    const validated = validateCloudinaryAsset({
      secureUrl: item.imageUrl,
      publicId: item.imagePublicId,
      kind: "documentation",
      cloudName,
      format: item.format,
      bytes: item.bytes,
    });
    return {
      imageUrl: validated.secureUrl,
      imagePublicId: validated.publicId,
      caption: item.caption?.trim() || null,
    };
  });

  return database.transaction(async (tx) => {
    const [existingEvent] = await tx
      .select({ id: events.id, slug: events.slug })
      .from(events)
      .where(eq(events.id, params.eventId))
      .limit(1);

    if (!existingEvent) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    const [maxRow] = await tx
      .select({
        maxOrder: sql<number>`COALESCE(MAX(${eventDocumentations.sortOrder}), -1)::int`,
      })
      .from(eventDocumentations)
      .where(eq(eventDocumentations.eventId, existingEvent.id));

    const startOrder = (maxRow?.maxOrder ?? -1) + 1;

    const created = await tx
      .insert(eventDocumentations)
      .values(
        validatedItems.map((item, idx) => ({
          eventId: existingEvent.id,
          imageUrl: item.imageUrl,
          imagePublicId: item.imagePublicId,
          caption: item.caption,
          sortOrder: startOrder + idx,
        })),
      )
      .returning();

    await writeAuditLog(
      {
        actorId: params.actorId,
        action: "DOCUMENTATION_ADDED",
        entityType: "event",
        entityId: existingEvent.id,
        metadata: {
          eventSlug: existingEvent.slug,
          addedCount: created.length,
          publicIds: created.map((doc) => doc.imagePublicId),
        },
      },
      tx,
    );

    return { eventSlug: existingEvent.slug, created };
  });
}

export async function updateEventDocumentations(params: {
  eventId: string;
  actorId: string;
  items: ReadonlyArray<{
    id: string;
    caption?: string | null;
    sortOrder: number;
  }>;
  db?: AppDatabase;
}): Promise<{ eventSlug: string; updatedCount: number }> {
  const database = params.db ?? defaultDb;

  return database.transaction(async (tx) => {
    const [existingEvent] = await tx
      .select({ id: events.id, slug: events.slug })
      .from(events)
      .where(eq(events.id, params.eventId))
      .limit(1);

    if (!existingEvent) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    let updatedCount = 0;
    for (const item of params.items) {
      const updated = await tx
        .update(eventDocumentations)
        .set({
          caption: item.caption?.trim() || null,
          sortOrder: item.sortOrder,
        })
        .where(
          and(
            eq(eventDocumentations.id, item.id),
            eq(eventDocumentations.eventId, existingEvent.id),
          ),
        )
        .returning({ id: eventDocumentations.id });

      updatedCount += updated.length;
    }

    await writeAuditLog(
      {
        actorId: params.actorId,
        action: "DOCUMENTATION_UPDATED",
        entityType: "event",
        entityId: existingEvent.id,
        metadata: {
          eventSlug: existingEvent.slug,
          updatedCount,
        },
      },
      tx,
    );

    return { eventSlug: existingEvent.slug, updatedCount };
  });
}

export async function deleteEventDocumentation(params: {
  eventId: string;
  docId: string;
  actorId: string;
  db?: AppDatabase;
  destroyFn?: (
    publicId: string,
  ) => Promise<{ result?: string } | Record<string, unknown>>;
}): Promise<{ eventSlug: string; deletedId: string; imagePublicId: string }> {
  const database = params.db ?? defaultDb;

  const { eventSlug, deleted } = await database.transaction(async (tx) => {
    const [existingEvent] = await tx
      .select({ id: events.id, slug: events.slug })
      .from(events)
      .where(eq(events.id, params.eventId))
      .limit(1);

    if (!existingEvent) {
      throw new NotFoundError("Event tidak ditemukan.");
    }

    const [removed] = await tx
      .delete(eventDocumentations)
      .where(
        and(
          eq(eventDocumentations.id, params.docId),
          eq(eventDocumentations.eventId, existingEvent.id),
        ),
      )
      .returning({
        id: eventDocumentations.id,
        imagePublicId: eventDocumentations.imagePublicId,
      });

    if (!removed) {
      throw new NotFoundError("Foto dokumentasi tidak ditemukan.");
    }

    await writeAuditLog(
      {
        actorId: params.actorId,
        action: "DOCUMENTATION_DELETED",
        entityType: "event_documentation",
        entityId: removed.id,
        metadata: {
          eventId: existingEvent.id,
          eventSlug: existingEvent.slug,
          imagePublicId: removed.imagePublicId,
        },
      },
      tx,
    );

    return { eventSlug: existingEvent.slug, deleted: removed };
  });

  // Best-effort Cloudinary cleanup after DB commit.
  await destroyCloudinaryAsset({
    publicId: deleted.imagePublicId,
    actorId: params.actorId,
    entityType: "event_documentation",
    entityId: deleted.id,
    db: database,
    destroyFn: params.destroyFn,
  });

  return {
    eventSlug,
    deletedId: deleted.id,
    imagePublicId: deleted.imagePublicId,
  };
}
