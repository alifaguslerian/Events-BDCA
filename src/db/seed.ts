import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { account, events, user } from "./schema";

export const PRODUCTION_SEED_OVERRIDE_FLAG = "--allow-production-seed";

/**
 * Prevents accidental seed execution in production unless an explicit CLI
 * override flag is passed.
 */
export function isProductionEnv(nodeEnv: string | undefined): boolean {
  return nodeEnv?.trim().toLowerCase() === "production";
}

export function assertSeedAllowed(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  argv: readonly string[] = process.argv.slice(2),
): void {
  if (
    isProductionEnv(nodeEnv) &&
    !argv.includes(PRODUCTION_SEED_OVERRIDE_FLAG)
  ) {
    throw new Error(
      `Refusing to run seed in production. Pass ${PRODUCTION_SEED_OVERRIDE_FLAG} explicitly to seed initial SUPER_ADMIN only.`,
    );
  }
}

async function runSeed(): Promise<void> {
  config({ path: ".env.local" });
  config({ path: ".env" });

  const nodeEnv = process.env.NODE_ENV ?? "development";
  const cliArgs = process.argv.slice(2);
  assertSeedAllowed(nodeEnv, cliArgs);

  const databaseUrl =
    process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("Missing DIRECT_URL or DATABASE_URL in environment.");
  }

  const seedEmail = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const seedPassword = process.env.ADMIN_SEED_PASSWORD;

  if (!seedEmail || !seedPassword || seedPassword.length < 8) {
    throw new Error(
      "ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (min 8 chars) must be set to run seed.",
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
    const existingAdmin = await db
      .select({ id: user.id, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.email, seedEmail))
      .limit(1);

    if (existingAdmin.length === 0) {
      const userId = crypto.randomUUID();
      const accountId = crypto.randomUUID();
      const passwordHash = await hashPassword(seedPassword);

      await db.transaction(async (tx) => {
        await tx.insert(user).values({
          id: userId,
          name: "Super Admin BDCA",
          email: seedEmail,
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

      console.log(`Seeded SUPER_ADMIN account: ${seedEmail}`);
    } else {
      console.log(`SUPER_ADMIN account already exists: ${seedEmail}`);
    }

    // Never seed sample events into production, even when override flag is passed.
    if (!isProductionEnv(nodeEnv)) {
      const upcomingDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      const pastDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      await db
        .insert(events)
        .values([
          {
            slug: "bdca-workshop-web-security-101",
            title: "Workshop Web Security 101: OWASP Top 10 Hands-On",
            description:
              "Pelatihan praktik keamanan aplikasi web khusus mahasiswa Universitas Bina Darma. Membahas kerentanan OWASP Top 10 dan teknik mitigasi di sisi backend.",
            eventDate: upcomingDate,
            location: "Lab Jaringan & Keamanan Siber, Kampus Utama UBD",
            audienceType: "CAMPUS_ONLY",
            status: "OPEN",
            maxQuota: 60,
            customFields: [
              {
                id: "laptop_ready",
                label: "Apakah Anda membawa laptop sendiri?",
                type: "select",
                required: true,
                options: ["Ya, membawa laptop", "Belum memiliki laptop"],
              },
            ],
          },
          {
            slug: "bdca-public-talk-linux-hardening",
            title: "BDCA Public Talk: Dasar Linux Server Hardening",
            description:
              "Sesi berbagi terbuka untuk umum mengenai konfigurasi dasar SSH, firewall, dan pemantauan log pada server Linux.",
            eventDate: pastDate,
            location: "Online via Zoom Meeting",
            audienceType: "PUBLIC",
            status: "COMPLETED",
            maxQuota: 150,
            customFields: [],
            recapSummary:
              "Diikuti lebih dari 100 peserta dari berbagai kampus dan komunitas keamanan siber.",
          },
        ])
        .onConflictDoNothing({ target: events.slug });

      console.log("Seeded development sample events (idempotent).");
    }
  } finally {
    await client.end();
  }
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runSeed().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown seed error";
    console.error(`Seed failed: ${message}`);
    process.exitCode = 1;
  });
}
