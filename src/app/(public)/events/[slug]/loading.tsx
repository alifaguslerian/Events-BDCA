export default function EventDetailLoading() {
  return (
    <div className="bdca-container py-4 pb-20 sm:py-8">
      <div className="h-6 w-44 animate-pulse rounded bg-[#e6effa]" />
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-6 lg:col-span-7">
          <div className="aspect-[16/10] w-full animate-pulse rounded-2xl bg-[#e6effa]" />
          <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
            <div className="h-6 w-40 animate-pulse rounded-full bg-[#e6effa]" />
            <div className="h-8 w-4/5 animate-pulse rounded-lg bg-[#e6effa]" />
            <div className="h-20 w-full animate-pulse rounded-xl bg-[#f1f6fd]" />
            <div className="h-4 w-full animate-pulse rounded bg-[#eef4fc]" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-[#eef4fc]" />
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
            <div className="h-6 w-36 animate-pulse rounded bg-[#e6effa]" />
            <div className="h-11 w-full animate-pulse rounded-md bg-[#f1f6fd]" />
            <div className="h-11 w-full animate-pulse rounded-md bg-[#f1f6fd]" />
            <div className="h-11 w-full animate-pulse rounded-md bg-[#f1f6fd]" />
            <div className="h-11 w-full animate-pulse rounded-lg bg-[#dce9fc]" />
          </div>
        </div>
      </div>
    </div>
  );
}
