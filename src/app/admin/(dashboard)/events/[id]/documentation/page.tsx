import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentationManager } from "@/components/admin/documentation-manager";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { requireStaffOrRedirect } from "@/lib/auth";
import { getDisplayEventStatus } from "@/lib/format";
import { isValidUuid } from "@/lib/http";
import { listEventDocumentations } from "@/lib/services/documentation";
import { getAdminEventById } from "@/lib/services/events";

export const dynamic = "force-dynamic";

interface AdminEventDocumentationPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEventDocumentationPage({
  params,
}: AdminEventDocumentationPageProps) {
  await requireStaffOrRedirect();

  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const [event, docs] = await Promise.all([
    getAdminEventById(id),
    listEventDocumentations(id),
  ]);

  if (!event) {
    notFound();
  }

  const serializedDocs = docs.map((doc) => ({
    id: doc.id,
    imageUrl: doc.imageUrl,
    imagePublicId: doc.imagePublicId,
    caption: doc.caption,
    sortOrder: doc.sortOrder,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            href={`/admin/events/${event.id}`}
            className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-[var(--muted-ink)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Detail Event</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <EventStatusBadge status={getDisplayEventStatus(event.status)} />
            <AudienceBadge audienceType={event.audienceType} />
          </div>

          <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            Dokumentasi &amp; Rekap: {event.title}
          </h1>
        </div>

        {event.status !== "DRAFT" ? (
          <div className="sm:pt-8">
            <Link
              href={`/events/${event.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
            >
              <span>Lihat Halaman Publik</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </div>

      <DocumentationManager
        eventId={event.id}
        initialDocs={serializedDocs}
        initialRecapSummary={event.recapSummary}
        initialMaterialUrl={event.materialUrl}
      />
    </div>
  );
}
