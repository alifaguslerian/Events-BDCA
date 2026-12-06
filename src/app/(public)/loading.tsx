export default function PublicHubLoading() {
  return (
    <div className="bdca-container py-6 pb-16">
      <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="aspect-[4/5] w-full animate-pulse bg-[#e6effa] sm:aspect-[16/10] lg:col-span-5 lg:aspect-[4/5]" />
          <div className="space-y-4 p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="h-6 w-48 animate-pulse rounded-full bg-[#e6effa]" />
            <div className="h-9 w-4/5 animate-pulse rounded-lg bg-[#e6effa]" />
            <div className="h-4 w-full animate-pulse rounded bg-[#eef4fc]" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-[#eef4fc]" />
            <div className="mt-6 h-20 w-full animate-pulse rounded-xl bg-[#f1f6fd]" />
            <div className="mt-8 h-11 w-full animate-pulse rounded-lg bg-[#dce9fc]" />
          </div>
        </div>
      </div>
    </div>
  );
}
