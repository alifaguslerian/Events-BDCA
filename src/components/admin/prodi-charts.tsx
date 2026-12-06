"use client";

import { BarChart3, Loader2 } from "lucide-react";
import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ProdiAnalyticsResult } from "@/lib/services/analytics";

const BDCA_CHART_COLORS = [
  "#164fc2",
  "#0c3687",
  "#007891",
  "#2563eb",
  "#0891b2",
  "#64748b",
  "#94a3b8",
] as const;

export interface AnalyticsEventOption {
  id: string;
  title: string;
}

interface ProdiChartsProps {
  initialData: ProdiAnalyticsResult;
  events: AnalyticsEventOption[];
}

function truncateAxisLabel(label: string, max = 22): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

export function ProdiCharts({ initialData, events }: ProdiChartsProps) {
  const [selectedEventId, setSelectedEventId] = React.useState<string>(
    initialData.eventId ?? "all",
  );
  const [analytics, setAnalytics] =
    React.useState<ProdiAnalyticsResult>(initialData);
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleEventChange(nextEventId: string) {
    setSelectedEventId(nextEventId);
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const query =
        nextEventId === "all"
          ? ""
          : `?eventId=${encodeURIComponent(nextEventId)}`;
      const response = await fetch(`/api/admin/analytics/prodi${query}`, {
        cache: "no-store",
      });
      const body = (await response.json().catch(() => null)) as {
        data?: ProdiAnalyticsResult;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.data) {
        setErrorMessage(
          body?.error?.message ?? "Gagal memuat analitik program studi.",
        );
        return;
      }

      setAnalytics(body.data);
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server untuk memuat analitik.");
    } finally {
      setIsLoading(false);
    }
  }

  const barData = analytics.items.slice(0, 10);
  const barChartHeight = Math.max(240, barData.length * 40 + 36);

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
            Sebaran Program Studi / Jurusan
          </h2>
          <p className="text-xs text-[var(--muted-ink)]">
            Agregasi otomatis pendaftar valid (tidak termasuk event dibatalkan).
          </p>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <label
            htmlFor="analytics-event-filter"
            className="shrink-0 text-xs font-semibold text-[var(--muted-ink)]"
          >
            Filter Event:
          </label>
          <select
            id="analytics-event-filter"
            value={selectedEventId}
            onChange={(e) => handleEventChange(e.target.value)}
            disabled={isLoading}
            className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)] disabled:opacity-60 sm:w-auto sm:min-w-[200px] sm:max-w-xs"
          >
            <option value="all">Semua Event</option>
            {events.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.title}
              </option>
            ))}
          </select>
          {isLoading ? (
            <Loader2
              className="h-4 w-4 animate-spin text-[var(--accent-brand)]"
              aria-label="Memuat data"
            />
          ) : null}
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

      {analytics.totalRegistrations === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--line)] bg-white px-6 py-12 text-center">
          <BarChart3
            className="h-8 w-8 text-[var(--muted-ink)]/60"
            aria-hidden="true"
          />
          <p className="mt-3 font-display text-base font-bold text-[var(--ink)]">
            Belum ada data pendaftar
          </p>
          <p className="mt-1 max-w-md text-sm text-[var(--muted-ink)]">
            Diagram sebaran program studi akan tampil otomatis setelah peserta
            mendaftar pada event ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Card 1: Donut Chart */}
          <div className="rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <div className="mb-4">
              <h3 className="font-display text-base font-bold text-[var(--ink)]">
                Proporsi Program Studi
              </h3>
              <p className="text-xs text-[var(--muted-ink)]">
                Top 6 program studi dengan persentase terhadap total pendaftar.
              </p>
            </div>

            <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
              <div className="relative h-[240px] w-full sm:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.donutItems}
                      dataKey="count"
                      nameKey="prodi"
                      cx="50%"
                      cy="50%"
                      innerRadius="58%"
                      outerRadius="85%"
                      paddingAngle={2}
                      stroke="#ffffff"
                      strokeWidth={2}
                    >
                      {analytics.donutItems.map((entry, index) => (
                        <Cell
                          key={entry.prodi}
                          fill={
                            BDCA_CHART_COLORS[
                              index % BDCA_CHART_COLORS.length
                            ]
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [`${value} peserta`, "Jumlah"]}
                      wrapperStyle={{ zIndex: 20 }}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#d5e2f0",
                        borderRadius: "0.6rem",
                        fontSize: "0.75rem",
                        color: "#101b31",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Centered Total Overlay */}
                <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                    {analytics.totalRegistrations}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--muted-ink)]">
                    Total Pendaftar
                  </span>
                </div>
              </div>

              <ul className="space-y-2.5 sm:col-span-6">
                {analytics.donutItems.map((item, index) => (
                  <li
                    key={item.prodi}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            BDCA_CHART_COLORS[
                              index % BDCA_CHART_COLORS.length
                            ],
                        }}
                        aria-hidden="true"
                      />
                      <span
                        className="truncate font-medium text-[var(--ink)]"
                        title={item.prodi}
                      >
                        {item.prodi}
                      </span>
                    </div>
                    <span className="shrink-0 font-semibold text-[var(--muted-ink)] tabular-nums">
                      {item.count} ({item.percentage}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Card 2: Horizontal Bar Chart */}
          <div className="rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <div className="mb-4">
              <h3 className="font-display text-base font-bold text-[var(--ink)]">
                Perbandingan Jumlah Pendaftar
              </h3>
              <p className="text-xs text-[var(--muted-ink)]">
                Jumlah pendaftar per program studi (urutan terbanyak).
              </p>
            </div>

            <div style={{ height: barChartHeight }} className="w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#e6effa"
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: "#485e7d", fontSize: 12 }}
                    axisLine={{ stroke: "#d5e2f0" }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="prodi"
                    width={136}
                    tickFormatter={(val: string) => truncateAxisLabel(val, 20)}
                    tick={{ fill: "#101b31", fontSize: 12, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} peserta`, "Pendaftar"]}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#d5e2f0",
                      borderRadius: "0.6rem",
                      fontSize: "0.75rem",
                      color: "#101b31",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="#164fc2"
                    radius={[0, 6, 6, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
