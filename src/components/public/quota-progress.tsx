import { getQuotaPercentage } from "@/lib/format";
import { cn } from "@/lib/utils";

interface QuotaProgressProps {
  registeredCount: number;
  maxQuota: number | null;
  compact?: boolean;
  className?: string;
}

export function QuotaProgress({
  registeredCount,
  maxQuota,
  compact = false,
  className,
}: QuotaProgressProps) {
  if (maxQuota === null) {
    return (
      <div className={cn("space-y-1", className)}>
        <p className="text-xs font-medium text-[var(--muted-ink)] tabular-nums">
          <span className="font-semibold text-[var(--ink)]">
            {registeredCount} Peserta Terdaftar
          </span>{" "}
          · Kuota Terbuka
        </p>
      </div>
    );
  }

  const remaining = Math.max(0, maxQuota - registeredCount);
  const percentage = getQuotaPercentage(registeredCount, maxQuota);
  const isFull = remaining === 0;

  return (
    <div className={cn(compact ? "space-y-1.5" : "space-y-2", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs tabular-nums">
        <span className="font-semibold text-[var(--ink)]">
          {registeredCount} / {maxQuota} Peserta Terdaftar
        </span>
        <span
          className={cn(
            "font-semibold",
            isFull ? "text-[#b91c1c]" : "text-[#076982]",
          )}
        >
          {isFull ? "Kuota Penuh" : `Sisa ${remaining} slot`}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Keterisian kuota peserta"
        aria-valuenow={registeredCount}
        aria-valuemin={0}
        aria-valuemax={maxQuota}
        className={cn(
          "w-full overflow-hidden rounded-full bg-[#e4eef9]",
          compact ? "h-1.5" : "h-2",
        )}
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            isFull
              ? "bg-[#b91c1c]"
              : "bg-gradient-to-r from-[#0c3687] via-[#0054df] to-[#076982]",
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
