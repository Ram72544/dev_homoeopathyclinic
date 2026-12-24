"use client";

import { MessageCircle } from "lucide-react";
import { site } from "@/lib/site-config";
import { trackConversionEvent } from "@/components/conversion-tracker";

export function OnlineFaqWhatsappNote() {
  return (
    <div className="mt-2 pt-2 border-t border-[#14221B]/10 dark:border-white/12 flex flex-wrap items-center justify-between gap-2 text-xs text-[#3B4E45] dark:text-[#C8D4CE]">
      <span>More questions?</span>
      <a
        href={site.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackConversionEvent("click_whatsapp")}
        className="inline-flex min-h-[36px] items-center gap-1.5 font-medium text-[#0A5E5D] dark:text-[#F0D59B] hover:underline rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]"
      >
        <MessageCircle className="h-3.5 w-3.5 text-[#25D366]" />
        <span>Message {site.phoneDisplay}</span>
      </a>
    </div>
  );
}

export function OnlinePhoneLink() {
  return (
    <a
      href={`tel:${site.phone}`}
      onClick={() => trackConversionEvent("click_phone")}
      className="font-medium text-[#0A5E5D] dark:text-[#F0D59B] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B] rounded"
    >
      {site.phoneDisplay}
    </a>
  );
}
