"use client";

import { useEffect } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "framer-motion";

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let glowTimer: number | null = null;

    function handleAnchorClick(e: MouseEvent) {
      const targetAnchor = (e.target as HTMLElement | null)?.closest('a[href*="#"]');
      if (!targetAnchor) return;

      const rawHref = targetAnchor.getAttribute("href");
      if (!rawHref) return;

      const hashIndex = rawHref.indexOf("#");
      if (hashIndex === -1) return;

      const targetId = rawHref.slice(hashIndex + 1);
      if (!targetId) return;

      const targetElement = document.getElementById(targetId);
      if (!targetElement) return;

      e.preventDefault();
      if (targetId === "home") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        targetElement.scrollIntoView({ behavior: "smooth", block: "start" });
      }

      if (window.history.pushState) {
        window.history.pushState(null, "", `#${targetId}`);
      }

      if (glowTimer !== null) {
        window.clearTimeout(glowTimer);
      }
      targetElement.classList.add("section-arrival-glow");
      glowTimer = window.setTimeout(() => {
        targetElement.classList.remove("section-arrival-glow");
        glowTimer = null;
      }, 1200);
    }

    document.addEventListener("click", handleAnchorClick, { passive: false });
    return () => {
      document.removeEventListener("click", handleAnchorClick);
      if (glowTimer !== null) {
        window.clearTimeout(glowTimer);
      }
    };
  }, []);

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
