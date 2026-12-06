import crypto from "node:crypto";
import { like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as authPostRoute } from "@/app/api/auth/[...all]/route";
import robots from "@/app/robots";
import * as schema from "@/db/schema";
import { rateLimits } from "@/db/schema";
import { RateLimitError } from "@/lib/errors";
import {
  type AppDatabase,
  enforceLoginRateLimit,
  hashRateLimitScope,
  LOGIN_RATE_LIMITS,
} from "@/lib/services/rate-limit";

const TEST_DB_URL =
  process.env.DATABASE_URL?.trim() || process.env.DIRECT_URL?.trim();

describe("robots.ts anti-indexing rules (unit)", () => {
  it("allows public pages and disallows /admin and /api/", () => {
    const config = robots();
    expect(config.rules).toEqual({
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/"],
    });
  });
});

describe.skipIf(!TEST_DB_URL)(
  "Admin login brute-force rate limiter (Real PostgreSQL)",
  () => {
    const runTag = crypto.randomBytes(4).toString("hex");
    const testIp = `198.51.100.${(parseInt(runTag.slice(0, 2), 16) % 200) + 10}`;
    const testIpRoute = `198.51.101.${(parseInt(runTag.slice(2, 4), 16) % 200) + 10}`;
    let client: ReturnType<typeof postgres>;
    let testDb: AppDatabase;

    beforeAll(() => {
      client = postgres(TEST_DB_URL!, {
        max: 5,
        prepare: false,
        ssl: "require",
      });
      testDb = drizzle(client, { schema });
    });

    afterAll(async () => {
      await testDb
        .delete(rateLimits)
        .where(like(rateLimits.key, `%${testIp}`));
      await testDb
        .delete(rateLimits)
        .where(like(rateLimits.key, `%${testIpRoute}`));
      await client.end();
    });

    it("enforces dual-key limits (8/15m per IP+email without locking campus Wi-Fi, 25/15m per IP) and hashes email", async () => {
      const targetEmail = `target-${runTag}@bidarcyberarmy.org`;
      const otherEmail = `other-${runTag}@bidarcyberarmy.org`;

      // First 8 attempts for targetEmail succeed rate-limit check.
      for (let i = 0; i < LOGIN_RATE_LIMITS.perIpEmail.limit; i++) {
        await enforceLoginRateLimit({
          ip: testIp,
          email: targetEmail.toUpperCase(), // case-insensitive check
          db: testDb,
        });
      }

      // 9th attempt for same IP + email is blocked with RateLimitError (429).
      await expect(
        enforceLoginRateLimit({
          ip: testIp,
          email: targetEmail,
          db: testDb,
        }),
      ).rejects.toThrow(RateLimitError);

      // Verify plaintext email is NOT stored in rate_limits.key (only SHA-256 hash).
      const expectedHash = hashRateLimitScope(targetEmail);
      const rows = await testDb
        .select({ key: rateLimits.key })
        .from(rateLimits)
        .where(like(rateLimits.key, `%${testIp}`));
      expect(rows.some((r) => r.key.includes(targetEmail))).toBe(false);
      expect(
        rows.some((r) => r.key === `auth:login:email:${expectedHash}:${testIp}`),
      ).toBe(true);

      // Campus Wi-Fi anti-lockout: another user on the SAME IP is NOT blocked yet!
      await expect(
        enforceLoginRateLimit({
          ip: testIp,
          email: otherEmail,
          db: testDb,
        }),
      ).resolves.toBeUndefined();

      // Exhaust remaining per-IP quota (25 total across different emails).
      // Already consumed: 9 (targetEmail) + 1 (otherEmail) = 10 per-IP hits.
      for (let i = 10; i < LOGIN_RATE_LIMITS.perIp.limit; i++) {
        await enforceLoginRateLimit({
          ip: testIp,
          email: `spray-${i}-${runTag}@example.com`,
          db: testDb,
        });
      }

      // 26th attempt from same IP is blocked even with a brand-new email.
      await expect(
        enforceLoginRateLimit({
          ip: testIp,
          email: `spray-final-${runTag}@example.com`,
          db: testDb,
        }),
      ).rejects.toThrow(RateLimitError);
    }, 30000);

    it("returns HTTP 429 with Retry-After on POST /api/auth/sign-in/email after 8 failed attempts while keeping non-429 auth errors generic", async () => {
      const email = `brute-${runTag}@example.com`;

      // Pre-fill 7 attempts via service so the 8th hits Better-Auth and 9th hits 429.
      for (let i = 0; i < LOGIN_RATE_LIMITS.perIpEmail.limit - 1; i++) {
        await enforceLoginRateLimit({
          ip: testIpRoute,
          email,
          db: testDb,
        });
      }

      // 8th attempt reaches Better-Auth -> returns 401 (not 429).
      const eighthRes = await authPostRoute(
        new NextRequest("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-real-ip": testIpRoute,
          },
          body: JSON.stringify({
            email,
            password: "wrong-password-123",
          }),
        }),
      );
      expect(eighthRes.status).toBe(401);

      // 9th attempt is blocked by rate limiter -> 429 + Retry-After header.
      const ninthRes = await authPostRoute(
        new NextRequest("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-real-ip": testIpRoute,
          },
          body: JSON.stringify({
            email,
            password: "wrong-password-123",
          }),
        }),
      );
      expect(ninthRes.status).toBe(429);
      expect(Number(ninthRes.headers.get("retry-after"))).toBeGreaterThan(0);
    }, 30000);
  },
);
