import crypto from "node:crypto";
import { config } from "dotenv";
import { eq, inArray, like, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  eventRegistrations,
  events,
  participants,
  rateLimits,
} from "@/db/schema";
import { ConflictError, RateLimitError, ValidationError } from "@/lib/errors";
import {
  type AppDatabase,
  checkRateLimit,
  cleanupExpiredRateLimits,
  enforceRegistrationRateLimit,
} from "@/lib/services/rate-limit";
import {
  CONFLICT_WA_NIM_MESSAGE,
  DUPLICATE_EVENT_REGISTRATION_MESSAGE,
  EVENT_QUOTA_FULL_MESSAGE,
  mapPostgresUniqueViolation,
  registerParticipantToEvent,
} from "@/lib/services/registration";
import {
  normalizeParticipantInput,
  UBD_INSTITUTION_NAME,
} from "@/lib/validators/registration";

config({ path: ".env.local" });
config({ path: ".env" });

const TEST_DB_URL =
  process.env.DATABASE_URL?.trim() || process.env.DIRECT_URL?.trim();

describe("normalizeParticipantInput & 23505 mapping (unit)", () => {
  it("normalizes WhatsApp, NIM, fullName, and email canonically", () => {
    const a = normalizeParticipantInput({
      fullName: "  Budi   Santoso  ",
      whatsapp: "0812-3456-7890",
      email: "  Budi.Santoso@Example.COM ",
      nim: " 2114-200-12a ",
    });
    const b = normalizeParticipantInput({
      fullName: "Budi Santoso",
      whatsapp: "+62 812 3456 7890",
      email: "budi.santoso@example.com",
      nim: "   ",
    });

    expect(a.whatsapp).toBe("6281234567890");
    expect(b.whatsapp).toBe("6281234567890");
    expect(a.nim).toBe("211420012A");
    expect(b.nim).toBeNull();
    expect(a.fullName).toBe("Budi Santoso");
    expect(a.email).toBe("budi.santoso@example.com");
  });

  it("rejects invalid WhatsApp lengths (<10 or >15 digits)", () => {
    expect(() =>
      normalizeParticipantInput({
        fullName: "Short Phone",
        whatsapp: "0812345",
        email: "short@example.com",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      normalizeParticipantInput({
        fullName: "Long Phone",
        whatsapp: "628123456789012345",
        email: "long@example.com",
      }),
    ).toThrow(ValidationError);
  });

  it("maps PostgreSQL 23505 errors strictly by constraint name without raw DB leakage", () => {
    const dupReg = mapPostgresUniqueViolation({
      cause: {
        code: "23505",
        constraint: "event_registrations_event_participant_unique",
        detail: "Key (event_id, participant_id) already exists.",
      },
    });
    expect(dupReg).toBeInstanceOf(ConflictError);
    expect(dupReg?.message).toBe(DUPLICATE_EVENT_REGISTRATION_MESSAGE);
    expect(dupReg?.message).not.toContain("Key (event_id");

    const nimConflict = mapPostgresUniqueViolation({
      code: "23505",
      constraint: "participants_nim_unique",
    });
    expect(nimConflict).toBeInstanceOf(ConflictError);
    expect(nimConflict?.message).toBe(CONFLICT_WA_NIM_MESSAGE);

    const waConflict = mapPostgresUniqueViolation({
      cause: {
        code: "23505",
        constraint_name: "participants_whatsapp_unique",
      },
    });
    expect(waConflict).toBeInstanceOf(ConflictError);
    expect(waConflict?.message).toBe(CONFLICT_WA_NIM_MESSAGE);
  });
});

describe("Registration Engine & Atomic Rate Limiter (Real PostgreSQL Integration)", () => {
  const runId = crypto.randomUUID().slice(0, 8);
  const runDigits = String(Date.now()).slice(-6);
  const createdEventIds: string[] = [];
  const createdParticipantIds = new Set<string>();
  const rateLimitPrefix = `test:${runId}:`;

  let client: postgres.Sql | undefined;
  let testDb!: AppDatabase;

  let publicEventSlug: string;
  let campusEventSlug: string;
  let quotaEventSlug: string;

  function makeWa(suffix: string): string {
    return `0899${runDigits}${suffix}`;
  }

  function makeNim(suffix: string): string {
    return `T${runId.toUpperCase()}${suffix}`;
  }

  beforeAll(async () => {
    if (!TEST_DB_URL) {
      throw new Error(
        "Real PostgreSQL DATABASE_URL is required for Phase 2 integration tests.",
      );
    }

    // Use max: 5 so Promise.all concurrency tests hit PostgreSQL simultaneously.
    client = postgres(TEST_DB_URL, {
      max: 5,
      prepare: false,
      ssl: "require",
    });
    testDb = drizzle(client, { schema });

    publicEventSlug = `test-p2-public-${runId}`;
    campusEventSlug = `test-p2-campus-${runId}`;
    quotaEventSlug = `test-p2-quota-${runId}`;

    const insertedEvents = await testDb
      .insert(events)
      .values([
        {
          slug: publicEventSlug,
          title: `Test Public Event ${runId}`,
          description: "Integration test public event.",
          eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          location: "Online Zoom",
          audienceType: "PUBLIC",
          status: "OPEN",
          maxQuota: 50,
          customFields: [
            {
              id: "ig_proof",
              label: "Link Bukti Follow IG",
              type: "url",
              required: true,
            },
          ],
        },
        {
          slug: campusEventSlug,
          title: `Test Campus Event ${runId}`,
          description: "Integration test campus event.",
          eventDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          location: "Lab BDCA UBD",
          audienceType: "CAMPUS_ONLY",
          status: "OPEN",
          maxQuota: 50,
          customFields: [
            {
              id: "laptop",
              label: "Membawa Laptop?",
              type: "select",
              required: true,
              options: ["Ya", "Tidak"],
            },
          ],
        },
        {
          slug: quotaEventSlug,
          title: `Test Quota-1 Event ${runId}`,
          description: "Integration test concurrency quota event.",
          eventDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
          location: "Lab BDCA UBD",
          audienceType: "PUBLIC",
          status: "OPEN",
          maxQuota: 1,
          customFields: [],
        },
      ])
      .returning({ id: events.id });

    for (const row of insertedEvents) {
      createdEventIds.push(row.id);
    }
  });

  afterAll(async () => {
    if (!testDb || !client) {
      return;
    }

    try {
      // Deleting events cascades to event_registrations first (required before deleting participants).
      if (createdEventIds.length > 0) {
        await testDb
          .delete(events)
          .where(inArray(events.id, createdEventIds));
      }

      if (createdParticipantIds.size > 0) {
        await testDb
          .delete(participants)
          .where(inArray(participants.id, Array.from(createdParticipantIds)));
      }

      await testDb
        .delete(rateLimits)
        .where(like(rateLimits.key, `%${runId}%`));
    } finally {
      await client.end();
    }
  });

  it("registers a new PUBLIC participant, stores custom_answers snapshot, then enriches NIM when joining CAMPUS_ONLY", async () => {
    const publicRes = await registerParticipantToEvent({
      eventSlug: publicEventSlug,
      db: testDb,
      input: {
        fullName: "  Andi   Pratama ",
        whatsapp: makeWa("01"),
        email: "ANDI.OLD@EXAMPLE.COM",
        institution: "SMK Negeri 2 Palembang",
        customAnswers: [
          {
            fieldId: "ig_proof",
            label: "Client Forged Label Should Be Ignored",
            value: "https://instagram.com/p/test123",
          },
        ],
      },
    });

    createdParticipantIds.add(publicRes.participantId);

    const [storedReg] = await testDb
      .select()
      .from(eventRegistrations)
      .where(eq(eventRegistrations.id, publicRes.registrationId));

    expect(storedReg?.customAnswers).toEqual([
      {
        fieldId: "ig_proof",
        label: "Link Bukti Follow IG",
        value: "https://instagram.com/p/test123",
      },
    ]);

    const [participantAfterPublic] = await testDb
      .select()
      .from(participants)
      .where(eq(participants.id, publicRes.participantId));

    expect(participantAfterPublic?.nim).toBeNull();
    expect(participantAfterPublic?.email).toBe("andi.old@example.com");

    // Same participant joins CAMPUS_ONLY using +62 format, updated name/email, and adds NIM.
    const formattedPlus62Wa = `+62 ${makeWa("01").slice(1)}`;
    const enrichedNim = makeNim("A1");

    const campusRes = await registerParticipantToEvent({
      eventSlug: campusEventSlug,
      db: testDb,
      input: {
        fullName: "Andi Pratama Putra",
        whatsapp: formattedPlus62Wa,
        email: "andi.new@ubd.ac.id",
        nim: enrichedNim.toLowerCase(),
        prodi: "Teknik Informatika",
        customAnswers: [
          {
            fieldId: "laptop",
            label: "Membawa Laptop?",
            value: "Ya",
          },
        ],
      },
    });

    expect(campusRes.participantId).toBe(publicRes.participantId);

    const [enrichedParticipant] = await testDb
      .select()
      .from(participants)
      .where(eq(participants.id, publicRes.participantId));

    expect(enrichedParticipant?.nim).toBe(enrichedNim);
    expect(enrichedParticipant?.fullName).toBe("Andi Pratama Putra");
    expect(enrichedParticipant?.email).toBe("andi.new@ubd.ac.id");
    expect(enrichedParticipant?.institution).toBe(UBD_INSTITUTION_NAME);
    expect(enrichedParticipant?.prodi).toBe("Teknik Informatika");
  });

  it("allows two distinct participants with the exact same fullName", async () => {
    const first = await registerParticipantToEvent({
      eventSlug: publicEventSlug,
      db: testDb,
      input: {
        fullName: "Muhammad Rizki",
        whatsapp: makeWa("02"),
        email: "rizki1@example.com",
        institution: "Universitas Sriwijaya",
        customAnswers: [
          {
            fieldId: "ig_proof",
            label: "Link Bukti Follow IG",
            value: "https://instagram.com/p/rizki1",
          },
        ],
      },
    });
    createdParticipantIds.add(first.participantId);

    const second = await registerParticipantToEvent({
      eventSlug: publicEventSlug,
      db: testDb,
      input: {
        fullName: "Muhammad Rizki",
        whatsapp: makeWa("03"),
        email: "rizki2@example.com",
        institution: "Politeknik Negeri Sriwijaya",
        customAnswers: [
          {
            fieldId: "ig_proof",
            label: "Link Bukti Follow IG",
            value: "https://instagram.com/p/rizki2",
          },
        ],
      },
    });
    createdParticipantIds.add(second.participantId);

    expect(first.participantId).not.toBe(second.participantId);
  });

  it("rejects duplicate registration by the same participant on the same event with HTTP 409", async () => {
    const first = await registerParticipantToEvent({
      eventSlug: campusEventSlug,
      db: testDb,
      input: {
        fullName: "Siti Rahma",
        whatsapp: makeWa("04"),
        email: "siti@ubd.ac.id",
        nim: makeNim("B1"),
        prodi: "Sistem Informasi",
        customAnswers: [
          { fieldId: "laptop", label: "Membawa Laptop?", value: "Ya" },
        ],
      },
    });
    createdParticipantIds.add(first.participantId);

    await expect(
      registerParticipantToEvent({
        eventSlug: campusEventSlug,
        db: testDb,
        input: {
          fullName: "Siti Rahma",
          whatsapp: makeWa("04"),
          email: "siti@ubd.ac.id",
          nim: makeNim("B1"),
          prodi: "Sistem Informasi",
          customAnswers: [
            { fieldId: "laptop", label: "Membawa Laptop?", value: "Ya" },
          ],
        },
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: DUPLICATE_EVENT_REGISTRATION_MESSAGE,
    });
  });

  it("blocks WA vs NIM cross-conflicts (Scenarios 3A, 3B, 3C) with HTTP 409 without auto-merging", async () => {
    const participantA = await registerParticipantToEvent({
      eventSlug: campusEventSlug,
      db: testDb,
      input: {
        fullName: "Peserta A",
        whatsapp: makeWa("05"),
        email: "a@ubd.ac.id",
        nim: makeNim("C1"),
        prodi: "Teknik Informatika",
        customAnswers: [
          { fieldId: "laptop", label: "Membawa Laptop?", value: "Ya" },
        ],
      },
    });
    createdParticipantIds.add(participantA.participantId);

    const participantB = await registerParticipantToEvent({
      eventSlug: campusEventSlug,
      db: testDb,
      input: {
        fullName: "Peserta B",
        whatsapp: makeWa("06"),
        email: "b@ubd.ac.id",
        nim: makeNim("C2"),
        prodi: "Teknik Informatika",
        customAnswers: [
          { fieldId: "laptop", label: "Membawa Laptop?", value: "Tidak" },
        ],
      },
    });
    createdParticipantIds.add(participantB.participantId);

    // Scenario 3A: WA of A + NIM of B
    await expect(
      registerParticipantToEvent({
        eventSlug: campusEventSlug,
        db: testDb,
        input: {
          fullName: "Cross AB",
          whatsapp: makeWa("05"),
          email: "cross@ubd.ac.id",
          nim: makeNim("C2"),
          prodi: "Teknik Informatika",
          customAnswers: [
            { fieldId: "laptop", label: "Membawa Laptop?", value: "Ya" },
          ],
        },
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CONFLICT_WA_NIM_MESSAGE,
    });

    // Scenario 3B: Existing NIM of A with a different WA
    await expect(
      registerParticipantToEvent({
        eventSlug: campusEventSlug,
        db: testDb,
        input: {
          fullName: "Different WA",
          whatsapp: makeWa("07"),
          email: "diffwa@ubd.ac.id",
          nim: makeNim("C1"),
          prodi: "Teknik Informatika",
          customAnswers: [
            { fieldId: "laptop", label: "Membawa Laptop?", value: "Ya" },
          ],
        },
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CONFLICT_WA_NIM_MESSAGE,
    });

    // Scenario 3C: Existing WA of A with a different NIM
    await expect(
      registerParticipantToEvent({
        eventSlug: campusEventSlug,
        db: testDb,
        input: {
          fullName: "Different NIM",
          whatsapp: makeWa("05"),
          email: "diffnim@ubd.ac.id",
          nim: makeNim("C9"),
          prodi: "Teknik Informatika",
          customAnswers: [
            { fieldId: "laptop", label: "Membawa Laptop?", value: "Ya" },
          ],
        },
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CONFLICT_WA_NIM_MESSAGE,
    });
  });

  it("allows exactly 1 winner under concurrent requests for the last 1 quota slot", async () => {
    const concurrentPayloads = [
      {
        fullName: "Race Winner Candidate 1",
        whatsapp: makeWa("11"),
        email: "race1@example.com",
        institution: "Umum",
        customAnswers: [],
      },
      {
        fullName: "Race Winner Candidate 2",
        whatsapp: makeWa("12"),
        email: "race2@example.com",
        institution: "Umum",
        customAnswers: [],
      },
      {
        fullName: "Race Winner Candidate 3",
        whatsapp: makeWa("13"),
        email: "race3@example.com",
        institution: "Umum",
        customAnswers: [],
      },
    ];

    const outcomes = await Promise.allSettled(
      concurrentPayloads.map((input) =>
        registerParticipantToEvent({
          eventSlug: quotaEventSlug,
          db: testDb,
          input,
        }),
      ),
    );

    const fulfilled = outcomes.filter(
      (result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof registerParticipantToEvent>>> =>
        result.status === "fulfilled",
    );
    const rejected = outcomes.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    for (const win of fulfilled) {
      createdParticipantIds.add(win.value.participantId);
    }

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(ConflictError);
      expect((failure.reason as ConflictError).message).toBe(
        EVENT_QUOTA_FULL_MESSAGE,
      );
    }

    const [quotaEvent] = await testDb
      .select({ id: events.id })
      .from(events)
      .where(eq(events.slug, quotaEventSlug));

    const [countRow] = await testDb
      .select({ count: sql<number>`count(*)::int` })
      .from(eventRegistrations)
      .where(eq(eventRegistrations.eventId, quotaEvent!.id));

    expect(countRow?.count).toBe(1);
  });

  it("enforces atomic rate limiting under concurrency and cleans up expired rows", async () => {
    const concurrentKey = `${rateLimitPrefix}atomic`;

    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        checkRateLimit({
          key: concurrentKey,
          limit: 5,
          windowSeconds: 60,
          db: testDb,
        }),
      ),
    );

    const sortedCounts = results.map((r) => r.count).sort((a, b) => a - b);
    expect(sortedCounts).toEqual([1, 2, 3, 4, 5, 6]);
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
    expect(results.filter((r) => !r.allowed)).toHaveLength(1);

    // Per-IP+event helper enforces limit 5 (even with a 255-char slug) and throws RateLimitError (429) on 6th call.
    const testIp = `203.0.113.${runId}`;
    const longEventScope = `evt-${runId}-${"a".repeat(240)}`;
    for (let i = 0; i < 5; i++) {
      await enforceRegistrationRateLimit({
        ip: testIp,
        eventScope: longEventScope,
        db: testDb,
      });
    }

    await expect(
      enforceRegistrationRateLimit({
        ip: testIp,
        eventScope: longEventScope,
        db: testDb,
      }),
    ).rejects.toThrow(RateLimitError);

    // Expired row resets to count = 1 on next upsert, and another expired row is deleted by cleanup.
    const expiredResetKey = `${rateLimitPrefix}expired-reset`;
    const expiredCleanupKey = `${rateLimitPrefix}expired-cleanup`;

    await testDb.insert(rateLimits).values([
      {
        key: expiredResetKey,
        count: 99,
        resetAt: new Date(Date.now() - 10_000),
      },
      {
        key: expiredCleanupKey,
        count: 5,
        resetAt: new Date(Date.now() - 10_000),
      },
    ]);

    const afterReset = await checkRateLimit({
      key: expiredResetKey,
      limit: 5,
      windowSeconds: 60,
      db: testDb,
    });
    expect(afterReset.count).toBe(1);
    expect(afterReset.allowed).toBe(true);

    const deletedCount = await cleanupExpiredRateLimits(testDb);
    expect(deletedCount).toBeGreaterThanOrEqual(1);

    const remainingExpired = await testDb
      .select()
      .from(rateLimits)
      .where(eq(rateLimits.key, expiredCleanupKey));
    expect(remainingExpired).toHaveLength(0);
  });
});
