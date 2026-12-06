"use client";

import { Download, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { CopyWaButton } from "@/components/admin/copy-wa-button";
import { QuotaProgress } from "@/components/public/quota-progress";
import { Input } from "@/components/ui/input";
import type { CustomAnswerSnapshot } from "@/db/schema";

export interface SerializedRegistrantRow {
  registrationId: string;
  participantId: string;
  fullName: string;
  nim: string | null;
  whatsapp: string;
  email: string;
  prodi: string | null;
  institution: string | null;
  customAnswers: CustomAnswerSnapshot[];
  registeredAtIso: string;
}

interface EventRegistrantsTableProps {
  eventId: string;
  maxQuota: number | null;
  initialRegistrants: SerializedRegistrantRow[];
}

const REG_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

export function EventRegistrantsTable({
  eventId,
  maxQuota,
  initialRegistrants,
}: EventRegistrantsTableProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [cancelledIds, setCancelledIds] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const registrants = React.useMemo(
    () => initialRegistrants.filter((r) => !cancelledIds.has(r.registrationId)),
    [initialRegistrants, cancelledIds],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return registrants;
    }
    return registrants.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        (r.nim?.toLowerCase().includes(q) ?? false) ||
        r.whatsapp.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.prodi?.toLowerCase().includes(q) ?? false) ||
        (r.institution?.toLowerCase().includes(q) ?? false),
    );
  }, [registrants, search]);

  async function handleCancelRegistration(row: SerializedRegistrantRow) {
    const confirmed = window.confirm(
      `Batalkan pendaftaran ${row.fullName} dari event ini?`,
    );
    if (!confirmed) {
      return;
    }

    setCancellingId(row.registrationId);
    setErrorMessage(null);
    try {
      const response = await fetch(
        `/api/admin/events/${eventId}/registrants?registrationId=${encodeURIComponent(row.registrationId)}`,
        { method: "DELETE" },
      );
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(
          body?.error?.message ?? "Gagal membatalkan pendaftaran.",
        );
        return;
      }

      setCancelledIds((prev) => {
        const next = new Set(prev);
        next.add(row.registrationId);
        return next;
      });
      router.refresh();
    } catch {
      setErrorMessage("Koneksi ke server terputus.");
    } finally {
      setCancellingId(null);
    }
  }

  const exportUrl = search.trim()
    ? `/api/admin/events/${eventId}/export?search=${encodeURIComponent(search.trim())}`
    : `/api/admin/events/${eventId}/export`;

  return (
    <section className="space-y-4">
      {/* Compact Quota Summary Bar */}
      <div className="rounded-xl border border-[var(--line)] bg-white p-4">
        <QuotaProgress
          registeredCount={registrants.length}
          maxQuota={maxQuota}
          compact
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted-ink)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIM, WA, prodi..."
            className="min-h-[44px] pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyWaButton whatsappNumbers={filtered.map((r) => r.whatsapp)} />

          <a
            href={exportUrl}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--muted-ink)]">
            {registrants.length === 0
              ? "Belum ada peserta yang mendaftar pada event ini."
              : "Tidak ada pendaftar yang cocok dengan kata kunci pencarian."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-[var(--line)] bg-[#f7faff] text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted-ink)]">
                  <th className="px-4 py-3">Peserta</th>
                  <th className="px-4 py-3">NIM</th>
                  <th className="px-4 py-3">No. WhatsApp</th>
                  <th className="px-4 py-3">Prodi / Instansi</th>
                  <th className="px-4 py-3">Jawaban Tambahan</th>
                  <th className="px-4 py-3">Waktu Daftar</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filtered.map((row) => (
                  <tr
                    key={row.registrationId}
                    className="align-top hover:bg-[#f7faff]/60"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--ink)]">
                        {row.fullName}
                      </p>
                      {row.email ? (
                        <p className="text-xs text-[var(--muted-ink)]">
                          {row.email}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[var(--ink)] tabular-nums">
                      {row.nim ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[var(--ink)] tabular-nums">
                      {row.whatsapp}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--muted-ink)]">
                      <p className="font-medium text-[var(--ink)]">
                        {row.prodi || "Umum / Eksternal"}
                      </p>
                      {row.institution ? <p>{row.institution}</p> : null}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.customAnswers.length === 0 ? (
                        <span className="text-[var(--muted-ink)]">—</span>
                      ) : (
                        <ul className="space-y-1">
                          {row.customAnswers.map((ans) => (
                            <li key={ans.fieldId} className="max-w-xs">
                              <span className="font-medium text-[var(--muted-ink)]">
                                {ans.label}:
                              </span>{" "}
                              <span className="text-[var(--ink)]">
                                {ans.value || "—"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--muted-ink)] tabular-nums">
                      {REG_DATE_FORMATTER.format(new Date(row.registeredAtIso))}{" "}
                      WIB
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleCancelRegistration(row)}
                        disabled={cancellingId === row.registrationId}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-md border border-[#fecaca] bg-white px-2.5 text-xs font-semibold text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {cancellingId === row.registrationId
                            ? "..."
                            : "Batalkan"}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
