"use client";

import { Star } from "lucide-react";
import { site } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import {
  trackConversionEvent,
  type GoogleReviewPlacement,
} from "@/components/conversion-tracker";

type GoogleReviewButtonVariant = "subtle" | "outline" | "inline";

interface GoogleReviewButtonProps {
  placement: GoogleReviewPlacement;
  variant?: GoogleReviewButtonVariant;
  className?: string;
}

const VARIANT_CLASSES: Record<GoogleReviewButtonVariant, string> = {
  subtle:
    "glass-ceramic-pill inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] transition-all hover:-translate-y-0.5 hover:border-[#0E7C7B]/40 dark:hover:border-[#E5C583] hover:text-[#0A5E5D] dark:hover:text-[#E5C583] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
  outline:
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#0E7C7B]/35 dark:border-[#C5A059]/45 bg-white/85 dark:bg-[#141A16] px-4 py-2 text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] transition-colors hover:border-[#0E7C7B] hover:bg-[#0E7C7B]/8 hover:text-[#0A5E5D] dark:hover:border-[#E5C583] dark:hover:bg-[#C5A059]/12 dark:hover:text-[#E5C583] motion-reduce:transition-none",
  inline:
    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#0A5E5D] dark:text-[#E5C583] underline underline-offset-4 decoration-[#0E7C7B]/45 dark:decoration-[#E5C583]/45 transition-colors hover:text-[#14221B] dark:hover:text-[#FAF8F5] motion-reduce:transition-none",
};

export function GoogleReviewButton({
  placement,
  variant = "outline",
  className,
}: GoogleReviewButtonProps) {
  return (
    <a
      href={site.googleReviewUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Write a Google Review for Dr. Sheetal's Homoeopathy Clinic (opens in a new tab)"
      onClick={() => trackConversionEvent("click_google_review", placement)}
      className={cn(
        VARIANT_CLASSES[variant],
        "whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F5] dark:focus-visible:ring-offset-[#0B0E0C]",
        className
      )}
    >
      <Star
        className="h-3.5 w-3.5 shrink-0 text-[#967531] dark:text-[#E5C583]"
        aria-hidden="true"
      />
      <span>Write a Google Review</span>
    </a>
  );
}
