export default function StudyMaterialLoading() {
  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#070908] animate-pulse overflow-hidden">
      <div className="h-[64px] shrink-0 px-5 border-b border-[#E8E1D5] dark:border-[#C5A059]/25 bg-white/95 dark:bg-[#0B100D]/95 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-32 rounded-xl bg-[#E8E1D5]/70 dark:bg-white/10" />
          <div className="h-9 w-24 rounded-xl bg-[#0E7C7B]/15" />
          <div className="h-9 w-28 rounded-xl bg-[#C5A059]/15" />
        </div>
        <div className="h-9 w-72 rounded-xl bg-[#E8E1D5]/60 dark:bg-white/10" />
      </div>
      <div className="flex-1 flex min-h-0">
        <div className="hidden lg:block w-72 border-r border-[#E8E1D5] dark:border-white/10 p-4 space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-white/80 dark:bg-white/[0.05]" />
          ))}
        </div>
        <div className="flex-1 p-6 flex items-center justify-center">
          <div className="w-full max-w-2xl h-[75vh] rounded-2xl bg-white/85 dark:bg-white/[0.04] border border-[#E8E1D5]/70 dark:border-white/10" />
        </div>
      </div>
    </div>
  );
}
