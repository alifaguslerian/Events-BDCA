import { and, eq, ne, sql } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { eventRegistrations, events, participants } from "@/db/schema";
import type { AppDatabase } from "@/lib/services/rate-limit";

export const EXTERNAL_PRODI_LABEL = "Umum / Eksternal";

export interface DashboardKpis {
  totalEvents: number;
  openEvents: number;
  totalUniqueParticipants: number;
  totalValidRegistrations: number;
  repeatParticipantRate: number;
}

export interface ProdiAnalyticsItem {
  prodi: string;
  count: number;
  percentage: number;
}

export interface ProdiAnalyticsResult {
  eventId: string | null;
  totalRegistrations: number;
  items: ProdiAnalyticsItem[];
  donutItems: ProdiAnalyticsItem[];
}

export async function getDashboardKpis(
  database: AppDatabase = defaultDb,
): Promise<DashboardKpis> {
  const rows = await database.execute(sql`
    WITH per_participant AS (
      SELECT er.participant_id, COUNT(*)::int AS reg_count
      FROM event_registrations er
      INNER JOIN events e ON e.id = er.event_id
      WHERE e.status <> 'CANCELLED'
      GROUP BY er.participant_id
    )
    SELECT
      (SELECT COUNT(*)::int FROM events) AS total_events,
      (SELECT COUNT(*)::int FROM events WHERE status = 'OPEN') AS open_events,
      (SELECT COUNT(*)::int FROM participants) AS total_unique_participants,
      COALESCE((SELECT SUM(reg_count)::int FROM per_participant), 0) AS total_valid_registrations,
      COALESCE((SELECT COUNT(*)::int FROM per_participant), 0) AS active_participants,
      COALESCE((SELECT COUNT(*) FILTER (WHERE reg_count >= 2)::int FROM per_participant), 0) AS repeat_participants
  `);

  const row = rows[0] as unknown as
    | {
        total_events: number;
        open_events: number;
        total_unique_participants: number;
        total_valid_registrations: number;
        active_participants: number;
        repeat_participants: number;
      }
    | undefined;

  const totalValidRegistrations = Number(row?.total_valid_registrations ?? 0);
  const activeParticipants = Number(row?.active_participants ?? 0);
  const repeatParticipants = Number(row?.repeat_participants ?? 0);

  const repeatParticipantRate =
    activeParticipants > 0
      ? Math.round((repeatParticipants / activeParticipants) * 1000) / 10
      : 0;

  return {
    totalEvents: Number(row?.total_events ?? 0),
    openEvents: Number(row?.open_events ?? 0),
    totalUniqueParticipants: Number(row?.total_unique_participants ?? 0),
    totalValidRegistrations,
    repeatParticipantRate,
  };
}

function toDisplayProdiLabel(rawTrimmed: string): string {
  if (!rawTrimmed) {
    return EXTERNAL_PRODI_LABEL;
  }
  return rawTrimmed
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word) => {
      // Preserve common short uppercase acronyms (e.g., TI, SI, MI, D3, S1).
      if (/^[A-Z0-9]{2,4}$/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/**
 * Aggregates valid registrations (excluding CANCELLED events) by normalized,
 * case-insensitive `participants.prodi`. Empty/null values are grouped under
 * "Umum / Eksternal".
 */
export async function getProdiAnalytics(params: {
  eventId?: string | null;
  db?: AppDatabase;
} = {}): Promise<ProdiAnalyticsResult> {
  const database = params.db ?? defaultDb;
  const trimmedEventId = params.eventId?.trim() || null;

  const normalizedKeyExpr = sql<string>`LOWER(REGEXP_REPLACE(TRIM(COALESCE(${participants.prodi}, '')), '\\s+', ' ', 'g'))`;
  const sampleLabelExpr = sql<string>`MIN(REGEXP_REPLACE(TRIM(COALESCE(${participants.prodi}, '')), '\\s+', ' ', 'g'))`;

  const whereClause = trimmedEventId
    ? and(
        ne(events.status, "CANCELLED"),
        eq(eventRegistrations.eventId, trimmedEventId),
      )
    : ne(events.status, "CANCELLED");

  const rows = await database
    .select({
      normalizedKey: normalizedKeyExpr,
      sampleLabel: sampleLabelExpr,
      count: sql<number>`count(*)::int`,
    })
    .from(eventRegistrations)
    .innerJoin(events, eq(events.id, eventRegistrations.eventId))
    .innerJoin(
      participants,
      eq(participants.id, eventRegistrations.participantId),
    )
    .where(whereClause)
    .groupBy(normalizedKeyExpr)
    .orderBy(sql`count(*) DESC`, normalizedKeyExpr);

  const totalRegistrations = rows.reduce((sum, row) => sum + row.count, 0);

  const items: ProdiAnalyticsItem[] = rows.map((row) => ({
    prodi:
      row.normalizedKey === ""
        ? EXTERNAL_PRODI_LABEL
        : toDisplayProdiLabel(row.sampleLabel),
    count: row.count,
    percentage:
      totalRegistrations > 0
        ? Math.round((row.count / totalRegistrations) * 1000) / 10
        : 0,
  }));

  const MAX_DONUT_SLICES = 6;
  let donutItems: ProdiAnalyticsItem[];

  if (items.length <= MAX_DONUT_SLICES) {
    donutItems = items;
  } else {
    const topItems = items.slice(0, MAX_DONUT_SLICES);
    const othersCount = items
      .slice(MAX_DONUT_SLICES)
      .reduce((sum, item) => sum + item.count, 0);
    donutItems = [
      ...topItems,
      {
        prodi: "Lainnya",
        count: othersCount,
        percentage:
          totalRegistrations > 0
            ? Math.round((othersCount / totalRegistrations) * 1000) / 10
            : 0,
      },
    ];
  }

  return {
    eventId: trimmedEventId,
    totalRegistrations,
    items,
    donutItems,
  };
}
