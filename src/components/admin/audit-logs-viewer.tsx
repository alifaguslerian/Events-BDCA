"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Loader2,
  RotateCcw,
  Search,
} from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { UserRole } from "@/db/schema";
import { formatDateTimeWib } from "@/lib/format";

export interface SerializedAuditLogEntry {
  id: string;
  actorId: string;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAtIso: string;
}

export interface AuditLogFilterOptions {
  actions: string[];
  entityTypes: string[];
  actors: Array<{ id: string; name: string; email: string }>;
}

interface AuditLogsViewerProps {
  initialItems: SerializedAuditLogEntry[];
  initialTotalCount: number;
  initialTotalPages: number;
  filterOptions: AuditLogFilterOptions;
}

function getActionBadgeStyle(action: string): string {
  if (
    action.includes("FAILED") ||
    action.includes("DELETED") ||
    action.includes("DEACTIVATED") ||
    action.includes("CANCELLED")
  ) {
    return "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]";
  }
  if (
    action.includes("CORRECTED") ||
    action.includes("PASSWORD") ||
    action.includes("QUOTA")
  ) {
    return "border-[#fde68a] bg-[#fffbeb] text-[#92400e]";
  }
  if (action.includes("CREATED") || action.includes("REACTIVATED")) {
    return "border-[#b7e4f2] bg-[#e1f6fc] text-[#076982]";
  }
  return "border-[#bfd7fa] bg-[#edf5fd] text-[#0c3687]";
}

export function AuditLogsViewer({
  initialItems,
  initialTotalCount,
  initialTotalPages,
  filterOptions,
}: AuditLogsViewerProps) {
  const [items, setItems] =
    React.useState<SerializedAuditLogEntry[]>(initialItems);
  const [totalCount, setTotalCount] = React.useState(initialTotalCount);
  const [totalPages, setTotalPages] = React.useState(initialTotalPages);
  const [page, setPage] = React.useState(1);

  const [actionFilter, setActionFilter] = React.useState("");
  const [entityTypeFilter, setEntityTypeFilter] = React.useState("");
  const [actorFilter, setActorFilter] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");

  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>(
    {},
  );
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const isFirstRender = React.useRef(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage(null);

    const params = new URLSearchParams();
    if (actionFilter) params.set("action", actionFilter);
    if (entityTypeFilter) params.set("entityType", entityTypeFilter);
    if (actorFilter) params.set("actorId", actorFilter);
    if (debouncedSearch) params.set("search", debouncedSearch);
    params.set("page", String(page));
    params.set("limit", "25");

    fetch(`/api/admin/audit-logs?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as {
          data?: {
            items: Array<{
              id: string;
              actorId: string;
              actorName: string | null;
              actorEmail: string | null;
              actorRole: UserRole | null;
              action: string;
              entityType: string;
              entityId: string;
              metadata: Record<string, unknown>;
              createdAt: string;
            }>;
            totalCount: number;
            totalPages: number;
          };
          error?: { message?: string };
        } | null;

        if (!res.ok || !body?.data) {
          throw new Error(
            body?.error?.message ?? "Gagal memuat data audit log.",
          );
        }

        setItems(
          body.data.items.map((row) => ({
            id: row.id,
            actorId: row.actorId,
            actorName: row.actorName,
            actorEmail: row.actorEmail,
            actorRole: row.actorRole,
            action: row.action,
            entityType: row.entityType,
            entityId: row.entityId,
            metadata: row.metadata ?? {},
            createdAtIso: row.createdAt,
          })),
        );
        setTotalCount(body.data.totalCount);
        setTotalPages(body.data.totalPages);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(
          err instanceof Error ? err.message : "Gagal memuat audit log.",
        );
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [actionFilter, entityTypeFilter, actorFilter, debouncedSearch, page]);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleReset() {
    setActionFilter("");
    setEntityTypeFilter("");
    setActorFilter("");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  }

  const hasFilters =
    actionFilter !== "" ||
    entityTypeFilter !== "" ||
    actorFilter !== "" ||
    searchInput.trim() !== "";

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="space-y-3 rounded-xl border border-[var(--line)] bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <label htmlFor="audit-search-input" className="sr-only">
              Cari catatan audit
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted-ink)]"
              aria-hidden="true"
            />
            <Input
              id="audit-search-input"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari aksi, ID entitas, pelaku, atau detail..."
              className="min-h-[44px] pl-9"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="audit-action-filter" className="sr-only">
              Filter Aksi
            </label>
            <Select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Aksi</option>
              {filterOptions.actions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="audit-entity-filter" className="sr-only">
              Filter Entitas
            </label>
            <Select
              id="audit-entity-filter"
              value={entityTypeFilter}
              onChange={(e) => {
                setEntityTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Entitas</option>
              {filterOptions.entityTypes.map((entity) => (
                <option key={entity} value={entity}>
                  {entity}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="audit-actor-filter" className="sr-only">
              Filter Pelaku
            </label>
            <Select
              id="audit-actor-filter"
              value={actorFilter}
              onChange={(e) => {
                setActorFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Pelaku</option>
              {filterOptions.actors.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.name} ({actor.email})
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--muted-ink)]">
          <p className="tabular-nums">
            Total{" "}
            <strong className="font-semibold text-[var(--ink)]">
              {totalCount}
            </strong>{" "}
            catatan audit ditemukan
          </p>

          <div className="flex items-center gap-3">
            {isLoading ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--accent-brand)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Memuat...</span>
              </span>
            ) : null}
            {hasFilters ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 font-semibold text-[var(--ink)] hover:text-[var(--accent-brand)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            ) : null}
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

      {/* Audit Logs Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--muted-ink)]">
            Belum ada catatan audit yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[#f7faff] text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted-ink)]">
                  <th scope="col" className="px-4 py-3">Waktu (WIB)</th>
                  <th scope="col" className="px-4 py-3">Pelaku</th>
                  <th scope="col" className="px-4 py-3">Aksi</th>
                  <th scope="col" className="px-4 py-3">Entitas Target</th>
                  <th scope="col" className="px-4 py-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {items.map((entry) => {
                  const isExpanded = Boolean(expandedIds[entry.id]);
                  const hasMetadata = Object.keys(entry.metadata).length > 0;

                  return (
                    <React.Fragment key={entry.id}>
                      <tr className="align-top hover:bg-[#f7faff]/60">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--muted-ink)] tabular-nums">
                          {formatDateTimeWib(entry.createdAtIso)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-[var(--ink)]">
                            {entry.actorName ?? "Akun Terhapus"}
                          </p>
                          <p className="text-[11px] text-[var(--muted-ink)]">
                            {entry.actorEmail ?? entry.actorId}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getActionBadgeStyle(entry.action)}`}
                          >
                            {entry.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold text-[var(--ink)]">
                            {entry.entityType}
                          </span>
                          <p className="font-mono text-[11px] text-[var(--muted-ink)]">
                            {entry.entityId}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {hasMetadata ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(entry.id)}
                              aria-expanded={isExpanded}
                              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                            >
                              <span>
                                {isExpanded ? "Sembunyikan" : "Lihat Detail"}
                              </span>
                              {isExpanded ? (
                                <ChevronUp
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronDown
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--muted-ink)]">
                              —
                            </span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && hasMetadata ? (
                        <tr className="bg-[#f7faff]">
                          <td colSpan={5} className="px-4 py-3">
                            <pre className="max-h-72 overflow-x-auto rounded-lg border border-[var(--line)] bg-white p-3 font-mono text-xs leading-relaxed text-[var(--ink)]">
                              {JSON.stringify(entry.metadata, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[var(--muted-ink)] tabular-nums">
            Halaman{" "}
            <strong className="font-semibold text-[var(--ink)]">{page}</strong>{" "}
            dari{" "}
            <strong className="font-semibold text-[var(--ink)]">
              {totalPages}
            </strong>
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-3 font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isLoading}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-3 font-semibold text-[var(--ink)] hover:border-[var(--accent-brand)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
