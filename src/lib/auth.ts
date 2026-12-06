import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  assertStaffSession,
  assertSuperAdminSession,
  type AuthenticatedUser,
  type RawSessionLike,
  type StaffSession,
} from "@/lib/auth-guards";
import { getServerEnv } from "@/lib/env";

export {
  assertStaffSession,
  assertSuperAdminSession,
  type AuthenticatedUser,
  type RawSessionLike,
  type StaffSession,
};

export const auth = betterAuth({
  secret: getServerEnv().BETTER_AUTH_SECRET,
  baseURL: getServerEnv().BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "COMMITTEE",
        input: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (sessionData) => {
          const [accountUser] = await db
            .select({ isActive: schema.user.isActive })
            .from(schema.user)
            .where(eq(schema.user.id, sessionData.userId))
            .limit(1);

          if (!accountUser?.isActive) {
            return false;
          }

          return { data: sessionData };
        },
      },
    },
  },
  plugins: [nextCookies()],
});

/**
 * Server-side guard for any admin page or /api/admin/* route.
 * Allows active COMMITTEE and SUPER_ADMIN accounts.
 */
export async function requireStaff(
  requestHeaders?: Headers,
): Promise<StaffSession> {
  const resolvedHeaders = requestHeaders ?? (await headers());
  const rawSession = await auth.api.getSession({
    headers: resolvedHeaders,
  });
  return assertStaffSession(rawSession as RawSessionLike | null);
}

/**
 * Server-side guard for SUPER_ADMIN-only pages and /api/admin/* routes
 * (user management, audit logs, and master participant edits/deletions).
 */
export async function requireSuperAdmin(
  requestHeaders?: Headers,
): Promise<StaffSession> {
  const resolvedHeaders = requestHeaders ?? (await headers());
  const rawSession = await auth.api.getSession({
    headers: resolvedHeaders,
  });
  return assertSuperAdminSession(rawSession as RawSessionLike | null);
}
