"use client";

import { Download, Loader2, RotateCcw, Search } from "lucide-react";
import * as React from "react";
import { CopyWaButton } from "@/components/admin/copy-wa-button";
import { Input } from "@/components/ui/input";
import type { EventStatus } from "@/db/schema";
import type { RetentionSegment } from "@/lib/services/retention";
import { cn } from "@/lib/utils";

export interface SerializedRetentionEvent {
  id: string;
  slug: string;
  title: string;
  status: EventStatus;
  eventDateIso: string;
}

export interface SerializedRetentionParticipant {
  id: string;
  nim: string | null;
  whatsapp: string;
  fullName: string;
  email: string;
  institution: string | null;
  prodi: string | null;
  totalValidEvents: number;
  isActiveInReference: boolean;
  events: Array<{
    eventId: string;
    slug: string;
    title: string;
    status: EventStatus;
    eventDateIso: string;
  }>;
}

interface RetentionTableProps {
  initialReferenceEventId: string | null;
  availableEvents: SerializedRetentionEvent[];
  availableProdis: string[];
  initialParticipants: SerializedRetentionParticipant[];
}

const SEGMENT_PILLS: ReadonlyArray<{
  id: RetentionSegment;
  label: string;
  description: string;
}> = [
  {
    id: "ACTIVE",
    label: "Sudah Daftar",
    description: "Terdaftar pada event acuan",
  },
  {
    id: "LOYALIST",
    label: "Loyalist (≥ 2 Event)",
    description: "Mengikuti minimal 2 event BDCA",
  },
  {
    id: "DROPOFF",
    label: "Belum Daftar Lagi",
    description: "Pernah daftar sebelumnya, belum di event acuan",
  },
  {
    id: "FIRST_TIMER",
    label: "Peserta Baru",
    description: "Baru mengikuti tepat 1 event",
  },
];

export function RetentionTable({
  initialReferenceEventId,
  availableEvents,
  availableProdis,
  initialParticipants,
}: RetentionTableProps) {
  const [selectedSegments, setSelectedSegments] = React.useState<
    RetentionSegment[]
  >([]);
  const [referenceEventId, setReferenceEventId] = React.useState<string>(
    initialReferenceEventId ?? "",
  );
  const [selectedProdi, setSelectedProdi] = React.useState<string>("");
  const [searchInput, setSearchInput] = React.useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = React.useState<string>("");

  const [participants, setParticipants] =
    React.useState<SerializedRetentionParticipant[]>(initialParticipants);
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const isFirstRender = React.useRef(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryString = React.useMemo(() => {
    const params = new URLSearchParams();
    if (selectedSegments.length > 0) {
      params.set("segment", selectedSegments.join(","));
    }
    if (referenceEventId) {
      params.set("eventId", referenceEventId);
    }
    if (selectedProdi) {
      params.set("prodi", selectedProdi);
    }
    if (debouncedSearch) {
      params.set("search", debouncedSearch);
    }
    return params.toString();
  }, [selectedSegments, referenceEventId, selectedProdi, debouncedSearch]);

  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage(null);

    const url = queryString
      ? `/api/admin/participants?${queryString}`
      : "/api/admin/participants";

    fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as {
          data?: {
            participants: Array<{
              id: string;
              nim: string | null;
              whatsapp: string;
              fullName: string;
              email: string;
              institution: string | null;
              prodi: string | null;
              totalValidEvents: number;
              isActiveInReference: boolean;
              events: Array<{
                eventId: string;
                slug: string;
                title: string;
                status: EventStatus;
                eventDate: string;
              }>;
            }>;
          };
          error?: { message?: string };
        } | null;

        if (!res.ok || !body?.data) {
          throw new Error(
            body?.error?.message ?? "Gagal memuat direktori peserta.",
          );
        }

        setParticipants(
          body.data.participants.map((p) => ({
            ...p,
            events: p.events.map((e) => ({
              eventId: e.eventId,
              slug: e.slug,
              title: e.title,
              status: e.status,
              eventDateIso: e.eventDate,
            })),
          })),
        );
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(
          err instanceof Error ? err.message : "Gagal memuat data peserta.",
        );
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [queryString]);

  function toggleSegment(segment: RetentionSegment) {
    setSelectedSegments((prev) =>
      prev.includes(segment)
        ? prev.filter((item) => item !== segment)
        : [...prev, segment],
    );
  }

  function handleResetFilters() {
    setSelectedSegments([]);
    setSelectedProdi("");
    setSearchInput("");
    setDebouncedSearch("");
    setReferenceEventId(initialReferenceEventId ?? "");
  }

  const exportUrl = queryString
    ? `/api/admin/participants/export?${queryString}`
    : "/api/admin/participants/export";

  const hasActiveFilter =
    selectedSegments.length > 0 ||
    selectedProdi !== "" ||
    searchInput.trim() !== "";

  return (
    <div className="space-y-5">
      {/* Filter & Outreach Bar */}
      <div className="space-y-4 rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5">
        {/* Combinable Retention Segment Pills */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
              Filter Segmen Retensi (Bisa Dikombinasikan)
            </p>
            <div
              role="group"
              aria-label="Filter segmen retensi peserta"
              className="flex flex-wrap items-center gap-2"
            >
              {SEGMENT_PILLS.map((pill) => {
                const active = selectedSegments.includes(pill.id);
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    title={pill.description}
                    onClick={() => toggleSegment(pill.id)}
                    className={cn(
                      "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border px-3.5 text-xs font-semibold transition-colors",
                      active
                        ? "border-[var(--accent-deep)] bg-[var(--accent-deep)] text-white"
                        : "border-[var(--line)] bg-white text-[var(--muted-ink)] hover:border-[var(--accent-brand)]/50 hover:text-[var(--ink)]",
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}

              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold text-[var(--muted-ink)] hover:text-[var(--ink)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CopyWaButton
              whatsappNumbers={participants.map((p) => p.whatsapp)}
            />
            <a
              href={exportUrl}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>

        {/* Search, Reference Event, and Prodi Filters */}
        <div className="grid grid-cols-1 gap-3 border-t border-[var(--line)] pt-4 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted-ink)]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama, NIM, No. WA, atau email..."
              className="min-h-[42px] pl-9"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="crm-ref-event" className="sr-only">
              Event Acuan
            </label>
            <select
              id="crm-ref-event"
              value={referenceEventId}
              onChange={(e) => setReferenceEventId(e.target.value)}
              className="flex min-h-[42px] w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)]"
            >
              <option value="">Event Acuan: Event OPEN Terbaru</option>
              {availableEvents.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  Acuan: {evt.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="crm-prodi-filter" className="sr-only">
              Filter Program Studi
            </label>
            <select
              id="crm-prodi-filter"
              value={selectedProdi}
              onChange={(e) => setSelectedProdi(e.target.value)}
              className="flex min-h-[42px] w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)]"
            >
              <option value="">Semua Program Studi</option>
              {availableProdis.map((prodi) => (
                <option key={prodi} value={prodi}>
                  {prodi}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Result Count Header */}
      <div className="flex items-center justify-between text-xs text-[var(--muted-ink)]">
        <p className="tabular-nums">
          Menampilkan{" "}
          <strong className="font-semibold text-[var(--ink)]">
            {participants.length}
          </strong>{" "}
          peserta unik
        </p>
        {isLoading ? (
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-brand)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>Memperbarui...</span>
          </span>
        ) : null}
      </div>

      {/* Master Participants Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        {participants.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--muted-ink)]">
            Tidak ada peserta yang cocok dengan kombinasi filter saat ini.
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
                  <th className="px-4 py-3">Total Event</th>
                  <th className="px-4 py-3">Riwayat Event</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {participants.map((p) => (
                  <tr key={p.id} className="align-top hover:bg-[#f7faff]/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--ink)]">
                        {p.fullName}
                      </p>
                      {p.email ? (
                        <p className="text-xs text-[var(--muted-ink)]">
                          {p.email}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[var(--ink)] tabular-nums">
                      {p.nim ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[var(--ink)] tabular-nums">
                      {p.whatsapp}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--muted-ink)]">
                      <p className="font-medium text-[var(--ink)]">
                        {p.prodi || "Umum / Eksternal"}
                      </p>
                      {p.institution ? <p>{p.institution}</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-bold text-[var(--accent-deep)] tabular-nums">
                      {p.totalValidEvents} Event
                    </td>
                    <td className="px-4 py-3">
                      {p.events.length === 0 ? (
                        <span className="text-xs text-[var(--muted-ink)]">—</span>
                      ) : (
                        <div className="flex max-w-sm flex-wrap gap-1.5">
                          {p.events.map((evt) => (
                            <span
                              key={evt.eventId}
                              className="inline-flex rounded-full border border-[#d5e2f0] bg-[#f7faff] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)]"
                            >
                              {evt.title}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
