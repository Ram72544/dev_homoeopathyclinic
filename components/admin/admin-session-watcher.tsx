"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function clearClinicalClientStorage(): void {
  try {
    window.sessionStorage.removeItem("clinic_repertory_clipboards_v1");
    window.sessionStorage.removeItem("vitalis_repertory_clipboards_v2");
    window.localStorage.removeItem("clinic_repertory_clipboards_v1");
    window.localStorage.removeItem("vitalis_repertory_clipboards_v2");
    window.localStorage.removeItem("dsh_seen_followup_badges_v1");
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("clinic_study_notes_v1_")) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

export function AdminSessionWatcher() {
  const pathname = usePathname();
  const isLoggingOutRef = useRef(false);
  const expiresAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const triggerExpiredLogout = useCallback(async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    clearClinicalClientStorage();
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // Best-effort server revocation
    }
    window.location.replace("/admin/login?reason=expired");
  }, []);

  useEffect(() => {
    if (pathname === "/admin/login") return;

    let cancelled = false;
    isLoggingOutRef.current = false;

    const scheduleTimer = (expiresAt: number) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        void triggerExpiredLogout();
        return;
      }
      // Clamp timeout slightly below 2^31-1 ms; re-verify upon firing
      const delay = Math.min(remaining, 12 * 60 * 60 * 1000);
      timerRef.current = window.setTimeout(() => {
        void checkSession();
      }, delay);
    };

    const checkSession = async () => {
      if (cancelled || isLoggingOutRef.current) return;
      if (expiresAtRef.current !== null && Date.now() >= expiresAtRef.current) {
        void triggerExpiredLogout();
        return;
      }
      try {
        const res = await fetch("/api/admin/session", { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 401) {
          void triggerExpiredLogout();
          return;
        }
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          authenticated?: boolean;
          expiresAt?: number;
        } | null;
        if (!data?.authenticated) {
          void triggerExpiredLogout();
          return;
        }
        if (typeof data.expiresAt === "number") {
          expiresAtRef.current = data.expiresAt;
          scheduleTimer(data.expiresAt);
        }
      } catch {
        // Ignore transient network drops; next focus/interval re-checks
      }
    };

    void checkSession();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      void checkSession();
    };

    window.addEventListener("focus", onVisibilityOrFocus);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    const intervalId = window.setInterval(() => {
      if (expiresAtRef.current !== null && Date.now() >= expiresAtRef.current) {
        void triggerExpiredLogout();
      } else {
        void checkSession();
      }
    }, 60_000);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onVisibilityOrFocus);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.clearInterval(intervalId);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [pathname, triggerExpiredLogout]);

  return null;
}
