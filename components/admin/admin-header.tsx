"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Cloud, ShieldCheck, ExternalLink, RefreshCw, BookOpenText, Compass } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { clearClinicalClientStorage } from "@/components/admin/admin-session-watcher";

interface AdminHeaderProps {
  isFirestoreLive: boolean;
  onOpenFirebaseModal: () => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export function AdminHeader({
  isFirestoreLive,
  onOpenFirebaseModal,
  onRefresh,
  isRefreshing = false,
}: AdminHeaderProps) {
  const router = useRouter();

  async function handleLogout() {
    try {
      clearClinicalClientStorage();
      await fetch("/api/admin/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } catch {
      router.push("/admin/login");
    }
  }

  return (
    <header className="sticky top-3 sm:top-4 z-40 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10">
      <div className="w-full flex flex-wrap items-center justify-between gap-4 rounded-2xl lg:rounded-full border border-[#E8E1D5]/90 dark:border-[#C5A059]/30 bg-[#FAF8F5]/95 dark:bg-[#0E1310]/95 px-5 sm:px-7 lg:px-9 py-3 sm:py-3.5 backdrop-blur-md shadow-[0_12px_36px_-14px_rgba(20,34,27,0.08)] dark:shadow-[0_16px_44px_-12px_rgba(0,0,0,0.6)] transition-colors duration-300">
        {/* Brand & Crest (matching main website navbar lockup) */}
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-3 sm:gap-3.5 shrink-0 group min-w-0"
            title="Open Public Website"
          >
            <div className="relative h-11 w-11 sm:h-12 sm:w-12 lg:h-13 lg:w-13 shrink-0 transition-transform duration-300 group-hover:scale-105 filter drop-shadow-[0_3px_12px_rgba(14,124,123,0.22)]">
              <Image
                src="/logo-concept-1-transparent.png"
                alt="Dr. Sheetal's Homoeopathy Clinic Logo"
                width={256}
                height={256}
                unoptimized
                priority
                className="h-full w-full object-contain dark:drop-shadow-[0_0_14px_rgba(229,197,131,0.28)]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0E7C7B] text-white ring-2 ring-[#FAF8F5] dark:ring-[#0E1310]">
                <ExternalLink className="w-2.5 h-2.5" />
              </span>
            </div>

            <span className="leading-tight shrink-0 flex flex-col justify-center">
              <span className="font-serif text-lg sm:text-xl lg:text-[22px] font-normal leading-tight text-[#14221B] dark:text-[#FAF8F5] whitespace-nowrap group-hover:text-[#0E7C7B] dark:group-hover:text-[#E5C583] transition-colors duration-300">
                Dr. Sheetal&apos;s
              </span>
              <span className="font-accent text-[9px] sm:text-[10px] lg:text-[11px] font-bold tracking-[0.22em] sm:tracking-[0.24em] text-[#0E7C7B] dark:text-[#E5C583] uppercase whitespace-nowrap mt-0.5">
                HOMOEOPATHY CLINIC
              </span>
            </span>
          </Link>

          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium tracking-wide bg-[#0D2820]/[0.04] dark:bg-white/[0.04] text-[#5C6B62] dark:text-[#A3ACA7] border border-[#E8E1D5]/80 dark:border-white/10 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" aria-hidden="true" />
            Staff Portal
          </span>
        </div>

        {/* Right Tools & Status */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Primary Clinical Workspaces */}
          <nav
            aria-label="Clinical tools"
            className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#F3EFE6]/90 dark:bg-white/[0.04] border border-[#E8E1D5]/80 dark:border-white/10"
          >
            <Link
              href="/admin/repertory"
              prefetch={true}
              title="Open Vitalis — Homoeopathic Repertory, Case Clipboards & Matrix Analysis"
              className="h-8 px-3.5 rounded-xl bg-white/95 dark:bg-white/[0.07] hover:bg-white dark:hover:bg-white/[0.12] text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] dark:hover:text-[#2DD4BF] text-xs font-semibold transition-all transform-gpu active:scale-[0.98] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(20,34,27,0.06)]"
            >
              <Compass className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" aria-hidden="true" />
              <span>Vitalis</span>
            </Link>

            <Link
              href="/admin/study-material"
              prefetch={true}
              title="Open Homoeopathic Study Material & PDF Reader"
              className="h-8 px-3.5 rounded-xl hover:bg-white/95 dark:hover:bg-white/[0.08] text-[#4D5C53] dark:text-[#C8D0CB] hover:text-[#82611F] dark:hover:text-[#E5C583] text-xs font-semibold transition-all transform-gpu active:scale-[0.98] inline-flex items-center gap-1.5"
            >
              <BookOpenText className="w-3.5 h-3.5 text-[#C5A059]" aria-hidden="true" />
              <span>Study Material</span>
            </Link>
          </nav>

          {/* Utility Cluster: Sync, Cloud Status, Theme & Sign Out */}
          <div className="flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Sync & Refresh Patient Records"
              className="h-9 px-3 rounded-xl border border-transparent hover:border-[#E8E1D5] dark:hover:border-white/15 bg-transparent hover:bg-white/80 dark:hover:bg-white/[0.06] text-[#4D5C53] dark:text-[#FAF8F5] text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#C5A059] ${isRefreshing ? "animate-spin" : ""}`} aria-hidden="true" />
              <span className="hidden md:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={onOpenFirebaseModal}
              className={`h-9 flex items-center gap-2 px-3 rounded-xl text-xs font-medium border transition-all cursor-pointer ${isFirestoreLive
                ? "bg-emerald-50/55 dark:bg-emerald-950/25 border-emerald-200/75 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300 hover:border-emerald-400"
                : "bg-amber-50/55 dark:bg-amber-950/25 border-amber-200/75 dark:border-amber-800/50 text-amber-800 dark:text-amber-300 hover:border-amber-400"
                }`}
              title="View Firebase Firestore & Spark Plan Info"
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isFirestoreLive ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${isFirestoreLive ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                />
              </span>
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isFirestoreLive ? "Firestore Live (Spark)" : "Local Mode"}
              </span>
            </button>

            <ThemeToggle className="!h-9 !w-9" />

            <button
              type="button"
              onClick={handleLogout}
              className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-transparent hover:border-red-200 dark:hover:border-red-900/50 bg-transparent hover:bg-red-50/75 dark:hover:bg-red-950/35 text-[#5C6B62] dark:text-[#A3ACA7] hover:text-red-700 dark:hover:text-red-300 text-xs font-medium transition-colors cursor-pointer"
              title="Sign out of Admin Dashboard"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
