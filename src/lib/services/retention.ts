import { desc, eq, ne } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import {
  eventRegistrations,
  events,
  type EventStatus,
  participants,
} from "@/db/schema";
import { EXTERNAL_PRODI_LABEL } from "@/lib/services/analytics";
import type { AppDatabase } from "@/lib/services/rate-limit";

export const RETENTION_CONFIG = {
  LOYALIST_MIN_EVENTS: 2,
} as const;

export const RETENTION_SEGMENTS = [
  "ACTIVE",
  "DROPOFF",
  "LOYALIST",
  "FIRST_TIMER",
] as const;

export type RetentionSegment = (typeof RETENTION_SEGMENTS)[number];

export interface ParticipantEventHistoryItem {
  eventId: string;
  slug: string;
  title: string;
  status: EventStatus;
  eventDate: Date;
}

export interface RetentionParticipantItem {
  id: string;
  nim: string | null;
  whatsapp: string;
  fullName: string;
  email: string;
  institution: string | null;
  prodi: string | null;
  createdAt: Date;
  totalValidEvents: number;
  isActiveInReference: boolean;
  events: ParticipantEventHistoryItem[];
}

export interface RetentionEventOption {
  id: string;
  slug: string;
  title: string;
  status: EventStatus;
  eventDate: Date;
}

export interface RetentionQueryParams {
  segments?: readonly RetentionSegment[];
  referenceEventId?: string | null;
  search?: string | null;
  prodi?: string | null;
  db?: AppDatabase;
}

export interface RetentionQueryResult {
  referenceEvent: RetentionEventOption | null;
  availableEvents: RetentionEventOption[];
  availableProdis: string[];
  totalCount: number;
  participants: RetentionParticipantItem[];
}

function normalizeProdiKey(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ");
  return trimmed.length === 0 ? EXTERNAL_PRODI_LABEL.toLowerCase() : trimmed.toLowerCase();
}

function formatProdiDisplay(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ");
  if (trimmed.length === 0) {
    return EXTERNAL_PRODI_LABEL;
  }
  return trimmed
    .split(" ")
    .map((word) =>
      /^[A-Z0-9]{2,4}$/.test(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(" ");
}

export function parseRetentionSegments(
  rawSegments: string | readonly string[] | null | undefined,
): RetentionSegment[] {
  if (!rawSegments) {
    return [];
  }

  const tokens = (Array.isArray(rawSegments) ? rawSegments : [rawSegments])
    .flatMap((entry) => entry.split(","))
    .map((token) => token.trim().toUpperCase())
    .filter(Boolean);

  const validSet = new Set<string>(RETENTION_SEGMENTS);
  const unique = new Set<RetentionSegment>();
  for (const token of tokens) {
    if (validSet.has(token)) {
      unique.add(token as RetentionSegment);
    }
  }
  return Array.from(unique);
}

/**
 * Queries Master Participant Directory with 4 independent, combinable retention
 * segments (ACTIVE, DROPOFF, LOYALIST, FIRST_TIMER), search, and prodi filter.
 * Strictly excludes registrations linked to CANCELLED events.
 */
export async function getRetentionParticipants(
  params: RetentionQueryParams = {},
): Promise<RetentionQueryResult> {
  const database = params.db ?? defaultDb;

  const [nonCancelledEvents, allParticipants, validRegistrationRows] =
    await Promise.all([
      database
        .select({
          id: events.id,
          slug: events.slug,
          title: events.title,
          status: events.status,
          eventDate: events.eventDate,
        })
        .from(events)
        .where(ne(events.status, "CANCELLED"))
        .orderBy(desc(events.eventDate), desc(events.createdAt)),
      database
        .select({
          id: participants.id,
          nim: participants.nim,
          whatsapp: participants.whatsapp,
          fullName: participants.fullName,
          email: participants.email,
          institution: participants.institution,
          prodi: participants.prodi,
          createdAt: participants.createdAt,
        })
        .from(participants)
        .orderBy(desc(participants.createdAt)),
      database
        .select({
          participantId: eventRegistrations.participantId,
          eventId: events.id,
          slug: events.slug,
          title: events.title,
          status: events.status,
          eventDate: events.eventDate,
        })
        .from(eventRegistrations)
        .innerJoin(events, eq(events.id, eventRegistrations.eventId))
        .where(ne(events.status, "CANCELLED"))
        .orderBy(desc(events.eventDate)),
    ]);

  // Resolve reference event: explicit ID if valid, otherwise latest OPEN event.
  const requestedRefId = params.referenceEventId?.trim() || null;
  const referenceEvent =
    (requestedRefId
      ? nonCancelledEvents.find((evt) => evt.id === requestedRefId)
      : undefined) ??
    nonCancelledEvents.find((evt) => evt.status === "OPEN") ??
    null;

  const historyByParticipantId = new Map<string, ParticipantEventHistoryItem[]>();
  for (const row of validRegistrationRows) {
    const list = historyByParticipantId.get(row.participantId);
    const entry: ParticipantEventHistoryItem = {
      eventId: row.eventId,
      slug: row.slug,
      title: row.title,
      status: row.status,
      eventDate: row.eventDate,
    };
    if (list) {
      list.push(entry);
    } else {
      historyByParticipantId.set(row.participantId, [entry]);
    }
  }

  // Build deduplicated sorted prodi filter list across master directory.
  const prodiDisplayByKey = new Map<string, string>();
  for (const p of allParticipants) {
    const key = normalizeProdiKey(p.prodi);
    if (!prodiDisplayByKey.has(key)) {
      prodiDisplayByKey.set(key, formatProdiDisplay(p.prodi));
    }
  }
  const availableProdis = Array.from(prodiDisplayByKey.values()).sort((a, b) =>
    a.localeCompare(b, "id"),
  );

  const activeSegments = new Set<RetentionSegment>(params.segments ?? []);
  const searchLower = params.search?.trim().toLowerCase() || "";
  const selectedProdiKey = params.prodi?.trim()
    ? normalizeProdiKey(params.prodi)
    : null;

  const enriched: RetentionParticipantItem[] = [];

  for (const p of allParticipants) {
    const history = historyByParticipantId.get(p.id) ?? [];
    const totalValidEvents = history.length;
    const isActiveInReference =
      referenceEvent !== null &&
      history.some((evt) => evt.eventId === referenceEvent.id);

    // Independent combinable retention segment checks (AND logic).
    if (activeSegments.has("ACTIVE") && !isActiveInReference) {
      continue;
    }
    if (
      activeSegments.has("DROPOFF") &&
      !(referenceEvent !== null && !isActiveInReference && totalValidEvents >= 1)
    ) {
      continue;
    }
    if (
      activeSegments.has("LOYALIST") &&
      totalValidEvents < RETENTION_CONFIG.LOYALIST_MIN_EVENTS
    ) {
      continue;
    }
    if (activeSegments.has("FIRST_TIMER") && totalValidEvents !== 1) {
      continue;
    }

    if (selectedProdiKey !== null && normalizeProdiKey(p.prodi) !== selectedProdiKey) {
      continue;
    }

    if (searchLower.length > 0) {
      const matchesSearch =
        p.fullName.toLowerCase().includes(searchLower) ||
        (p.nim?.toLowerCase().includes(searchLower) ?? false) ||
        p.whatsapp.toLowerCase().includes(searchLower) ||
        p.email.toLowerCase().includes(searchLower) ||
        (p.prodi?.toLowerCase().includes(searchLower) ?? false) ||
        (p.institution?.toLowerCase().includes(searchLower) ?? false);

      if (!matchesSearch) {
        continue;
      }
    }

    enriched.push({
      ...p,
      totalValidEvents,
      isActiveInReference,
      events: history,
    });
  }

  enriched.sort((a, b) => {
    if (b.totalValidEvents !== a.totalValidEvents) {
      return b.totalValidEvents - a.totalValidEvents;
    }
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  return {
    referenceEvent,
    availableEvents: nonCancelledEvents,
    availableProdis,
    totalCount: enriched.length,
    participants: enriched,
  };
}
