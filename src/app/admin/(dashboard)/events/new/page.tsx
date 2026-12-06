import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { EventForm } from "@/components/admin/event-form";
import { requireStaffOrRedirect } from "@/lib/auth";

export default async function AdminCreateEventPage() {
  await requireStaffOrRedirect();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/admin/events"
          className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[var(--muted-ink)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali ke Daftar Event</span>
        </Link>
        <h1 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
          Buat Event Baru
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-ink)]">
          Atur informasi kegiatan, mode audiens, dan pertanyaan tambahan untuk
          form pendaftaran.
        </p>
      </div>

      <EventForm mode="create" />
    </div>
  );
}
