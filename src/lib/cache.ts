import { revalidateTag, unstable_cache } from "next/cache";
import {
  getDashboardKpis,
  getProdiAnalytics,
} from "@/lib/services/analytics";
import { listAdminEvents } from "@/lib/services/events";
import { getRetentionParticipants } from "@/lib/services/retention";

export const ADMIN_CACHE_TAGS = {
  DASHBOARD: "admin-dashboard",
  EVENTS: "admin-events",
  ANALYTICS: "admin-analytics",
  PARTICIPANTS: "admin-participants",
} as const;

const ADMIN_CACHE_REVALIDATE_SECONDS = 30;

/**
 * Server-cached admin read helpers.
 * SECURITY: Always call ONLY after requireStaff() has verified staff access.
 */
export const getCachedDashboardKpis = unstable_cache(
  async () => getDashboardKpis(),
  ["admin-dashboard-kpis"],
  {
    revalidate: ADMIN_CACHE_REVALIDATE_SECONDS,
    tags: [
      ADMIN_CACHE_TAGS.DASHBOARD,
      ADMIN_CACHE_TAGS.EVENTS,
      ADMIN_CACHE_TAGS.PARTICIPANTS,
    ],
  },
);

export const getCachedAdminEvents = unstable_cache(
  async () => listAdminEvents(),
  ["admin-events-list"],
  {
    revalidate: ADMIN_CACHE_REVALIDATE_SECONDS,
    tags: [ADMIN_CACHE_TAGS.EVENTS, ADMIN_CACHE_TAGS.PARTICIPANTS],
  },
);

export function getCachedProdiAnalytics(eventId: string | null = null) {
  const scopeKey = eventId ?? "all";
  return unstable_cache(
    async () => getProdiAnalytics({ eventId }),
    ["admin-prodi-analytics", scopeKey],
    {
      revalidate: ADMIN_CACHE_REVALIDATE_SECONDS,
      tags: [
        ADMIN_CACHE_TAGS.ANALYTICS,
        ADMIN_CACHE_TAGS.EVENTS,
        ADMIN_CACHE_TAGS.PARTICIPANTS,
      ],
    },
  )();
}

export const getCachedDefaultRetentionParticipants = unstable_cache(
  async () => getRetentionParticipants(),
  ["admin-retention-default"],
  {
    revalidate: ADMIN_CACHE_REVALIDATE_SECONDS,
    tags: [ADMIN_CACHE_TAGS.PARTICIPANTS, ADMIN_CACHE_TAGS.EVENTS],
  },
);

/**
 * Immediately expires all admin dashboard/CRM server cache tags after any
 * event mutation, registration cancellation, or new public registration.
 */
export function invalidateAdminCacheTags(): void {
  revalidateTag(ADMIN_CACHE_TAGS.DASHBOARD, { expire: 0 });
  revalidateTag(ADMIN_CACHE_TAGS.EVENTS, { expire: 0 });
  revalidateTag(ADMIN_CACHE_TAGS.ANALYTICS, { expire: 0 });
  revalidateTag(ADMIN_CACHE_TAGS.PARTICIPANTS, { expire: 0 });
}
