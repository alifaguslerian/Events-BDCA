import crypto from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { account, session, type UserRole, user } from "@/db/schema";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { writeAuditLog } from "@/lib/services/audit";
import type { AppDatabase } from "@/lib/services/rate-limit";
import type {
  CreateCommitteeUserInput,
  UpdateAdminUserInput,
} from "@/lib/validators/admin";

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function extractPgErrorInfo(error: unknown): {
  code?: string;
  constraint?: string;
} {
  if (!error || typeof error !== "object") {
    return {};
  }
  const direct = error as {
    code?: string;
    constraint?: string;
    constraint_name?: string;
    cause?: unknown;
  };
  if (direct.code) {
    return {
      code: direct.code,
      constraint: direct.constraint ?? direct.constraint_name,
    };
  }
  if (direct.cause && typeof direct.cause === "object") {
    return extractPgErrorInfo(direct.cause);
  }
  return {};
}

function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Lists all admin & committee accounts without ever selecting password hashes or tokens.
 */
export async function listAdminUsers(
  db: AppDatabase = defaultDb,
): Promise<AdminUserSummary[]> {
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    })
    .from(user)
    .orderBy(asc(user.role), desc(user.createdAt));
}

/**
 * Creates a new COMMITTEE account using Better-Auth's native password hashing
 * (scrypt). Role is strictly locked to COMMITTEE and cannot be escalated.
 */
export async function createCommitteeUser(
  params: {
    actorId: string;
    input: CreateCommitteeUserInput;
  },
  db: AppDatabase = defaultDb,
): Promise<AdminUserSummary> {
  const normalizedName = collapseSpaces(params.input.name);
  const normalizedEmail = params.input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(params.input.password);

  const userId = crypto.randomUUID();
  const accountId = crypto.randomUUID();

  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(user)
        .values({
          id: userId,
          name: normalizedName,
          email: normalizedEmail,
          emailVerified: true,
          role: "COMMITTEE",
          isActive: true,
        })
        .returning({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        });

      if (!created) {
        throw new Error("Gagal membuat akun panitia.");
      }

      await tx.insert(account).values({
        id: accountId,
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      });

      await writeAuditLog(
        {
          actorId: params.actorId,
          action: "USER_CREATED",
          entityType: "user",
          entityId: created.id,
          metadata: {
            after: {
              name: created.name,
              email: created.email,
              role: created.role,
              isActive: created.isActive,
            },
          },
        },
        tx,
      );

      return created;
    });
  } catch (error) {
    const pg = extractPgErrorInfo(error);
    if (pg.code === "23505" && pg.constraint === "user_email_unique") {
      throw new ConflictError(
        "Alamat email tersebut sudah digunakan oleh akun admin atau panitia lain.",
      );
    }
    throw error;
  }
}

/**
 * Updates an admin/committee account's name, active state, or password.
 * Enforces:
 * - No promotion to SUPER_ADMIN via standard admin endpoints.
 * - Last active SUPER_ADMIN cannot be deactivated or demoted.
 * - Instant session revocation on deactivation, role change, or password reset.
 */
export async function updateAdminUser(
  params: {
    targetUserId: string;
    actorId: string;
    input: UpdateAdminUserInput;
  },
  db: AppDatabase = defaultDb,
): Promise<{ user: AdminUserSummary; sessionsRevoked: boolean }> {
  const newPasswordHash = params.input.newPassword
    ? await hashPassword(params.input.newPassword)
    : undefined;

  return db.transaction(async (tx) => {
    if (params.input.isActive !== undefined || params.input.role !== undefined) {
      // Transaction-scoped advisory lock prevents lock-order deadlocks when
      // multiple SUPER_ADMIN updates run concurrently.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(98421001)`);
    }

    const [existing] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })
      .from(user)
      .where(eq(user.id, params.targetUserId))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Akun admin/panitia tidak ditemukan.");
    }

    if (
      params.input.role === "SUPER_ADMIN" &&
      existing.role !== "SUPER_ADMIN"
    ) {
      throw new ForbiddenError(
        "Promosi akun menjadi SUPER_ADMIN tidak diizinkan melalui sistem ini.",
      );
    }

    const nextName =
      params.input.name !== undefined
        ? collapseSpaces(params.input.name)
        : existing.name;
    const nextIsActive =
      params.input.isActive !== undefined
        ? params.input.isActive
        : existing.isActive;
    const nextRole: UserRole =
      params.input.role !== undefined ? params.input.role : existing.role;

    const isRemovingSuperAdminPrivilege =
      existing.role === "SUPER_ADMIN" &&
      existing.isActive &&
      (!nextIsActive || nextRole !== "SUPER_ADMIN");

    if (isRemovingSuperAdminPrivilege) {
      // Lock all active SUPER_ADMIN rows to prevent concurrent deactivation races.
      const activeSuperAdmins = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.role, "SUPER_ADMIN"), eq(user.isActive, true)))
        .for("update");

      if (activeSuperAdmins.length <= 1) {
        throw new ValidationError(
          "Tidak dapat menonaktifkan atau menurunkan role satu-satunya SUPER_ADMIN aktif.",
        );
      }
    }

    const [updated] = await tx
      .update(user)
      .set({
        name: nextName,
        isActive: nextIsActive,
        role: nextRole,
        updatedAt: new Date(),
      })
      .where(eq(user.id, existing.id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      });

      if (!updated) {
        throw new NotFoundError("Akun admin/panitia tidak ditemukan.");
      }

      if (newPasswordHash) {
      const updatedAccounts = await tx
        .update(account)
        .set({
          password: newPasswordHash,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(account.userId, existing.id),
            eq(account.providerId, "credential"),
          ),
        )
        .returning({ id: account.id });

      if (updatedAccounts.length === 0) {
        await tx.insert(account).values({
          id: crypto.randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: newPasswordHash,
        });
      }
    }

    const shouldRevokeSessions =
      (existing.isActive && nextIsActive === false) ||
      nextRole !== existing.role ||
      Boolean(newPasswordHash);

    let revokedCount = 0;
    if (shouldRevokeSessions) {
      const deletedSessions = await tx
        .delete(session)
        .where(eq(session.userId, existing.id))
        .returning({ id: session.id });
      revokedCount = deletedSessions.length;
    }

    const sessionsRevoked = shouldRevokeSessions && revokedCount > 0;

    let action = "USER_UPDATED";
    if (existing.isActive && !nextIsActive) {
      action = "USER_DEACTIVATED";
    } else if (!existing.isActive && nextIsActive) {
      action = "USER_REACTIVATED";
    } else if (newPasswordHash) {
      action = "USER_PASSWORD_RESET";
    }

    await writeAuditLog(
      {
        actorId: params.actorId,
        action,
        entityType: "user",
        entityId: updated.id,
        metadata: {
          before: {
            name: existing.name,
            email: existing.email,
            role: existing.role,
            isActive: existing.isActive,
          },
          after: {
            name: updated.name,
            email: updated.email,
            role: updated.role,
            isActive: updated.isActive,
          },
          credentialReset: Boolean(newPasswordHash),
          activeAccessRevoked: sessionsRevoked,
        },
      },
      tx,
    );

    return {
      user: updated,
      sessionsRevoked,
    };
  });
}
