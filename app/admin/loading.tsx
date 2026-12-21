export default function AdminDashboardLoading() {
  return (
    <div className="min-h-screen w-full animate-pulse px-4 sm:px-6 lg:px-10 pt-4 pb-12 space-y-6">
      <div className="glass-nav-translucent mx-auto max-w-[1440px] h-[60px] md:h-[70px] rounded-2xl lg:rounded-full" />
      <div className="mx-auto max-w-[1440px] grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="glass-ceramic specular-border h-[126px] rounded-2xl"
          />
        ))}
      </div>
      <div className="glass-ceramic specular-border mx-auto max-w-[1440px] h-[460px] rounded-3xl" />
    </div>
  );
}
