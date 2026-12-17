import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminSessionWatcher } from "@/components/admin/admin-session-watcher";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: "Clinical Staff Portal | Dr. Sheetal's Homoeopathy Clinic",
  description: "Restricted administrative dashboard for authorized clinic staff.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerStore = await headers();
  const pathname = headerStore.get("x-admin-pathname") ?? "";
  const isLoginRoute =
    pathname === "/admin/login" || pathname.startsWith("/admin/login/");

  if (!isLoginRoute) {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const payload = sessionToken ? await verifySessionToken(sessionToken) : null;
    if (!payload) {
      redirect("/admin/login");
    }
  }

  return (
    <div className="relative min-h-screen bg-[#FAF8F5] dark:bg-[#070908] text-[#14221B] dark:text-[#FAF8F5] transition-colors duration-300 overflow-x-hidden">
      {/* Ambient Botanical Glow Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-[#C5A059]/10 dark:bg-[#C5A059]/12 blur-[130px]" />
        <div className="absolute -bottom-32 -right-32 h-[420px] w-[420px] rounded-full bg-[#0E7C7B]/10 dark:bg-[#0E7C7B]/15 blur-[130px]" />
      </div>

      {/* Admin Application Container */}
      <div className="relative z-10 w-full">
        <AdminSessionWatcher />
        {children}
      </div>
    </div>
  );
}
