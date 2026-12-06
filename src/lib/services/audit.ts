import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db as defaultDb } from "@/db";
import { auditLogs, type UserRole, user } from "@/db/schema";
import type { AppDatabase } from "@/lib/services/rate-limit";

type AuditDbExecutor = Pick<AppDatabase, "insert">;

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|cookie|authorization|apikey|api_key|session/i;

function sanitizeAuditValue(value: unknown, depth: number): unknown {
  if (depth > 5) {
    return undefined;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 100)
      .map((item) => sanitizeAuditValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (value && typeof value === "object") {
    return sanitizeAuditMetadata(value as Record<string, unknown>, depth + 1);
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return value;
  }
  return undefined;
}

/**
 * Recursively strips sensitive keys so secrets, tokens, passwords, and cookies
 * are never persisted into audit_logs.
 */
export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined,
  depth = 0,
): Record<string, unknown> {
  if (!input || depth > 5) {
    return {};
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }

    const cleaned = sanitizeAuditValue(value, depth);
    if (cleaned !== undefined) {
      sanitized[key] = cleaned;
    }
  }

  return sanitized;
}

export interface WriteAuditLogParams {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

/**
 * Centralized audit log writer. Accepts a transaction (`tx`) or root `db` so
 * audit entries can commit atomically alongside admin mutations.
 */
export async function writeAuditLog(
  params: WriteAuditLogParams,
  executor: AuditDbExecutor = defaultDb,
): Promise<void> {
  await executor.insert(auditLogs).values({
    actorId: params.actorId,
    action: params.action.slice(0, 100),
    entityType: params.entityType.slice(0, 50),
    entityId: params.entityId.slice(0, 100),
    metadata: sanitizeAuditMetadata(params.metadata),
  });
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface ListAuditLogsParams {
  action?: string;
  entityType?: string;
  actorId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ListAuditLogsResult {
  items: AuditLogEntry[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  filterOptions: {
    actions: string[];
    entityTypes: string[];
    actors: Array<{ id: string; name: string; email: string }>;
  };
}

/**
 * Paginated, filterable query for /admin/audit-logs (SUPER_ADMIN only).
 * Joins actor info from user table without exposing sensitive fields.
 */
export async function listAuditLogs(
  params: ListAuditLogsParams = {},
  db: AppDatabase = defaultDb,
): Promise<ListAuditLogsResult> {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 25));
  const offset = (page - 1) * limit;

  const conditions = [];

  if (params.action?.trim()) {
    conditions.push(eq(auditLogs.action, params.action.trim()));
  }
  if (params.entityType?.trim()) {
    conditions.push(eq(auditLogs.entityType, params.entityType.trim()));
  }
  if (params.actorId?.trim()) {
    conditions.push(eq(auditLogs.actorId, params.actorId.trim()));
  }
  if (params.search?.trim()) {
    const escaped = params.search.trim().replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    conditions.push(
      or(
        ilike(auditLogs.action, pattern),
        ilike(auditLogs.entityType, pattern),
        ilike(auditLogs.entityId, pattern),
        ilike(user.name, pattern),
        ilike(user.email, pattern),
        sql`CAST(${auditLogs.metadata} AS TEXT) ILIKE ${pattern}`,
      ),
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult, rows, distinctActions, distinctEntityTypes, actors] =
    await Promise.all([
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(auditLogs)
        .leftJoin(user, eq(auditLogs.actorId, user.id))
        .where(whereClause),
      db
        .select({
          id: auditLogs.id,
          actorId: auditLogs.actorId,
          actorName: user.name,
          actorEmail: user.email,
          actorRole: user.role,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          entityId: auditLogs.entityId,
          metadata: auditLogs.metadata,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(user, eq(auditLogs.actorId, user.id))
        .where(whereClause)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(limit)
        .offset(offset),
      db
        .selectDistinct({ action: auditLogs.action })
        .from(auditLogs)
        .orderBy(asc(auditLogs.action)),
      db
        .selectDistinct({ entityType: auditLogs.entityType })
        .from(auditLogs)
        .orderBy(asc(auditLogs.entityType)),
      db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
        })
        .from(user)
        .orderBy(asc(user.name)),
    ]);

  const totalCount = countResult[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  return {
    items: rows.map((row) => ({
      ...row,
      metadata: sanitizeAuditMetadata(
        (row.metadata ?? {}) as Record<string, unknown>,
      ),
    })),
    totalCount,
    page,
    limit,
    totalPages,
    filterOptions: {
      actions: distinctActions.map((r) => r.action),
      entityTypes: distinctEntityTypes.map((r) => r.entityType),
      actors,
    },
  };
}
