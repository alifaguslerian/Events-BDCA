"use client";

import dynamic from "next/dynamic";
import type { AnalyticsEventOption } from "@/components/admin/prodi-charts";
import type { ProdiAnalyticsResult } from "@/lib/services/analytics";

const ProdiChartsInner = dynamic(
  () =>
    import("@/components/admin/prodi-charts").then((mod) => mod.ProdiCharts),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="h-6 w-56 animate-pulse rounded bg-[#e6effa]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-[310px] animate-pulse rounded-xl border border-[var(--line)] bg-white" />
          <div className="h-[310px] animate-pulse rounded-xl border border-[var(--line)] bg-white" />
        </div>
      </div>
    ),
  },
);

export function ProdiChartsLazy(props: {
  initialData: ProdiAnalyticsResult;
  events: AnalyticsEventOption[];
}) {
  return <ProdiChartsInner {...props} />;
}
