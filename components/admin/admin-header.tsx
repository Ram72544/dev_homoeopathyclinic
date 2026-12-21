"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LogOut,
  Cloud,
  RefreshCw,
  Library,
  Menu,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandMedallion } from "@/components/ui/brand-medallion";
import { VitalisIcon } from "@/components/ui/vitalis-icon";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  async function handleLogout() {
    setMenuOpen(false);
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
      <div className="glass-nav-translucent relative w-full flex items-center justify-between gap-3 min-h-[60px] md:min-h-[70px] rounded-full px-4 sm:px-6 lg:px-7 py-2 md:py-2.5 transition-colors duration-300">
        {/* Left: Clean Brand Lockup */}
        <Link
          href="/"
          target="_blank"
          className="flex items-center gap-3 sm:gap-3.5 shrink-0 group min-w-0"
          title="Open Public Website"
        >
          <BrandMedallion
            className="h-11 w-11 sm:h-[48px] sm:w-[48px] p-[2.5px]"
            alt="Dr. Sheetal's Homoeopathy Clinic Logo"
            priority
          />

          <span className="leading-tight shrink-0 flex flex-col justify-center bg-transparent">
            <span className="font-serif text-[18px] md:text-[21px] font-normal leading-[1.1] text-[#14221B] dark:text-[#FAF8F5] whitespace-nowrap group-hover:text-[#0E7C7B] dark:group-hover:text-[#E5C583] transition-colors duration-300 bg-transparent">
              Dr. Sheetal&apos;s
            </span>
            <span className="font-accent text-[9.5px] md:text-[10.5px] font-bold leading-none tracking-[0.22em] text-[#0A5E5D] dark:text-[#E5C583] uppercase whitespace-nowrap mt-1 bg-transparent">
              HOMOEOPATHY CLINIC
            </span>
          </span>
        </Link>

        {/* Right: Vitalis, Study Material, Theme Toggle & Hamburger Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <nav
            aria-label="Clinical workspaces"
            className="hidden md:inline-flex items-center gap-1 p-1 rounded-full bg-[#F3EFE6]/90 dark:bg-white/[0.05] border border-[#E8E1D5]/80 dark:border-white/10"
          >
            <Link
              href="/admin/repertory"
              prefetch={true}
              title="Open Vitalis — Homoeopathic Repertory, Case Clipboards & Matrix Analysis"
              className="min-h-[38px] px-3.5 rounded-full bg-white/95 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0A5E5D] dark:hover:text-[#2DD4BF] text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(20,34,27,0.06)] whitespace-nowrap"
            >
              <VitalisIcon className="w-4 h-4 shrink-0" />
              <span>Vitalis</span>
            </Link>

            <Link
              href="/admin/study-material"
              prefetch={true}
              title="Open Library & PDF Reader"
              className="min-h-[38px] px-3.5 rounded-full hover:bg-white/95 dark:hover:bg-white/[0.1] text-[#3D4E44] dark:text-[#C8D0CB] hover:text-[#82611F] dark:hover:text-[#E5C583] text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Library className="w-3.5 h-3.5 text-[#C5A059]" aria-hidden="true" />
              <span>Library</span>
            </Link>
          </nav>

          <ThemeToggle className="!h-10 !w-10" />

          <div ref={menuContainerRef} className="relative">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="admin-header-menu"
              aria-label={menuOpen ? "Close admin menu" : "Open admin menu"}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8E1D5] dark:border-white/15 bg-white/85 dark:bg-[#14261D]/90 text-[#14221B] dark:text-[#E5C583] shadow-xs transition-[transform,border-color] duration-200 hover:scale-105 hover:border-[#0E7C7B] dark:hover:border-[#E5C583] active:scale-95 cursor-pointer"
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            {menuOpen && (
              <nav
                id="admin-header-menu"
                aria-label="Admin portal menu"
                className="absolute right-0 top-[calc(100%+12px)] z-50 w-[min(272px,calc(100vw-2rem))] rounded-2xl border border-[#E2DDD3] dark:border-white/15 bg-white dark:bg-[#111A16] p-2.5 shadow-[0_20px_48px_-10px_rgba(20,34,27,0.22)] dark:shadow-[0_24px_60px_-10px_rgba(0,0,0,0.85)]"
              >
                {/* Narrow mobile only: expose Vitalis & Study Material inside menu */}
                <div className="md:hidden space-y-0.5 pb-1.5 mb-1.5 border-b border-[#E8E1D5] dark:border-white/10">
                  <Link
                    href="/admin/repertory"
                    prefetch={true}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:bg-[#FAF8F5] dark:hover:bg-white/[0.07] transition-colors"
                  >
                    <VitalisIcon className="w-4 h-4 shrink-0" />
                    <span>Vitalis</span>
                  </Link>

                  <Link
                    href="/admin/study-material"
                    prefetch={true}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:bg-[#FAF8F5] dark:hover:bg-white/[0.07] transition-colors"
                  >
                    <Library className="w-4 h-4 text-[#C5A059]" aria-hidden="true" />
                    <span>Library</span>
                  </Link>
                </div>

                {/* Sync & Storage Status */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onRefresh();
                      setMenuOpen(false);
                    }}
                    disabled={isRefreshing}
                    className="w-full flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-left text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] hover:bg-[#FAF8F5] dark:hover:bg-white/[0.07] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-[#C5A059] ${isRefreshing ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span>Sync Patient Records</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenFirebaseModal();
                    }}
                    className={`w-full flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-left text-xs font-medium border transition-colors cursor-pointer ${
                      isFirestoreLive
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 hover:border-emerald-400"
                        : "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 hover:border-amber-400"
                    }`}
                  >
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          isFirestoreLive ? "bg-emerald-400" : "bg-amber-400"
                        }`}
                      />
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          isFirestoreLive ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                      />
                    </span>
                    <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {isFirestoreLive ? "Firestore Live (Spark)" : "Local Mode"}
                    </span>
                  </button>
                </div>

                <div className="my-1.5 h-px bg-[#E8E1D5] dark:bg-white/10" />

                {/* Sign Out */}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </nav>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
