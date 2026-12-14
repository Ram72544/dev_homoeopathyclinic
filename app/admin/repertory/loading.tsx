export default function RepertoryLoading() {
  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#070908] animate-pulse overflow-hidden">
      <div className="h-[68px] shrink-0 px-5 border-b border-[#E8E1D5] dark:border-[#C5A059]/25 bg-white/95 dark:bg-[#0B100D]/95 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-24 rounded-xl bg-[#E8E1D5]/70 dark:bg-white/10" />
          <div className="h-9 w-28 rounded-xl bg-[#0E7C7B]/15" />
          <div className="h-8 w-52 rounded-lg bg-[#E8E1D5]/60 dark:bg-white/10" />
        </div>
        <div className="h-9 flex-1 max-w-xl rounded-xl bg-[#E8E1D5]/60 dark:bg-white/10" />
        <div className="h-9 w-24 rounded-xl bg-[#E8E1D5]/60 dark:bg-white/10" />
      </div>
      <div className="flex-1 flex min-h-0">
        <div className="hidden lg:block w-[14%] border-r border-[#E8E1D5] dark:border-white/10 p-3 space-y-2">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="h-6 rounded-lg bg-[#E8E1D5]/50 dark:bg-white/[0.06]" />
          ))}
        </div>
        <div className="flex-1 border-r border-[#E8E1D5] dark:border-white/10 p-4 space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[#E8E1D5]/60 dark:border-white/10 bg-white/80 dark:bg-white/[0.04]"
            />
          ))}
        </div>
        <div className="hidden lg:block w-[29%] border-r border-[#E8E1D5] dark:border-white/10 p-4 space-y-3">
          <div className="h-10 rounded-xl bg-[#E8E1D5]/60 dark:bg-white/10" />
          <div className="h-64 rounded-2xl bg-white/60 dark:bg-white/[0.03]" />
        </div>
        <div className="hidden lg:block w-[27%] p-4 space-y-3">
          <div className="h-10 rounded-xl bg-[#E8E1D5]/60 dark:bg-white/10" />
          <div className="h-64 rounded-2xl bg-white/60 dark:bg-white/[0.03]" />
        </div>
      </div>
    </div>
  );
}
