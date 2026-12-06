import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { account, eventRegistrations, events, participants, user } from "./schema";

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
                id: "attendance_commitment",
                label: "Siap hadir pada tanggal event?",
                type: "select",
                required: true,
                options: ["Siap"],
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

      // Seed realistic idempotent participants & registrations across prodis and retention segments.
      const sampleParticipants = [
        // ACTIVE + LOYALIST (joined both OPEN workshop & COMPLETED public talk)
        {
          whatsapp: "6281271000101",
          nim: "221420001",
          fullName: "Rizky Pratama Putra",
          email: "rizky.pratama@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Teknik Informatika",
          events: ["bdca-workshop-web-security-101", "bdca-public-talk-linux-hardening"],
        },
        {
          whatsapp: "6281271000102",
          nim: "221420014",
          fullName: "Nadia Rahmawati",
          email: "nadia.rahma@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Sistem Informasi",
          events: ["bdca-workshop-web-security-101", "bdca-public-talk-linux-hardening"],
        },
        {
          whatsapp: "6281271000103",
          nim: "231420022",
          fullName: "Dimas Arya Saputra",
          email: "dimas.arya@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Teknik Informatika",
          events: ["bdca-workshop-web-security-101", "bdca-public-talk-linux-hardening"],
        },
        // ACTIVE + FIRST_TIMER (joined OPEN workshop only)
        {
          whatsapp: "6281271000104",
          nim: "241420031",
          fullName: "Siti Aisyah Lestari",
          email: "siti.aisyah@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Teknik Informatika",
          events: ["bdca-workshop-web-security-101"],
        },
        {
          whatsapp: "6281271000105",
          nim: "231410045",
          fullName: "Fajar Ramadhan",
          email: "fajar.ramadhan@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Manajemen",
          events: ["bdca-workshop-web-security-101"],
        },
        {
          whatsapp: "6281271000106",
          nim: "241430018",
          fullName: "Putri Wulandari",
          email: "putri.wulandari@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Ilmu Komunikasi",
          events: ["bdca-workshop-web-security-101"],
        },
        // DROPOFF + FIRST_TIMER (joined COMPLETED public talk only, not in OPEN yet)
        {
          whatsapp: "6281271000107",
          nim: "221420088",
          fullName: "Muhammad Iqbal Hakim",
          email: "iqbal.hakim@ubd.ac.id",
          institution: "Universitas Bina Darma",
          prodi: "Sistem Informasi",
          events: ["bdca-public-talk-linux-hardening"],
        },
        {
          whatsapp: "6281271000108",
          nim: null,
          fullName: "Bagas Kurniawan",
          email: "bagas.kurniawan@gmail.com",
          institution: "Universitas Sriwijaya",
          prodi: null,
          events: ["bdca-public-talk-linux-hardening"],
        },
        {
          whatsapp: "6281271000109",
          nim: null,
          fullName: "Aulia Zahra",
          email: "aulia.zahra@gmail.com",
          institution: "SMK Negeri 2 Palembang",
          prodi: null,
          events: ["bdca-public-talk-linux-hardening"],
        },
      ] as const;

      await db
        .insert(participants)
        .values(
          sampleParticipants.map((p) => ({
            whatsapp: p.whatsapp,
            nim: p.nim,
            fullName: p.fullName,
            email: p.email,
            institution: p.institution,
            prodi: p.prodi,
          })),
        )
        .onConflictDoNothing({ target: participants.whatsapp });

      const [seededEvents, seededParticipants] = await Promise.all([
        db
          .select({ id: events.id, slug: events.slug })
          .from(events)
          .where(
            inArray(events.slug, [
              "bdca-workshop-web-security-101",
              "bdca-public-talk-linux-hardening",
            ]),
          ),
        db
          .select({ id: participants.id, whatsapp: participants.whatsapp })
          .from(participants)
          .where(
            inArray(
              participants.whatsapp,
              sampleParticipants.map((p) => p.whatsapp),
            ),
          ),
      ]);

      const eventIdBySlug = new Map(seededEvents.map((e) => [e.slug, e.id]));
      const participantIdByWa = new Map(
        seededParticipants.map((p) => [p.whatsapp, p.id]),
      );

      const registrationRows: Array<{
        eventId: string;
        participantId: string;
        customAnswers: schema.CustomAnswerSnapshot[];
      }> = [];

      for (const p of sampleParticipants) {
        const participantId = participantIdByWa.get(p.whatsapp);
        if (!participantId) continue;
        for (const slug of p.events) {
          const eventId = eventIdBySlug.get(slug);
          if (!eventId) continue;
          registrationRows.push({
            eventId,
            participantId,
            customAnswers:
              slug === "bdca-workshop-web-security-101"
                ? [
                    {
                      fieldId: "attendance_commitment",
                      label: "Siap hadir pada tanggal event?",
                      value: "Siap",
                    },
                  ]
                : [],
          });
        }
      }

      if (registrationRows.length > 0) {
        await db
          .insert(eventRegistrations)
          .values(registrationRows)
          .onConflictDoNothing({
            target: [
              eventRegistrations.eventId,
              eventRegistrations.participantId,
            ],
          });
      }

      console.log(
        `Seeded ${sampleParticipants.length} development sample participants & ${registrationRows.length} registrations (idempotent).`,
      );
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
