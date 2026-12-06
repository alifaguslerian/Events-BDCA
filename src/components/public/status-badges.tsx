import type { AudienceType } from "@/db/schema";
import { type DisplayEventStatus, getAudienceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<
  DisplayEventStatus,
  { label: string; className: string }
> = {
  OPEN: {
    label: "Pendaftaran Dibuka",
    className: "bg-[#e1f6fc] text-[#076982] border-[#b7e4f2]",
  },
  UPCOMING: {
    label: "Segera Dibuka",
    className: "bg-[#dce9fc] text-[#0c3687] border-[#bfd7fa]",
  },
  DRAFT: {
    label: "Segera Dibuka",
    className: "bg-[#dce9fc] text-[#0c3687] border-[#bfd7fa]",
  },
  CLOSED: {
    label: "Pendaftaran Ditutup",
    className: "bg-[#f1f5f9] text-[#485e7d] border-[#d5e2f0]",
  },
  COMPLETED: {
    label: "Selesai · Arsip",
    className: "bg-[#edf5fd] text-[#164fc2] border-[#c7dcfa]",
  },
  CANCELLED: {
    label: "Dibatalkan",
    className: "bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]",
  },
};

export function EventStatusBadge({
  status,
  className,
}: {
  status: DisplayEventStatus;
  className?: string;
}) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold leading-none",
        style.className,
        className,
      )}
    >
      {style.label}
    </span>
  );
}

export function AudienceBadge({
  audienceType,
  className,
}: {
  audienceType: AudienceType;
  className?: string;
}) {
  const isCampusOnly = audienceType === "CAMPUS_ONLY";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold leading-none",
        isCampusOnly
          ? "border-[#bfd7fa] bg-[#dce9fc] text-[#0c3687]"
          : "border-[#b7e4f2] bg-[#e1f6fc] text-[#007891]",
        className,
      )}
    >
      {getAudienceLabel(audienceType)}
    </span>
  );
}
