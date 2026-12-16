"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";

const emptySubscribe = () => () => {};

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { setTheme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <div
        className={`h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[#E8E1D5] bg-white/70 backdrop-blur-md ${className}`}
        aria-hidden="true"
      />
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to Day Mode" : "Switch to Night Mode (Low Light)"}
      title={isDark ? "Switch to Day Mode" : "Switch to Night Mode"}
      className={`glass-medallion group relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-[#14221B] dark:text-[#E5C583] backdrop-blur-xl transition-all duration-300 hover:border-[#0E7C7B] dark:hover:border-[#E5C583] hover:scale-105 hover:shadow-[0_6px_18px_-4px_rgba(15,118,110,0.3)] dark:hover:shadow-[0_6px_18px_-4px_rgba(229,197,131,0.28)] active:scale-90 cursor-pointer ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-[#E5C583] transition-transform duration-300 group-hover:rotate-45" />
      ) : (
        <Moon className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-[#0E7C7B] transition-transform duration-300 group-hover:-rotate-12" />
      )}
    </button>
  );
}
