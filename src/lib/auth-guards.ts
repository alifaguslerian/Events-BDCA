import type { UserRole } from "@/db/schema";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

const STAFF_ROLES: ReadonlySet<UserRole> = new Set([
  "COMMITTEE",
  "SUPER_ADMIN",
]);

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

export interface StaffSession {
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
  };
  user: AuthenticatedUser;
}

export interface RawSessionLike {
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
  };
  user: {
    id: string;
    name: string;
    email: string;
    role?: string | null;
    isActive?: boolean | null;
  };
}

function isUserRole(value: unknown): value is UserRole {
  return value === "COMMITTEE" || value === "SUPER_ADMIN";
}

/**
 * Pure authorization evaluator for staff access (COMMITTEE or SUPER_ADMIN).
 * Blocks unauthenticated requests (401) and inactive or non-staff accounts (403).
 */
export function assertStaffSession(
  rawSession: RawSessionLike | null,
): StaffSession {
  if (!rawSession?.session || !rawSession.user) {
    throw new UnauthorizedError();
  }

  if (rawSession.user.isActive !== true) {
    throw new ForbiddenError(
      "Akun Anda telah dinonaktifkan. Hubungi Super Admin.",
    );
  }

  if (
    !isUserRole(rawSession.user.role) ||
    !STAFF_ROLES.has(rawSession.user.role)
  ) {
    throw new ForbiddenError();
  }

  return {
    session: rawSession.session,
    user: {
      id: rawSession.user.id,
      name: rawSession.user.name,
      email: rawSession.user.email,
      role: rawSession.user.role,
      isActive: true,
    },
  };
}

/**
 * Pure authorization evaluator for SUPER_ADMIN-only access.
 */
export function assertSuperAdminSession(
  rawSession: RawSessionLike | null,
): StaffSession {
  const staff = assertStaffSession(rawSession);

  if (staff.user.role !== "SUPER_ADMIN") {
    throw new ForbiddenError(
      "Hanya Super Admin yang dapat mengakses fitur ini.",
    );
  }

  return staff;
}
