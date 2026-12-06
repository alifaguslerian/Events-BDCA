import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getProdiAnalyticsRoute } from "@/app/api/admin/analytics/prodi/route";
import { GET as exportEventRegistrantsRoute } from "@/app/api/admin/events/[id]/export/route";
import { GET as listAdminEventsRoute } from "@/app/api/admin/events/route";
import { GET as exportParticipantsRoute } from "@/app/api/admin/participants/export/route";
import { GET as listParticipantsRoute } from "@/app/api/admin/participants/route";
import * as schema from "@/db/schema";
import {
  auditLogs,
  eventRegistrations,
  events,
  participants,
  user,
} from "@/db/schema";
import { ConflictError } from "@/lib/errors";
import {
  EXTERNAL_PRODI_LABEL,
  getProdiAnalytics,
} from "@/lib/services/analytics";
import { sanitizeAuditMetadata } from "@/lib/services/audit";
import {
  cancelEventRegistration,
  createAdminEvent,
  updateAdminEvent,
} from "@/lib/services/events";
import type { AppDatabase } from "@/lib/services/rate-limit";
import {
  getRetentionParticipants,
  RETENTION_CONFIG,
} from "@/lib/services/retention";
import { buildCsv, CSV_UTF8_BOM, escapeCsvCell } from "@/lib/utils/csv";

const TEST_DB_URL =
  process.env.DATABASE_URL?.trim() || process.env.DIRECT_URL?.trim();

describe("CSV escaping & formula injection protection (unit)", () => {
  it("escapes formula injection payloads (=, +, -, @, tab, cr) with leading quote", () => {
    expect(escapeCsvCell("=cmd|' /C calc'!A0")).toBe("'=cmd|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(1+1)")).toBe("'@SUM(1+1)");
    expect(escapeCsvCell("\t=1+2")).toBe("'\t=1+2");
    expect(escapeCsvCell("\r+1")).toBe("\"'\\r+1\"".replace("\\r", "\r"));
  });

  it("applies RFC 4180 quoting and includes UTF-8 BOM + row cap", () => {
    const csv = buildCsv(
      ["Nama", "Catatan"],
      [
        ['Budi "Cyber", S.Kom', "Baris 1\nBaris 2"],
        ["=HYPERLINK(\"http://evil\")", "Normal"],
        ["Extra Row", "Should be capped"],
      ],
      2,
    );

    expect(csv.startsWith(CSV_UTF8_BOM)).toBe(true);
    expect(csv).toContain('"Budi ""Cyber"", S.Kom"');
    expect(csv).toContain('"Baris 1\nBaris 2"');
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
    expect(csv).not.toContain("Extra Row");
  });
});

describe("audit metadata sanitization (unit)", () => {
  it("strips passwords, tokens, secrets, and cookies recursively", () => {
    const clean = sanitizeAuditMetadata({
      title: "Workshop",
      password: "secret-password",
      nested: {
        sessionToken: "tok_123",
        safeField: "kept",
      },
      cookie: "better-auth.session=abc",
    });

    expect(clean).toEqual({
      title: "Workshop",
      nested: { safeField: "kept" },
    });
  });
});

describe("admin API requireStaff() enforcement", () => {
  it("rejects unauthenticated requests with HTTP 401 on events, analytics, participants, and CSV exports", async () => {
    const fakeUuid = crypto.randomUUID();

    const responses = await Promise.all([
      listAdminEventsRoute(new NextRequest("http://localhost:3000/api/admin/events")),
      getProdiAnalyticsRoute(
        new NextRequest("http://localhost:3000/api/admin/analytics/prodi"),
      ),
      listParticipantsRoute(
        new NextRequest("http://localhost:3000/api/admin/participants"),
      ),
      exportParticipantsRoute(
        new NextRequest("http://localhost:3000/api/admin/participants/export"),
      ),
      exportEventRegistrantsRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/events/${fakeUuid}/export`,
        ),
        { params: Promise.resolve({ id: fakeUuid }) },
      ),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });
});

describe("Phase 4 Retention CRM, Prodi Analytics, Quota Guard & Audit Logs (Real PostgreSQL)", () => {
  const runId = crypto.randomUUID().slice(0, 8);
  const runDigits = String(Date.now()).slice(-6);
  const actorId = `test-admin-${runId}`;

  const createdEventIds: string[] = [];
  const createdParticipantIds: string[] = [];

  let client: postgres.Sql | undefined;
  let testDb!: AppDatabase;

  let pastEvent1Id = "";
  let pastEvent2Id = "";
  let openRefEventId = "";
  let cancelledEventId = "";

  let pLoyalistActiveId = "";
  let pLoyalistDropoffId = "";
  let pFirstTimerPublicId = "";
  let pCancelledOnlyId = "";
  let openRefFirstTimerRegId = "";

  const uniqueProdiTag = `Informatika Test ${runId}`;

  beforeAll(async () => {
    if (!TEST_DB_URL) {
      throw new Error("DATABASE_URL is required for Phase 4 integration tests.");
    }

    client = postgres(TEST_DB_URL, {
      max: 4,
      prepare: false,
      ssl: "require",
    });
    testDb = drizzle(client, { schema });

    await testDb.insert(user).values({
      id: actorId,
      name: `Test Admin ${runId}`,
      email: `test-admin-${runId}@bidarcyberarmy.org`,
      emailVerified: true,
      role: "COMMITTEE",
      isActive: true,
    });

    const past1 = await createAdminEvent({
      actorId,
      db: testDb,
      input: {
        title: `P4 Past Event 1 ${runId}`,
        slug: `p4-past-1-${runId}`,
        description: "Past completed event 1 for Phase 4 integration test.",
        eventDate: new Date(Date.now() - 40 * 86400_000),
        location: "Lab UBD",
        audienceType: "CAMPUS_ONLY",
        status: "COMPLETED",
        maxQuota: null,
        customFields: [],
      },
    });
    pastEvent1Id = past1.id;
    createdEventIds.push(past1.id);

    const past2 = await createAdminEvent({
      actorId,
      db: testDb,
      input: {
        title: `P4 Past Event 2 ${runId}`,
        slug: `p4-past-2-${runId}`,
        description: "Past completed event 2 for Phase 4 integration test.",
        eventDate: new Date(Date.now() - 20 * 86400_000),
        location: "Lab UBD",
        audienceType: "CAMPUS_ONLY",
        status: "COMPLETED",
        maxQuota: null,
        customFields: [],
      },
    });
    pastEvent2Id = past2.id;
    createdEventIds.push(past2.id);

    const openRef = await createAdminEvent({
      actorId,
      db: testDb,
      input: {
        title: `P4 Open Ref Event ${runId}`,
        slug: `p4-open-ref-${runId}`,
        description: "Active open event for Phase 4 integration test.",
        eventDate: new Date(Date.now() + 10 * 86400_000),
        location: "Smart Class LT6",
        audienceType: "PUBLIC",
        status: "OPEN",
        maxQuota: 5,
        customFields: [],
      },
    });
    openRefEventId = openRef.id;
    createdEventIds.push(openRef.id);

    const cancelled = await createAdminEvent({
      actorId,
      db: testDb,
      input: {
        title: `P4 Cancelled Event ${runId}`,
        slug: `p4-cancelled-${runId}`,
        description: "Cancelled event that must be excluded from retention & analytics.",
        eventDate: new Date(Date.now() - 5 * 86400_000),
        location: "Online",
        audienceType: "PUBLIC",
        status: "CANCELLED",
        maxQuota: null,
        customFields: [],
      },
    });
    cancelledEventId = cancelled.id;
    createdEventIds.push(cancelled.id);

    const insertedParticipants = await testDb
      .insert(participants)
      .values([
        {
          whatsapp: `62881${runDigits}01`,
          nim: `P4${runId.toUpperCase()}01`,
          fullName: `Loyalist Active ${runId}`,
          email: `la-${runId}@ubd.ac.id`,
          institution: "Universitas Bina Darma",
          prodi: uniqueProdiTag,
        },
        {
          whatsapp: `62881${runDigits}02`,
          nim: `P4${runId.toUpperCase()}02`,
          fullName: `Loyalist Dropoff ${runId}`,
          email: `ld-${runId}@ubd.ac.id`,
          institution: "Universitas Bina Darma",
          // Intentionally lowercase + extra spaces to test case-insensitive grouping.
          prodi: `  ${uniqueProdiTag.toLowerCase()}  `,
        },
        {
          whatsapp: `62881${runDigits}03`,
          nim: null,
          fullName: `First Timer Public ${runId}`,
          email: `ft-${runId}@example.com`,
          institution: "Umum",
          prodi: null,
        },
        {
          whatsapp: `62881${runDigits}04`,
          nim: null,
          fullName: `Cancelled Only ${runId}`,
          email: `co-${runId}@example.com`,
          institution: "Umum",
          prodi: `Cancelled Prodi ${runId}`,
        },
      ])
      .returning({ id: participants.id });

    pLoyalistActiveId = insertedParticipants[0]!.id;
    pLoyalistDropoffId = insertedParticipants[1]!.id;
    pFirstTimerPublicId = insertedParticipants[2]!.id;
    pCancelledOnlyId = insertedParticipants[3]!.id;
    createdParticipantIds.push(
      pLoyalistActiveId,
      pLoyalistDropoffId,
      pFirstTimerPublicId,
      pCancelledOnlyId,
    );

    const insertedRegs = await testDb
      .insert(eventRegistrations)
      .values([
        // Loyalist Active: past1 + openRef (2 valid)
        { eventId: pastEvent1Id, participantId: pLoyalistActiveId, customAnswers: [] },
        { eventId: openRefEventId, participantId: pLoyalistActiveId, customAnswers: [] },
        // Loyalist Dropoff: past1 + past2 (2 valid, NOT in openRef)
        { eventId: pastEvent1Id, participantId: pLoyalistDropoffId, customAnswers: [] },
        { eventId: pastEvent2Id, participantId: pLoyalistDropoffId, customAnswers: [] },
        // First Timer Public: openRef only (1 valid)
        { eventId: openRefEventId, participantId: pFirstTimerPublicId, customAnswers: [] },
        // Cancelled Only: cancelledEvent only (0 valid)
        { eventId: cancelledEventId, participantId: pCancelledOnlyId, customAnswers: [] },
      ])
      .returning({ id: eventRegistrations.id, participantId: eventRegistrations.participantId, eventId: eventRegistrations.eventId });

    openRefFirstTimerRegId =
      insertedRegs.find(
        (r) =>
          r.participantId === pFirstTimerPublicId &&
          r.eventId === openRefEventId,
      )?.id ?? "";
  });

  afterAll(async () => {
    if (!client) {
      return;
    }

    try {
      await testDb.delete(auditLogs).where(eq(auditLogs.actorId, actorId));
      if (createdEventIds.length > 0) {
        await testDb
          .delete(events)
          .where(inArray(events.id, createdEventIds));
      }
      if (createdParticipantIds.length > 0) {
        await testDb
          .delete(participants)
          .where(inArray(participants.id, createdParticipantIds));
      }
      await testDb.delete(user).where(eq(user.id, actorId));
    } finally {
      await client.end();
    }
  });

  it("evaluates ACTIVE, DROPOFF, LOYALIST, FIRST_TIMER, combinable LOYALIST+DROPOFF, and excludes CANCELLED events", async () => {
    expect(RETENTION_CONFIG.LOYALIST_MIN_EVENTS).toBe(2);

    const active = await getRetentionParticipants({
      segments: ["ACTIVE"],
      referenceEventId: openRefEventId,
      search: runId,
      db: testDb,
    });
    expect(active.participants.map((p) => p.id).sort()).toEqual(
      [pLoyalistActiveId, pFirstTimerPublicId].sort(),
    );

    const dropoff = await getRetentionParticipants({
      segments: ["DROPOFF"],
      referenceEventId: openRefEventId,
      search: runId,
      db: testDb,
    });
    expect(dropoff.participants.map((p) => p.id)).toEqual([pLoyalistDropoffId]);

    const loyalistAndDropoff = await getRetentionParticipants({
      segments: ["LOYALIST", "DROPOFF"],
      referenceEventId: openRefEventId,
      search: runId,
      db: testDb,
    });
    expect(loyalistAndDropoff.participants.map((p) => p.id)).toEqual([
      pLoyalistDropoffId,
    ]);

    const firstTimers = await getRetentionParticipants({
      segments: ["FIRST_TIMER"],
      referenceEventId: openRefEventId,
      search: runId,
      db: testDb,
    });
    expect(firstTimers.participants.map((p) => p.id)).toEqual([
      pFirstTimerPublicId,
    ]);

    // Cancelled-only participant must have 0 valid events and not appear in any active/loyalist/dropoff/first-timer segment.
    const allRunParticipants = await getRetentionParticipants({
      referenceEventId: openRefEventId,
      search: runId,
      db: testDb,
    });
    const cancelledRecord = allRunParticipants.participants.find(
      (p) => p.id === pCancelledOnlyId,
    );
    expect(cancelledRecord?.totalValidEvents).toBe(0);
  });

  it("aggregates Prodi analytics case-insensitively, maps null to Umum / Eksternal, filters by event, and excludes CANCELLED", async () => {
    // Event-filtered analytics on pastEvent1 (has pLoyalistActive + pLoyalistDropoff with different casing of same prodi).
    const past1Stats = await getProdiAnalytics({
      eventId: pastEvent1Id,
      db: testDb,
    });
    expect(past1Stats.totalRegistrations).toBe(2);
    expect(past1Stats.items).toHaveLength(1);
    expect(past1Stats.items[0]?.count).toBe(2);
    expect(past1Stats.items[0]?.percentage).toBe(100);

    // Event-filtered analytics on openRef (1 uniqueProdiTag + 1 null -> Umum / Eksternal).
    const openRefStats = await getProdiAnalytics({
      eventId: openRefEventId,
      db: testDb,
    });
    expect(openRefStats.totalRegistrations).toBe(2);
    expect(
      openRefStats.items.some(
        (item) => item.prodi === EXTERNAL_PRODI_LABEL && item.count === 1,
      ),
    ).toBe(true);

    // Cancelled event must yield 0 registrations in analytics.
    const cancelledStats = await getProdiAnalytics({
      eventId: cancelledEventId,
      db: testDb,
    });
    expect(cancelledStats.totalRegistrations).toBe(0);
    expect(cancelledStats.items).toHaveLength(0);
  });

  it("rejects lowering max_quota below current valid registrants and logs admin mutations to audit_logs", async () => {
    // openRefEvent currently has 2 valid registrants. Lowering maxQuota to 1 MUST fail with 409.
    await expect(
      updateAdminEvent({
        eventId: openRefEventId,
        actorId,
        db: testDb,
        input: { maxQuota: 1 },
      }),
    ).rejects.toThrow(ConflictError);

    // Updating maxQuota to 2 (>= current count) MUST succeed and write an audit log.
    const { updated } = await updateAdminEvent({
      eventId: openRefEventId,
      actorId,
      db: testDb,
      input: { maxQuota: 2 },
    });
    expect(updated.maxQuota).toBe(2);

    // Cancelling 1 registration MUST succeed and write REGISTRATION_CANCELLED audit log.
    await cancelEventRegistration({
      eventId: openRefEventId,
      registrationId: openRefFirstTimerRegId,
      actorId,
      db: testDb,
    });

    const logs = await testDb
      .select({ action: auditLogs.action, entityId: auditLogs.entityId })
      .from(auditLogs)
      .where(eq(auditLogs.actorId, actorId));

    const actions = logs.map((l) => l.action);
    expect(actions).toContain("EVENT_CREATED");
    expect(actions).toContain("EVENT_QUOTA_UPDATED");
    expect(actions).toContain("REGISTRATION_CANCELLED");
  });
});
