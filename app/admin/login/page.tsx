"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Lock, ArrowRight, ShieldCheck, Eye, EyeOff, AlertCircle } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) {
      setError("Please enter the clinical staff password.");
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
          password: password.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Access denied. Invalid password.");
      }

      router.push("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Access denied");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-[#FAF8F5] dark:bg-[#070908]">
      {/* Background Subtle Ambient Glows */}
      <div className="absolute top-1/4 -left-32 w-96 h-96 bg-[#C5A059]/10 dark:bg-[#C5A059]/15 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-[#0E7C7B]/10 dark:bg-[#0E7C7B]/20 rounded-full blur-[120px] pointer-events-none" />

      {/* Main Login Card */}
      <div className="relative w-full max-w-md">
        {/* Decorative Top Accent */}
        <div className="mx-auto w-24 h-1 bg-gradient-to-r from-transparent via-[#C5A059] to-transparent mb-6 opacity-70" />

        <div className="rounded-[2rem] border border-[#E8E1D5] dark:border-[#C5A059]/30 bg-white/90 dark:bg-[#0D1411]/90 backdrop-blur-2xl p-6 sm:p-8 shadow-[0_25px_70px_-15px_rgba(20,34,27,0.08)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.8)]">
          {/* Clinic Emblem & Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-[#0D2820]/5 dark:bg-[#C5A059]/10 border border-[#C5A059]/30 mb-4 shadow-sm">
              <Image
                src="/logo-concept-1-transparent.png"
                alt="Dr. Sheetal Clinic Seal"
                width={56}
                height={56}
                className="w-12 h-12 object-contain"
                priority
              />
            </div>
            <div className="flex items-center justify-center gap-2 mb-1">
              <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
              <span className="text-xs uppercase tracking-[0.2em] font-medium text-[#C5A059]">
                Restricted Access
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
              Clinical Staff Portal
            </h1>
            <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] mt-1">
              Dr. Sheetal Tiwari&apos;s Homoeopathic Clinic
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 text-red-700 dark:text-red-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Single Simple Login Form */}
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] mb-1.5"
              >
                Clinic Master Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#5C6B62]">
                  <Lock className="w-4 h-4 text-[#C5A059]" />
                </div>
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter clinic master password"
                  autoComplete="current-password"
                  autoFocus
                  required
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white/70 dark:bg-[#070908]/70 text-sm text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/60 focus:outline-none focus:ring-2 focus:ring-[#C5A059] focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
                  tabIndex={-1}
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
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-sm font-semibold hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 shadow-md cursor-pointer"
            >
              {isLoading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Entering...
                </span>
              ) : (
                <>
                  <span>Enter Clinical Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer Navigation Back to Site */}
          <div className="mt-6 pt-4 border-t border-[#E8E1D5] dark:border-white/10 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#C5A059] transition-colors"
            >
              <span>← Return to Public Clinic Site</span>
            </Link>
          </div>
        </div>

        {/* Security Notice */}
        <p className="text-center text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]/70 mt-4">
          Protected Clinical Environment • Dr. Sheetal&apos;s Homoeopathy Clinic
        </p>
      </div>
    </div>
  );
}
