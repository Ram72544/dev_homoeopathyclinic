import type { ReactNode } from "react";
import Image from "next/image";

interface BrandMedallionProps {
  /** Responsive Tailwind size & padding classes for the circular seal. */
  className?: string;
  /** Accessible alt text (use empty string when adjacent visible text names the link). */
  alt?: string;
  /** Prioritize loading above the fold. */
  priority?: boolean;
  /** Optional corner badge (e.g. external-link indicator in AdminHeader). */
  children?: ReactNode;
}

/**
 * Single source of truth for Dr. Sheetal's Neumorphic Ceramic Medallion.
 * Backed by the tight-cropped 512×512 RGBA transparent emblem generated from
 * the 8K archival master — zero framer-motion so it ships cleanly on /admin/*.
 */
export function BrandMedallion({
  className = "h-12 w-12 p-[2.5px]",
  alt = "",
  priority = false,
  children,
}: BrandMedallionProps) {
  return (
    <div
      className={`logo-neumorphic-medallion relative flex shrink-0 items-center justify-center group-hover:scale-[1.03] ${className}`}
    >
      <Image
        src="/images/brand/logo-512.webp"
        alt={alt}
        width={512}
        height={512}
        quality={100}
        sizes="256px"
        unoptimized
        priority={priority}
        loading={priority ? "eager" : undefined}
        className="h-full w-full object-contain"
      />
      {children}
    </div>
  );
}
