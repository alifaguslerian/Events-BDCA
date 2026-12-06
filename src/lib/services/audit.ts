import { db as defaultDb } from "@/db";
import { auditLogs } from "@/db/schema";
import type { AppDatabase } from "@/lib/services/rate-limit";

type AuditDbExecutor = Pick<AppDatabase, "insert">;

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|cookie|authorization|apikey|api_key|session/i;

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

    if (value instanceof Date) {
      sanitized[key] = value.toISOString();
    } else if (Array.isArray(value)) {
      sanitized[key] = value.slice(0, 100).map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          return sanitizeAuditMetadata(
            item as Record<string, unknown>,
            depth + 1,
          );
        }
        return item;
      });
    } else if (value && typeof value === "object") {
      sanitized[key] = sanitizeAuditMetadata(
        value as Record<string, unknown>,
        depth + 1,
      );
    } else if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      sanitized[key] = value;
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
