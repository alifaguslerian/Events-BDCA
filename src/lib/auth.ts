import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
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
import { ForbiddenError } from "@/lib/errors";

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
  session: {
    // Signed cookie cache avoids a remote DB roundtrip on every RSC navigation.
    // Sensitive write routes and requireSuperAdmin() bypass this cache via disableCookieCache: true.
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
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
 * Per-request React cache deduplicator for RSC session lookups so calling
 * requireStaff() in both layout.tsx and page.tsx executes only once per request.
 */
const getRequestSession = cache(async (disableCookieCache: boolean) => {
  const resolvedHeaders = await headers();
  return auth.api.getSession({
    headers: resolvedHeaders,
    ...(disableCookieCache ? { query: { disableCookieCache: true } } : {}),
  });
});

export interface RequireStaffOptions {
  /**
   * Bypass Better-Auth signed cookie cache and verify directly against PostgreSQL.
   * Always set to true on sensitive write/mutation handlers.
   */
  disableCookieCache?: boolean;
}

/**
 * Server-side guard for any admin page or /api/admin/* route.
 * Allows active COMMITTEE and SUPER_ADMIN accounts.
 */
export async function requireStaff(
  requestHeaders?: Headers,
  options?: RequireStaffOptions,
): Promise<StaffSession> {
  const disableCookieCache = options?.disableCookieCache ?? false;

  const rawSession = requestHeaders
    ? await auth.api.getSession({
        headers: requestHeaders,
        ...(disableCookieCache ? { query: { disableCookieCache: true } } : {}),
      })
    : await getRequestSession(disableCookieCache);

  return assertStaffSession(rawSession as RawSessionLike | null);
}

/**
 * Server Component page/layout guard that redirects unauthenticated or
 * inactive/unauthorized visitors to /admin/login. Deduplicated per request
 * via React.cache so calling it in both layout.tsx and page.tsx is free.
 */
export async function requireStaffOrRedirect(): Promise<StaffSession> {
  try {
    return await requireStaff();
  } catch {
    redirect("/admin/login");
  }
}

/**
 * Server-side guard for SUPER_ADMIN-only pages and /api/admin/* routes
 * (user management, audit logs, and master participant edits/deletions).
 * Always bypasses cookie cache to verify active SUPER_ADMIN status in DB.
 */
export async function requireSuperAdmin(
  requestHeaders?: Headers,
): Promise<StaffSession> {
  const rawSession = requestHeaders
    ? await auth.api.getSession({
        headers: requestHeaders,
        query: { disableCookieCache: true },
      })
    : await getRequestSession(true);

  return assertSuperAdminSession(rawSession as RawSessionLike | null);
}

/**
 * Server Component page guard for SUPER_ADMIN-only pages (/admin/users, /admin/audit-logs).
 * Always bypasses cookie cache. Redirects unauthenticated visitors to /admin/login
 * and COMMITTEE users cleanly back to /admin.
 */
export async function requireSuperAdminOrRedirect(): Promise<StaffSession> {
  try {
    return await requireSuperAdmin();
  } catch (error) {
    if (error instanceof ForbiddenError) {
      redirect("/admin");
    }
    redirect("/admin/login");
  }
}
