export default function AdminDashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-52 animate-pulse rounded-lg bg-[#e6effa]" />
          <div className="h-4 w-72 animate-pulse rounded bg-[#eef4fc]" />
        </div>
        <div className="h-11 w-36 animate-pulse rounded-lg bg-[#dce9fc]" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-[var(--line)] bg-white p-5"
          >
            <div className="h-3.5 w-24 animate-pulse rounded bg-[#eef4fc]" />
            <div className="h-8 w-16 animate-pulse rounded-md bg-[#e6effa]" />
            <div className="h-3 w-32 animate-pulse rounded bg-[#f1f6fd]" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-xl border border-[var(--line)] bg-white" />
        <div className="h-72 animate-pulse rounded-xl border border-[var(--line)] bg-white" />
      </div>
    </div>
  );
}
