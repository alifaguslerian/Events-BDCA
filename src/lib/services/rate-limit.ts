import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db as defaultDb } from "@/db";
import type * as schema from "@/db/schema";
import { rateLimits } from "@/db/schema";
import { RateLimitError } from "@/lib/errors";

export type AppDatabase = PostgresJsDatabase<typeof schema>;

export const REGISTRATION_RATE_LIMITS = {
  perIp: {
    limit: 10,
    windowSeconds: 10 * 60,
  },
  perIpEvent: {
    limit: 5,
    windowSeconds: 10 * 60,
  },
} as const;

export const LOGIN_RATE_LIMITS = {
  perIp: {
    limit: 25,
    windowSeconds: 15 * 60,
  },
  perIpEmail: {
    limit: 8,
    windowSeconds: 15 * 60,
  },
} as const;

export interface RateLimitCheckOptions {
  key: string;
  limit: number;
  windowSeconds: number;
  db?: AppDatabase;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  resetAt: Date;
  retryAfterSeconds: number;
}

interface UpsertRateLimitRow {
  count: number;
  reset_at: Date | string;
}

/**
 * Produces a fixed-length 32-char SHA-256 hex digest so composite keys
 * (`reg:event:<hash>:<ip>`) can never exceed rate_limits.key varchar(255).
 */
export function hashRateLimitScope(scope: string): string {
  return crypto.createHash("sha256").update(scope).digest("hex").slice(0, 32);
}

/**
 * Atomically increments or resets a rate limit counter in a single PostgreSQL
 * INSERT ... ON CONFLICT DO UPDATE statement using DB server time (NOW()).
 */
export async function checkRateLimit(
  options: RateLimitCheckOptions,
): Promise<RateLimitResult> {
  const database = options.db ?? defaultDb;
  const windowSeconds = Math.max(1, Math.floor(options.windowSeconds));

  const rows = await database.execute(sql`
    INSERT INTO rate_limits ("key", "count", "reset_at")
    VALUES (
      ${options.key},
      1,
      NOW() + (${windowSeconds} * INTERVAL '1 second')
    )
    ON CONFLICT ("key") DO UPDATE
    SET
      "count" = CASE
        WHEN rate_limits."reset_at" <= NOW() THEN 1
        ELSE rate_limits."count" + 1
      END,
      "reset_at" = CASE
        WHEN rate_limits."reset_at" <= NOW() THEN NOW() + (${windowSeconds} * INTERVAL '1 second')
        ELSE rate_limits."reset_at"
      END
    RETURNING "count", "reset_at"
  `);

  const row = rows[0] as unknown as UpsertRateLimitRow | undefined;
  if (!row) {
    throw new Error("Rate limit upsert failed to return a row.");
  }

  const count = Number(row.count);
  const resetAt =
    row.reset_at instanceof Date ? row.reset_at : new Date(row.reset_at);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((resetAt.getTime() - Date.now()) / 1000),
  );

  return {
    allowed: count <= options.limit,
    count,
    limit: options.limit,
    resetAt,
    retryAfterSeconds,
  };
}

/**
 * Deletes expired rows from rate_limits using DB server time.
 * Returns the number of deleted rows.
 */
export async function cleanupExpiredRateLimits(
  database: AppDatabase = defaultDb,
): Promise<number> {
  const deleted = await database
    .delete(rateLimits)
    .where(sql`${rateLimits.resetAt} <= NOW()`)
    .returning({ key: rateLimits.key });

  return deleted.length;
}

/**
 * Extracts client IP safely. Prefers Vercel edge-set `x-vercel-forwarded-for`
 * and `x-real-ip` before falling back to `x-forwarded-for` (assumes edge proxy
 * overwrites client-supplied forwarding headers).
 */
export function extractClientIp(requestHeaders: Headers): string {
  const vercelForwardedFor = requestHeaders.get("x-vercel-forwarded-for");
  if (vercelForwardedFor) {
    const firstIp = vercelForwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp.slice(0, 64);
    }
  }

  const realIp = requestHeaders.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }

  const forwardedFor = requestHeaders.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp.slice(0, 64);
    }
  }

  return "unknown";
}

/**
 * Enforces both per-IP (10 req / 10m) and per-IP+event (5 req / 10m) limits
 * for public registration submissions.
 */
export async function enforceRegistrationRateLimit(params: {
  ip: string;
  eventScope: string;
  db?: AppDatabase;
}): Promise<void> {
  const database = params.db ?? defaultDb;
  const safeIp = params.ip.trim().slice(0, 64) || "unknown";
  const scopeHash = hashRateLimitScope(params.eventScope);

  const ipResult = await checkRateLimit({
    key: `reg:ip:${safeIp}`,
    limit: REGISTRATION_RATE_LIMITS.perIp.limit,
    windowSeconds: REGISTRATION_RATE_LIMITS.perIp.windowSeconds,
    db: database,
  });

  if (!ipResult.allowed) {
    throw new RateLimitError(
      "Terlalu banyak percobaan pendaftaran dari jaringan Anda. Silakan coba lagi beberapa menit lagi.",
      ipResult.retryAfterSeconds,
    );
  }

  const eventResult = await checkRateLimit({
    key: `reg:event:${scopeHash}:${safeIp}`,
    limit: REGISTRATION_RATE_LIMITS.perIpEvent.limit,
    windowSeconds: REGISTRATION_RATE_LIMITS.perIpEvent.windowSeconds,
    db: database,
  });

  if (!eventResult.allowed) {
    throw new RateLimitError(
      "Terlalu banyak percobaan pendaftaran untuk event ini. Silakan coba lagi beberapa menit lagi.",
      eventResult.retryAfterSeconds,
    );
  }
}

/**
 * Enforces dual-key brute-force protection for admin email/password login:
 * - Per IP: 25 attempts / 15m (prevents cross-email spraying without locking campus Wi-Fi)
 * - Per IP + SHA-256(lowercase email): 8 attempts / 15m (never stores plaintext email in rate_limits)
 */
export async function enforceLoginRateLimit(params: {
  ip: string;
  email?: string | null;
  db?: AppDatabase;
}): Promise<void> {
  const database = params.db ?? defaultDb;
  const safeIp = params.ip.trim().slice(0, 64) || "unknown";

  const ipResult = await checkRateLimit({
    key: `auth:login:ip:${safeIp}`,
    limit: LOGIN_RATE_LIMITS.perIp.limit,
    windowSeconds: LOGIN_RATE_LIMITS.perIp.windowSeconds,
    db: database,
  });

  if (!ipResult.allowed) {
    throw new RateLimitError(
      "Terlalu banyak percobaan masuk dari jaringan Anda. Silakan tunggu beberapa menit sebelum mencoba lagi.",
      ipResult.retryAfterSeconds,
    );
  }

  const normalizedEmail = params.email?.trim().toLowerCase();
  if (normalizedEmail) {
    const emailHash = hashRateLimitScope(normalizedEmail);
    const emailResult = await checkRateLimit({
      key: `auth:login:email:${emailHash}:${safeIp}`,
      limit: LOGIN_RATE_LIMITS.perIpEmail.limit,
      windowSeconds: LOGIN_RATE_LIMITS.perIpEmail.windowSeconds,
      db: database,
    });

    if (!emailResult.allowed) {
      throw new RateLimitError(
        "Terlalu banyak percobaan masuk untuk akun ini. Silakan tunggu beberapa menit sebelum mencoba lagi.",
        emailResult.retryAfterSeconds,
      );
    }
  }
}
