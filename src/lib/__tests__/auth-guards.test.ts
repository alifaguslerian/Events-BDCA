import { describe, expect, it } from "vitest";
import {
  assertSeedAllowed,
  PRODUCTION_SEED_OVERRIDE_FLAG,
} from "@/db/seed";
import {
  assertStaffSession,
  assertSuperAdminSession,
  type RawSessionLike,
} from "@/lib/auth-guards";
import { validateEnv } from "@/lib/env";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

function createMockSession(
  overrides: Partial<RawSessionLike["user"]> = {},
): RawSessionLike {
  return {
    session: {
      id: "sess_123",
      userId: "user_123",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
    user: {
      id: "user_123",
      name: "Pengurus BDCA",
      email: "committee@bidarcyberarmy.org",
      role: "COMMITTEE",
      isActive: true,
      ...overrides,
    },
  };
}

describe("auth role guards", () => {
  it("throws UnauthorizedError when session is null", () => {
    expect(() => assertStaffSession(null)).toThrow(UnauthorizedError);
    expect(() => assertSuperAdminSession(null)).toThrow(UnauthorizedError);
  });

  it("allows active COMMITTEE and SUPER_ADMIN via assertStaffSession", () => {
    const committee = assertStaffSession(
      createMockSession({ role: "COMMITTEE", isActive: true }),
    );
    expect(committee.user.role).toBe("COMMITTEE");

    const superAdmin = assertStaffSession(
      createMockSession({ role: "SUPER_ADMIN", isActive: true }),
    );
    expect(superAdmin.user.role).toBe("SUPER_ADMIN");
  });

  it("blocks inactive users even if they hold COMMITTEE or SUPER_ADMIN role", () => {
    expect(() =>
      assertStaffSession(
        createMockSession({ role: "COMMITTEE", isActive: false }),
      ),
    ).toThrow(ForbiddenError);

    expect(() =>
      assertSuperAdminSession(
        createMockSession({ role: "SUPER_ADMIN", isActive: false }),
      ),
    ).toThrow(ForbiddenError);
  });

  it("blocks unknown or missing roles", () => {
    expect(() =>
      assertStaffSession(createMockSession({ role: "GUEST", isActive: true })),
    ).toThrow(ForbiddenError);

    expect(() =>
      assertStaffSession(createMockSession({ role: undefined, isActive: true })),
    ).toThrow(ForbiddenError);
  });

  it("restricts assertSuperAdminSession strictly to active SUPER_ADMIN", () => {
    expect(() =>
      assertSuperAdminSession(
        createMockSession({ role: "COMMITTEE", isActive: true }),
      ),
    ).toThrow(ForbiddenError);

    const result = assertSuperAdminSession(
      createMockSession({ role: "SUPER_ADMIN", isActive: true }),
    );
    expect(result.user.role).toBe("SUPER_ADMIN");
  });
});

describe("validateEnv", () => {
  const validEnv = {
    NODE_ENV: "development",
    DATABASE_URL: "postgresql://user:pass@localhost:6543/postgres?sslmode=require",
    BETTER_AUTH_SECRET: "a".repeat(32),
    BETTER_AUTH_URL: "http://localhost:3000",
  };

  it("accepts valid required environment variables and optional DIRECT_URL", () => {
    const parsed = validateEnv({
      ...validEnv,
      DIRECT_URL: "postgresql://user:pass@localhost:5432/postgres?sslmode=require",
    });
    expect(parsed.DATABASE_URL).toBe(validEnv.DATABASE_URL);
    expect(parsed.DIRECT_URL).toContain(":5432/");
  });

  it("rejects short BETTER_AUTH_SECRET without leaking the secret value", () => {
    const badSecret = "super-secret-short-val";
    expect(() =>
      validateEnv({
        ...validEnv,
        BETTER_AUTH_SECRET: badSecret,
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);

    try {
      validateEnv({ ...validEnv, BETTER_AUTH_SECRET: badSecret });
    } catch (error) {
      expect((error as Error).message).not.toContain(badSecret);
    }
  });

  it("rejects non-postgres DATABASE_URL", () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        DATABASE_URL: "mysql://user:pass@localhost:3306/db",
      }),
    ).toThrow(/DATABASE_URL/);
  });
});

describe("seed production safety guard", () => {
  it("aborts in production without explicit override flag", () => {
    expect(() => assertSeedAllowed("production", [])).toThrow(
      /Refusing to run seed in production/,
    );
  });

  it("allows production seed only when explicit override flag is provided", () => {
    expect(() =>
      assertSeedAllowed("production", [PRODUCTION_SEED_OVERRIDE_FLAG]),
    ).not.toThrow();
  });

  it("allows development and test environments without flags", () => {
    expect(() => assertSeedAllowed("development", [])).not.toThrow();
    expect(() => assertSeedAllowed("test", [])).not.toThrow();
  });
});
