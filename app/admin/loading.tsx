export default function AdminDashboardLoading() {
  return (
    <div className="min-h-screen w-full animate-pulse px-4 sm:px-6 lg:px-10 pt-4 pb-12 space-y-6">
      <div className="mx-auto max-w-[1440px] h-20 rounded-2xl lg:rounded-full border border-[#E8E1D5]/80 dark:border-[#C5A059]/25 bg-white/80 dark:bg-[#0E1310]/80" />
      <div className="mx-auto max-w-[1440px] grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-[#E8E1D5]/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.04]"
          />
        ))}
      </div>
      <div className="mx-auto max-w-[1440px] h-[460px] rounded-3xl border border-[#E8E1D5]/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.04]" />
    </div>
  );
}
