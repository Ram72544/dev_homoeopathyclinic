"use client";

import Link from "next/link";
import { Calendar, MessageCircle, Phone } from "lucide-react";
import { site } from "@/lib/site-config";
import { trackConversionEvent } from "@/components/conversion-tracker";

export function OnlineConsultationActions() {
  return (
    <div className="mt-7 flex flex-wrap items-center gap-3 sm:gap-4">
      <a
        href={site.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackConversionEvent("click_whatsapp")}
        className="btn-satin-emerald inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-6 py-3 text-xs sm:text-sm font-medium tracking-wide text-[#FAF8F5] transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]"
      >
        <MessageCircle className="h-4 w-4 text-[#E5C583]" />
        <span>Message on WhatsApp</span>
      </a>

      <Link
        href="/#contact"
        className="glass-ceramic-pill inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-6 py-3 text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] transition-colors hover:text-[#0E7C7B] dark:hover:text-[#E5C583]"
      >
        <Calendar className="h-4 w-4 text-[#0E7C7B] dark:text-[#E5C583]" />
        <span>Request a Slot</span>
      </Link>

      <a
        href={`tel:${site.phone}`}
        onClick={() => trackConversionEvent("click_phone")}
        className="glass-ceramic-pill inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-5 py-3 text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] transition-colors hover:text-[#0E7C7B] dark:hover:text-[#E5C583]"
      >
        <Phone className="h-4 w-4 text-[#C5A059] dark:text-[#E5C583]" />
        <span>{site.phoneDisplay}</span>
      </a>
    </div>
  );
}
