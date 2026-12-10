"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Database, Shield, ExternalLink, RefreshCw } from "lucide-react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { ThemeToggle } from "@/components/theme-toggle";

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
      if (auth) {
        await signOut(auth).catch(() => {});
      }
      await fetch("/api/admin/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } catch {
      router.push("/admin/login");
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8E1D5]/90 dark:border-[#C5A059]/20 bg-white/85 dark:bg-[#090D0B]/85 backdrop-blur-2xl shadow-[0_1px_20px_-6px_rgba(20,34,27,0.06)] dark:shadow-[0_1px_24px_-6px_rgba(0,0,0,0.65)] transition-colors">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
        {/* Brand & Crest */}
        <div className="flex items-center gap-3.5">
          <Link href="/" target="_blank" className="relative group shrink-0" title="Open Public Website">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-[#0D2820]/10 to-[#C5A059]/15 dark:from-[#C5A059]/15 dark:to-[#0E7C7B]/15 border border-[#C5A059]/35 flex items-center justify-center p-1.5 transition-transform duration-200 group-hover:scale-105 shadow-xs">
              <Image
                src="/logo-concept-1-transparent.png"
                alt="Clinic Logo"
                width={40}
                height={40}
                className="w-full h-full object-contain"
              />
            </div>
            <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0E7C7B] text-white ring-2 ring-white dark:ring-[#090D0B]">
              <ExternalLink className="w-2 h-2" />
            </span>
          </Link>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif font-bold text-base sm:text-lg tracking-tight text-[#14221B] dark:text-[#FAF8F5] leading-tight">
                Dr. Sheetal Tiwari&apos;s Clinic
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583] border border-[#C5A059]/30">
                <Shield className="w-2.5 h-2.5" aria-hidden="true" />
                Staff Portal
              </span>
            </div>
            <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] hidden sm:block mt-0.5">
              Electronic Health Records • Homoeopathic Case Repository
            </p>
          </div>
        </div>

        {/* Right Tools & Status */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh Patient Records"
            className="h-9 px-2.5 sm:px-3 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-[#14221B] dark:text-[#FAF8F5] hover:border-[#C5A059]/40 hover:bg-white dark:hover:bg-white/[0.08] text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#C5A059] ${isRefreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span className="hidden md:inline">Sync Data</span>
          </button>

          {/* Firebase Connection Pill */}
          <button
            type="button"
            onClick={onOpenFirebaseModal}
            className={`h-9 flex items-center gap-2 px-3 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
              isFirestoreLive
                ? "bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300/80 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-300 hover:border-emerald-500/60"
                : "bg-amber-50/90 dark:bg-amber-950/35 border-amber-300/80 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 hover:border-amber-500/60"
            }`}
            title="View Firebase Firestore & Spark Plan Info"
          >
            <span className="relative flex h-2 w-2">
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
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">
              {isFirestoreLive ? "Firestore Live (Spark)" : "Local Mode"}
            </span>
          </button>

          <ThemeToggle className="!h-9 !w-9" />

          {/* Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-red-200/80 dark:border-red-900/45 bg-red-50/60 dark:bg-red-950/20 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/45 text-xs font-medium transition-colors cursor-pointer"
            title="Sign out of Admin Dashboard"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
