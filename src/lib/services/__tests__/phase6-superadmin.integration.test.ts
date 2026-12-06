import crypto from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as listAuditLogsRoute } from "@/app/api/admin/audit-logs/route";
import { GET as listEventRegistrantsRoute } from "@/app/api/admin/events/[id]/registrants/route";
import { PATCH as correctParticipantRoute } from "@/app/api/admin/participants/[id]/route";
import { GET as exportParticipantsRoute } from "@/app/api/admin/participants/export/route";
import { PATCH as updateUserRoute } from "@/app/api/admin/users/[id]/route";
import {
  GET as listUsersRoute,
  POST as createUserRoute,
} from "@/app/api/admin/users/route";
import * as schema from "@/db/schema";
import { account, auditLogs, participants, session, user } from "@/db/schema";
import { auth, requireStaff } from "@/lib/auth";
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from "@/lib/errors";
import { listAuditLogs } from "@/lib/services/audit";
import { correctParticipantIdentity } from "@/lib/services/participants";
import type { AppDatabase } from "@/lib/services/rate-limit";
import { createCommitteeUser, updateAdminUser } from "@/lib/services/users";

const TEST_DB_URL =
  process.env.DATABASE_URL?.trim() || process.env.DIRECT_URL?.trim();

function extractCookieHeader(response: Response): string {
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie") ?? ""].filter(Boolean);

  return setCookies
    .map((raw) => raw.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

describe("Phase 6 Super Admin endpoints unauthenticated guard", () => {
  it("rejects unauthenticated requests with HTTP 401 on all Super Admin routes", async () => {
    const fakeId = crypto.randomUUID();

    const responses = await Promise.all([
      listUsersRoute(new NextRequest("http://localhost:3000/api/admin/users")),
      createUserRoute(
        new NextRequest("http://localhost:3000/api/admin/users", {
          method: "POST",
          body: JSON.stringify({
            name: "Anon",
            email: "anon@example.com",
            password: "password123",
          }),
        }),
      ),
      updateUserRoute(
        new NextRequest(`http://localhost:3000/api/admin/users/${fakeId}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive: false }),
        }),
        { params: Promise.resolve({ id: fakeId }) },
      ),
      listAuditLogsRoute(
        new NextRequest("http://localhost:3000/api/admin/audit-logs"),
      ),
      correctParticipantRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/participants/${fakeId}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              fullName: "Anon",
              whatsapp: "081234567890",
            }),
          },
        ),
        { params: Promise.resolve({ id: fakeId }) },
      ),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });
});

describe.skipIf(!TEST_DB_URL)(
  "Phase 6 Super Admin Security, Session Revocation & Participant Correction (Real PostgreSQL)",
  () => {
    const runTag = crypto.randomBytes(4).toString("hex");
    let client: ReturnType<typeof postgres>;
    let testDb: AppDatabase;

    const createdUserIds: string[] = [];
    const createdParticipantIds: string[] = [];

    beforeAll(() => {
      client = postgres(TEST_DB_URL!, {
        max: 5,
        prepare: false,
        ssl: "require",
      });
      testDb = drizzle(client, { schema });
    });

    afterAll(async () => {
      if (createdUserIds.length > 0) {
        await testDb
          .delete(auditLogs)
          .where(inArray(auditLogs.actorId, createdUserIds));
        await testDb
          .delete(auditLogs)
          .where(inArray(auditLogs.entityId, createdUserIds));
        await testDb
          .delete(session)
          .where(inArray(session.userId, createdUserIds));
        await testDb
          .delete(account)
          .where(inArray(account.userId, createdUserIds));
        await testDb.delete(user).where(inArray(user.id, createdUserIds));
      }
      if (createdParticipantIds.length > 0) {
        await testDb
          .delete(auditLogs)
          .where(inArray(auditLogs.entityId, createdParticipantIds));
        await testDb
          .delete(participants)
          .where(inArray(participants.id, createdParticipantIds));
      }
      await client.end();
    });

    it("enforces Last Super Admin Guard when attempting to deactivate or demote the sole active SUPER_ADMIN", async () => {
      const activeSuperAdmins = await testDb
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.role, "SUPER_ADMIN"), eq(user.isActive, true)));

      if (activeSuperAdmins.length === 1) {
        const soleId = activeSuperAdmins[0]!.id;

        await expect(
          updateAdminUser(
            {
              targetUserId: soleId,
              actorId: soleId,
              input: { isActive: false },
            },
            testDb,
          ),
        ).rejects.toThrow(ValidationError);

        await expect(
          updateAdminUser(
            {
              targetUserId: soleId,
              actorId: soleId,
              input: { role: "COMMITTEE" },
            },
            testDb,
          ),
        ).rejects.toThrow(ValidationError);

        // Verify sole super admin remains active and untouched.
        const [stillActive] = await testDb
          .select({ role: user.role, isActive: user.isActive })
          .from(user)
          .where(eq(user.id, soleId))
          .limit(1);
        expect(stillActive).toEqual({ role: "SUPER_ADMIN", isActive: true });
      }
    });

    it("blocks COMMITTEE privilege escalation (403), blocks SUPER_ADMIN role injection, and revokes sessions immediately on deactivation", async () => {
      // 1. Create a temporary SUPER_ADMIN account for this test run.
      const superAdminId = `test-sa-${runTag}`;
      const superAdminEmail = `sa-${runTag}@test.local`;
      const superAdminPassword = `SuperPass_${runTag}!`;
      const superAdminHash = await hashPassword(superAdminPassword);

      await testDb.transaction(async (tx) => {
        await tx.insert(user).values({
          id: superAdminId,
          name: `Test Super Admin ${runTag}`,
          email: superAdminEmail,
          emailVerified: true,
          role: "SUPER_ADMIN",
          isActive: true,
        });
        await tx.insert(account).values({
          id: crypto.randomUUID(),
          accountId: superAdminId,
          providerId: "credential",
          userId: superAdminId,
          password: superAdminHash,
        });
      });
      createdUserIds.push(superAdminId);

      // 2. Create a COMMITTEE user via createCommitteeUser().
      const committeeEmail = `committee-${runTag}@test.local`;
      const committeePassword = `CommPass_${runTag}!`;
      const committeeUser = await createCommitteeUser(
        {
          actorId: superAdminId,
          input: {
            name: `Panitia Uji ${runTag}`,
            email: committeeEmail,
            password: committeePassword,
          },
        },
        testDb,
      );
      createdUserIds.push(committeeUser.id);
      expect(committeeUser.role).toBe("COMMITTEE");
      expect(committeeUser.isActive).toBe(true);

      // 3. Sign in as COMMITTEE to get a real Better-Auth session cookie.
      const committeeSignInRes = await auth.api.signInEmail({
        body: { email: committeeEmail, password: committeePassword },
        asResponse: true,
      });
      expect(committeeSignInRes.ok).toBe(true);
      const committeeCookie = extractCookieHeader(committeeSignInRes);
      expect(committeeCookie.length).toBeGreaterThan(0);

      const committeeHeaders = new Headers({ cookie: committeeCookie });

      // Verify COMMITTEE can pass requireStaff() while active.
      const staffSession = await requireStaff(committeeHeaders, {
        disableCookieCache: true,
      });
      expect(staffSession.user.id).toBe(committeeUser.id);

      // 4. Verify COMMITTEE receives HTTP 403 Forbidden on ALL Super Admin routes.
      const fakeParticipantId = crypto.randomUUID();
      const forbiddenResponses = await Promise.all([
        listUsersRoute(
          new NextRequest("http://localhost:3000/api/admin/users", {
            headers: committeeHeaders,
          }),
        ),
        createUserRoute(
          new NextRequest("http://localhost:3000/api/admin/users", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              cookie: committeeCookie,
            },
            body: JSON.stringify({
              name: "Escalated",
              email: `esc-${runTag}@test.local`,
              password: "password123",
            }),
          }),
        ),
        updateUserRoute(
          new NextRequest(
            `http://localhost:3000/api/admin/users/${committeeUser.id}`,
            {
              method: "PATCH",
              headers: {
                "content-type": "application/json",
                cookie: committeeCookie,
              },
              body: JSON.stringify({ name: "Self Edit" }),
            },
          ),
          { params: Promise.resolve({ id: committeeUser.id }) },
        ),
        listAuditLogsRoute(
          new NextRequest("http://localhost:3000/api/admin/audit-logs", {
            headers: committeeHeaders,
          }),
        ),
        correctParticipantRoute(
          new NextRequest(
            `http://localhost:3000/api/admin/participants/${fakeParticipantId}`,
            {
              method: "PATCH",
              headers: {
                "content-type": "application/json",
                cookie: committeeCookie,
              },
              body: JSON.stringify({
                fullName: "Hacked",
                whatsapp: "081234567890",
              }),
            },
          ),
          { params: Promise.resolve({ id: fakeParticipantId }) },
        ),
      ]);

      for (const res of forbiddenResponses) {
        expect(res.status).toBe(403);
      }

      // 5. Sign in as SUPER_ADMIN and verify role injection { role: "SUPER_ADMIN" } is rejected.
      const superSignInRes = await auth.api.signInEmail({
        body: { email: superAdminEmail, password: superAdminPassword },
        asResponse: true,
      });
      expect(superSignInRes.ok).toBe(true);
      const superCookie = extractCookieHeader(superSignInRes);

      const injectedEmail = `injected-sa-${runTag}@test.local`;
      const injectionRes = await createUserRoute(
        new NextRequest("http://localhost:3000/api/admin/users", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: superCookie,
          },
          body: JSON.stringify({
            name: "Injected Admin",
            email: injectedEmail,
            password: "password123",
            role: "SUPER_ADMIN",
          }),
        }),
      );
      expect(injectionRes.status).toBe(403);

      const injectedRows = await testDb
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, injectedEmail));
      expect(injectedRows).toHaveLength(0);

      // Also verify updateAdminUser() forbids promoting COMMITTEE -> SUPER_ADMIN.
      await expect(
        updateAdminUser(
          {
            targetUserId: committeeUser.id,
            actorId: superAdminId,
            input: { role: "SUPER_ADMIN" },
          },
          testDb,
        ),
      ).rejects.toThrow(ForbiddenError);

      // 6. Deactivate COMMITTEE account -> verify instant session revocation in DB and auth guard.
      const sessionsBefore = await testDb
        .select({ id: session.id })
        .from(session)
        .where(eq(session.userId, committeeUser.id));
      expect(sessionsBefore.length).toBeGreaterThan(0);

      const deactivated = await updateAdminUser(
        {
          targetUserId: committeeUser.id,
          actorId: superAdminId,
          input: { isActive: false },
        },
        testDb,
      );
      expect(deactivated.user.isActive).toBe(false);
      expect(deactivated.sessionsRevoked).toBe(true);

      const sessionsAfter = await testDb
        .select({ id: session.id })
        .from(session)
        .where(eq(session.userId, committeeUser.id));
      expect(sessionsAfter).toHaveLength(0);

      // Immediately rejected by requireStaff() and PII export endpoint even with the previously valid cookie.
      await expect(
        requireStaff(committeeHeaders, { disableCookieCache: true }),
      ).rejects.toThrow(UnauthorizedError);

      const exportAfterDeactivate = await exportParticipantsRoute(
        new NextRequest("http://localhost:3000/api/admin/participants/export", {
          headers: committeeHeaders,
        }),
      );
      expect(exportAfterDeactivate.status).toBe(401);

      const registrantsAfterDeactivate = await listEventRegistrantsRoute(
        new NextRequest(
          `http://localhost:3000/api/admin/events/${crypto.randomUUID()}/registrants`,
          { headers: committeeHeaders },
        ),
        { params: Promise.resolve({ id: crypto.randomUUID() }) },
      );
      expect(registrantsAfterDeactivate.status).toBe(401);
    }, 30000);

    it("normalizes participant corrections, rejects WA/NIM collisions with 409 Conflict, and logs before/after to audit_logs", async () => {
      const actorId = createdUserIds[0]!;
      const randDigits = String(Math.floor(1000000 + Math.random() * 8999999));

      const [p1, p2] = await testDb
        .insert(participants)
        .values([
          {
            fullName: "Peserta Typo Satu",
            whatsapp: `62851${randDigits}`,
            nim: `2214${runTag.toUpperCase()}1`,
            email: `p1-${runTag}@ubd.ac.id`,
            institution: "Universitas Bina Darma",
            prodi: "Teknik Informatika",
          },
          {
            fullName: "Peserta Existing Dua",
            whatsapp: `62852${randDigits}`,
            nim: `2214${runTag.toUpperCase()}2`,
            email: `p2-${runTag}@ubd.ac.id`,
            institution: "Universitas Bina Darma",
            prodi: "Sistem Informasi",
          },
        ])
        .returning({ id: participants.id, whatsapp: participants.whatsapp, nim: participants.nim });

      createdParticipantIds.push(p1!.id, p2!.id);

      // Valid correction with unnormalized inputs
      const newRawWa = `0853-${randDigits.slice(0, 3)}-${randDigits.slice(3)}`;
      const expectedCanonicalWa = `62853${randDigits}`;
      const newRawNim = `  23-14-${runTag}  `;
      const expectedCanonicalNim = `2314${runTag.toUpperCase()}`;

      const corrected = await correctParticipantIdentity(
        {
          participantId: p1!.id,
          actorId,
          input: {
            fullName: "  Peserta   Diperbaiki  ",
            whatsapp: newRawWa,
            nim: newRawNim,
            email: `  FIXED-${runTag}@UBD.AC.ID `,
            institution: "Universitas Bina Darma",
            prodi: "Ilmu Komputer",
            reason: "Koreksi typo NIM dan nomor WA sesuai KTM",
          },
        },
        testDb,
      );

      expect(corrected.fullName).toBe("Peserta Diperbaiki");
      expect(corrected.whatsapp).toBe(expectedCanonicalWa);
      expect(corrected.nim).toBe(expectedCanonicalNim);
      expect(corrected.email).toBe(`fixed-${runTag}@ubd.ac.id`);

      // Verify audit_logs entry recorded exact before & after snapshot
      const [auditRow] = await testDb
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "PARTICIPANT_CORRECTED"),
            eq(auditLogs.entityId, p1!.id),
          ),
        )
        .orderBy(desc(auditLogs.createdAt))
        .limit(1);

      expect(auditRow).toBeDefined();
      const meta = auditRow!.metadata as {
        before?: Record<string, unknown>;
        after?: Record<string, unknown>;
        reason?: string;
      };
      expect(meta.before?.whatsapp).toBe(p1!.whatsapp);
      expect(meta.before?.nim).toBe(p1!.nim);
      expect(meta.after?.whatsapp).toBe(expectedCanonicalWa);
      expect(meta.after?.nim).toBe(expectedCanonicalNim);
      expect(meta.reason).toBe("Koreksi typo NIM dan nomor WA sesuai KTM");

      // Collision with p2's WhatsApp -> 409 Conflict
      await expect(
        correctParticipantIdentity(
          {
            participantId: p1!.id,
            actorId,
            input: {
              fullName: "Peserta Diperbaiki",
              whatsapp: p2!.whatsapp,
              nim: expectedCanonicalNim,
              email: `fixed-${runTag}@ubd.ac.id`,
              institution: "Universitas Bina Darma",
              prodi: "Ilmu Komputer",
            },
          },
          testDb,
        ),
      ).rejects.toThrow(ConflictError);

      // Collision with p2's NIM -> 409 Conflict
      await expect(
        correctParticipantIdentity(
          {
            participantId: p1!.id,
            actorId,
            input: {
              fullName: "Peserta Diperbaiki",
              whatsapp: expectedCanonicalWa,
              nim: p2!.nim,
              email: `fixed-${runTag}@ubd.ac.id`,
              institution: "Universitas Bina Darma",
              prodi: "Ilmu Komputer",
            },
          },
          testDb,
        ),
      ).rejects.toThrow(ConflictError);

      // Verify listAuditLogs() filter & pagination finds the logged entry
      const auditListing = await listAuditLogs(
        {
          action: "PARTICIPANT_CORRECTED",
          actorId,
          page: 1,
          limit: 10,
        },
        testDb,
      );
      expect(auditListing.totalCount).toBeGreaterThanOrEqual(1);
      expect(auditListing.items.some((item) => item.entityId === p1!.id)).toBe(
        true,
      );
    }, 30000);
  },
);
