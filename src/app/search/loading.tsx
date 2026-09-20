// Skeleton for the feed page's own data fetch (server-render latency),
// shaped like the actual page instead of a generic centered spinner, per the
// brief. Kept static/pulse-only -- no layout shift once real content swaps
// in, since the skeleton mirrors the real page's structure (cream backdrop,
// combined search+location card, merged result-count/controls row, and the
// same auto-fill card grid) exactly.
export default function FeedLoading() {
  return (
    <div className="bg-cream min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 pt-4 pb-8 sm:pt-6 sm:pb-10 animate-pulse">
        <div className="h-3 w-24 rounded bg-ink-100 mb-4" />

        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex-1 bg-white rounded-3xl border border-ink-100 p-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="h-[46px] rounded-2xl bg-ink-100 flex-1 sm:max-w-[170px]" />
              <div className="h-[46px] rounded-2xl bg-ink-100 flex-1" />
              <div className="h-[46px] w-[46px] rounded-full bg-ink-100 shrink-0" />
            </div>
          </div>
          <div className="h-[62px] lg:w-64 rounded-2xl bg-white border border-ink-100 shrink-0" />
        </div>

        <div className="h-6 w-64 rounded bg-ink-100 mt-4" />
        <div className="h-4 w-full max-w-xl rounded bg-ink-100 mt-2" />
        <div className="h-4 w-40 rounded bg-ink-100 mt-2" />

        <div className="flex gap-2 mt-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-9 w-24 rounded-full bg-ink-100 shrink-0" />
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 mt-3">
          <div className="h-4 w-28 rounded bg-ink-100" />
          <div className="flex gap-2">
            <div className="h-9 w-28 rounded-2xl bg-ink-100" />
            <div className="h-9 w-24 rounded-2xl bg-ink-100" />
            <div className="h-9 w-36 rounded-2xl bg-ink-100" />
          </div>
        </div>

        <div className="grid gap-5 mt-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 300px))" }}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-3xl overflow-hidden border border-ink-100 bg-white">
              <div className="aspect-[3/2] bg-ink-100" />
              <div className="p-4 space-y-2">
                <div className="h-3.5 w-3/4 rounded bg-ink-100" />
                <div className="h-3 w-1/2 rounded bg-ink-100" />
                <div className="h-4 w-1/3 rounded bg-ink-100 mt-1" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
