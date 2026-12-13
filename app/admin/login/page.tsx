"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  Lock,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
  AlertCircle,
  Clock,
  Info,
} from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [openInfoTip, setOpenInfoTip] = useState<"password" | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const isExpired =
      new URLSearchParams(window.location.search).get("reason") === "expired";

    fetch("/api/admin/session", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as {
          authenticated?: boolean;
        } | null;
        if (!active || !data) return;
        if (res.ok && data.authenticated) {
          router.replace("/admin");
          return;
        }
        if (isExpired) {
          setSessionExpiredNotice(true);
        }
      })
      .catch(() => {
        if (active && isExpired) {
          setSessionExpiredNotice(true);
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!openInfoTip) return;
    function handleOutsideClick(e: MouseEvent) {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setOpenInfoTip(null);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenInfoTip(null);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openInfoTip]);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOpenInfoTip(null);

    if (!password) {
      setError("Enter your password.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authMethod: "password",
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Invalid credentials.");
      }

      router.push("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-[#FAF8F5] dark:bg-[#070908]">
      {/* Subtle Ambient Glows */}
      <div className="absolute top-1/4 -left-32 w-96 h-96 bg-[#C5A059]/10 dark:bg-[#C5A059]/15 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-[#0E7C7B]/10 dark:bg-[#0E7C7B]/20 rounded-full blur-[100px] pointer-events-none" />

      <div ref={cardRef} className="relative w-full max-w-md">
        <div className="mx-auto w-24 h-1 bg-gradient-to-r from-transparent via-[#C5A059] to-transparent mb-6 opacity-70" />

        <div className="rounded-[2rem] border border-[#E8E1D5] dark:border-[#C5A059]/30 bg-white/92 dark:bg-[#0D1411]/94 backdrop-blur-md p-6 sm:p-8 shadow-[0_25px_70px_-15px_rgba(20,34,27,0.08)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.8)]">
          {/* Clinic Emblem & Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-[#0D2820]/5 dark:bg-[#C5A059]/10 border border-[#C5A059]/30 mb-4 shadow-sm">
              <Image
                src="/logo-concept-1-transparent.png"
                alt="Dr. Sheetal's Homoeopathy Clinic Seal"
                width={56}
                height={56}
                className="w-12 h-12 object-contain"
                priority
              />
            </div>
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
              <span className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#C5A059]">
                Private Access
              </span>
            </div>
            <h1 className="text-2xl font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
              Doctor&apos;s Desk
            </h1>
            <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] mt-1">
              Dr. Sheetal&apos;s Homoeopathy Clinic
            </p>
          </div>

          {sessionExpiredNotice && !error && (
            <div className="mb-5 flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-300 text-xs">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Session expired after 12h. Sign in again.</span>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-center gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 text-red-700 dark:text-red-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
            <div>
              <div className="relative flex items-center justify-between mb-1.5">
                <label
                  htmlFor="admin-password"
                  className="text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5]"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setOpenInfoTip((prev) => (prev === "password" ? null : "password"))
                  }
                  aria-expanded={openInfoTip === "password"}
                  aria-label="Password information"
                  className="p-0.5 rounded-full text-[#7A8A80] hover:text-[#0E7C7B] dark:hover:text-[#E5C583] transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
                {openInfoTip === "password" && (
                  <div
                    role="tooltip"
                    className="absolute right-0 top-6 z-20 w-60 rounded-xl border border-[#E8E1D5] dark:border-[#C5A059]/35 bg-[#FAF8F5] dark:bg-[#141A16] p-2.5 text-[11px] leading-relaxed text-[#4D5C53] dark:text-[#C8D0CB] shadow-lg"
                  >
                    Private clinic master password. Case-sensitive.
                  </div>
                )}
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Lock className="w-4 h-4 text-[#C5A059]" />
                </div>
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  autoFocus
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white/70 dark:bg-[#070908]/70 text-sm text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/60 focus:outline-none focus:ring-2 focus:ring-[#C5A059] focus:border-transparent transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-sm font-semibold hover:opacity-95 active:scale-[0.99] transition-[opacity,transform] disabled:opacity-50 shadow-md cursor-pointer"
            >
              {isLoading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[#E8E1D5] dark:border-white/10 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#C5A059] transition-colors"
            >
              <span>← Back to Clinic</span>
            </Link>
          </div>
        </div>

        <p className="text-center text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]/70 mt-4">
          Encrypted Workspace • 12h Auto-Lock
        </p>
      </div>
    </div>
  );
}
