"use client";

import { Download, Search } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { CopyEventLinkButton } from "@/components/admin/copy-event-link-button";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { Input } from "@/components/ui/input";
import type { AudienceType, EventStatus } from "@/db/schema";
import {
  formatEventShortDate,
  formatEventTimeWib,
  getDisplayEventStatus,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SerializedAdminEventRow {
  id: string;
  slug: string;
  title: string;
  eventDateIso: string;
  audienceType: AudienceType;
  status: EventStatus;
  maxQuota: number | null;
  registeredCount: number;
}

type StatusFilter = "ALL" | EventStatus;

const STATUS_FILTERS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: "ALL", label: "Semua" },
  { id: "OPEN", label: "OPEN" },
  { id: "DRAFT", label: "DRAFT" },
  { id: "CLOSED", label: "CLOSED" },
  { id: "COMPLETED", label: "COMPLETED" },
  { id: "CANCELLED", label: "CANCELLED" },
];

export function AdminEventsTable({
  events,
}: {
  events: SerializedAdminEventRow[];
}) {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("ALL");

  const filteredEvents = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((event) => {
      if (statusFilter !== "ALL" && event.status !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        event.title.toLowerCase().includes(q) ||
        event.slug.toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter]);

  return (
    <div className="space-y-4">
      {/* Search + Status Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted-ink)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul atau slug event..."
            className="min-h-[42px] pl-9"
          />
        </div>

        <div
          role="group"
          aria-label="Filter status event"
          className="flex flex-wrap items-center gap-1.5"
        >
          {STATUS_FILTERS.map((option) => {
            const active = statusFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(option.id)}
                className={cn(
                  "inline-flex min-h-[38px] cursor-pointer items-center rounded-full border px-3 text-xs font-semibold transition-colors",
                  active
                    ? "border-[var(--accent-deep)] bg-[var(--accent-deep)] text-white"
                    : "border-[var(--line)] bg-white text-[var(--muted-ink)] hover:border-[var(--accent-brand)]/50 hover:text-[var(--ink)]",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        {filteredEvents.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--muted-ink)]">
            {events.length === 0
              ? "Belum ada event di database. Klik Buat Event Baru untuk menambahkan kegiatan pertama."
              : "Tidak ada event yang cocok dengan pencarian atau filter status."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-[var(--line)] bg-[#f7faff] text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted-ink)]">
                  <th className="px-4 py-3">Judul &amp; Slug</th>
                  <th className="px-4 py-3">Jadwal</th>
                  <th className="px-4 py-3">Audiens</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Pendaftar</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredEvents.map((event) => {
                  const eventDate = new Date(event.eventDateIso);
                  return (
                    <tr key={event.id} className="hover:bg-[#f7faff]/60">
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/admin/events/${event.id}`}
                          className="font-semibold text-[var(--ink)] hover:text-[var(--accent-brand)]"
                        >
                          {event.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-[var(--muted-ink)]">
                          /events/{event.slug}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[var(--muted-ink)] tabular-nums">
                        <p className="font-medium text-[var(--ink)]">
                          {formatEventShortDate(eventDate)}
                        </p>
                        <p>{formatEventTimeWib(eventDate)}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <AudienceBadge audienceType={event.audienceType} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <EventStatusBadge
                          status={getDisplayEventStatus(event.status)}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold text-[var(--ink)] tabular-nums">
                        {event.registeredCount}
                        {event.maxQuota !== null ? ` / ${event.maxQuota}` : ""}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <CopyEventLinkButton slug={event.slug} size="sm" />
                          <a
                            href={`/api/admin/events/${event.id}/export`}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                          >
                            <Download
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>CSV</span>
                          </a>
                          <Link
                            href={`/admin/events/${event.id}`}
                            className="inline-flex min-h-[36px] items-center rounded-lg bg-[var(--surface-tinted)] px-3 text-xs font-semibold text-[var(--accent-deep)] hover:bg-[#dce9fc]"
                          >
                            Kelola
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
