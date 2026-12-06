import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { account, user } from "./schema";

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Production-safe, idempotent bootstrap script that ONLY creates the initial
 * SUPER_ADMIN account from explicit environment variables:
 *   - BOOTSTRAP_ADMIN_EMAIL (required)
 *   - BOOTSTRAP_ADMIN_PASSWORD (required, min 8 chars)
 *   - BOOTSTRAP_ADMIN_NAME (optional, defaults to "Super Admin BDCA")
 *
 * NEVER inserts dummy events, participants, or registrations.
 */
async function runBootstrapAdmin(): Promise<void> {
  // Load local env files only for variables not already provided by the shell.
  config({ path: ".env.local" });
  config({ path: ".env" });

  const databaseUrl =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("Missing DIRECT_URL or DATABASE_URL in environment.");
  }

  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const rawName = process.env.BOOTSTRAP_ADMIN_NAME?.trim().replace(/\s+/g, " ");
  const name = rawName && rawName.length >= 2 ? rawName : "Super Admin BDCA";

  if (!email || !BASIC_EMAIL_REGEX.test(email)) {
    throw new Error(
      "BOOTSTRAP_ADMIN_EMAIL must be set to a valid email address.",
    );
  }

  if (!password || password.length < 8) {
    throw new Error(
      "BOOTSTRAP_ADMIN_PASSWORD must be set and at least 8 characters long.",
    );
  }

  const { hashPassword } = await import("better-auth/crypto");

  const client = postgres(databaseUrl, {
    max: 1,
    prepare: false,
    ssl: "require",
  });
  const db = drizzle(client, { schema });

  try {
    const existing = await db
      .select({ id: user.id, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existing.length > 0) {
      console.log(
        `Bootstrap skipped (idempotent): account already exists for ${email} (role: ${existing[0]!.role}).`,
      );
      return;
    }

    const userId = crypto.randomUUID();
    const accountId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name,
        email,
        emailVerified: true,
        role: "SUPER_ADMIN",
        isActive: true,
      });

      await tx.insert(account).values({
        id: accountId,
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      });
    });

    console.log(
      `Bootstrapped initial SUPER_ADMIN account: ${name} <${email}>.`,
    );
  } finally {
    await client.end();
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runBootstrapAdmin().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : "Unknown bootstrap error";
    console.error(`Bootstrap failed: ${message}`);
    process.exitCode = 1;
  });
}
