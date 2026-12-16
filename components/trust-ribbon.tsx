"use client";

import { Award, Users, ShieldCheck, BadgeCheck } from "lucide-react";
import { m } from "framer-motion";

const TRUST_PILLARS = [
  {
    icon: Award,
    metric: "6+ Years",
    label: "Clinical Experience",
  },
  {
    icon: Users,
    metric: "500+",
    label: "Healed Families",
  },
  {
    icon: ShieldCheck,
    metric: "100%",
    label: "Safe Sweet Pills",
  },
  {
    icon: BadgeCheck,
    metric: "BHMS, MD",
    label: "Govt. Registered Doctor",
  },
];

export function TrustRibbon() {
  return (
    <section className="relative z-20 -mt-1 sm:-mt-2 mb-6 sm:mb-8 mx-auto max-w-[1536px] px-3 sm:px-6 lg:px-10">
      <m.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="glass-ceramic-pill rounded-3xl sm:rounded-full px-4 sm:px-10 py-3.5 sm:py-4 [transform:translate3d(0,0,0)]"
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 items-center justify-between divide-y md:divide-y-0 md:divide-x divide-[#14221B]/8 dark:divide-white/10">
          {TRUST_PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.label}
                className={`group/pillar flex items-center gap-3 justify-center md:justify-start ${
                  idx > 0 ? "pt-3 md:pt-0 md:pl-6" : ""
                }`}
              >
                <div className="glass-medallion flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0E7C7B] dark:text-[#E5C583] transition-[transform,box-shadow] duration-300 group-hover/pillar:scale-105 group-hover/pillar:shadow-[0_0_16px_-2px_rgba(15,118,110,0.35)] dark:group-hover/pillar:shadow-[0_0_16px_-2px_rgba(229,197,131,0.32)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex items-baseline gap-1.5 text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5]">
                  <span className="font-bold text-[#0E7C7B] dark:text-[#E5C583]">
                    {pillar.metric}
                  </span>
                  <span className="text-[#3D4F44] dark:text-[#CBD5E1] font-normal">
                    {pillar.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </m.div>
    </section>
  );
}
