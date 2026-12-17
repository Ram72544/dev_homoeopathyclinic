"use client";

import { useState, useEffect, useMemo } from "react";
import { site, Service } from "@/lib/site-config";
import { m, AnimatePresence } from "framer-motion";
import { DiseaseModal } from "./disease-modal";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";

const CATEGORIES = [
  { id: "all", label: "All Treatments (12)" },
  { id: "cancer-care", label: "Supportive Cancer Care", match: ["supportive-oncology-care"] },
  { id: "diabetes-metabolism", label: "Diabetes & Thyroid", match: ["diabetes-blood-sugar", "thyroid-metabolic", "liver-cholesterol-health"] },
  { id: "women-child", label: "Women & Child", match: ["pcos-womens-health", "child-health-immunity"] },
  { id: "skin-allergies", label: "Skin & Allergies", match: ["skin-hair", "cough-sinus-asthma"] },
  { id: "chronic-pain", label: "Pain & Digestion", match: ["joint-pain-arthritis", "gas-acidity-stomach", "migraine-stress-sleep", "kidney-stones-urinary"] },
];

const SERVICE_TAGS: Record<string, string> = {
  "supportive-oncology-care": "Oncology Support",
  "diabetes-blood-sugar": "Metabolic Care",
  "skin-hair": "Dermatology",
  "pcos-womens-health": "Women's Health",
  "child-health-immunity": "Pediatrics",
  "gas-acidity-stomach": "Gastroenterology",
  "cough-sinus-asthma": "Respiratory Care",
  "joint-pain-arthritis": "Orthopedic Care",
  "migraine-stress-sleep": "Neurology & Sleep",
  "thyroid-metabolic": "Endocrine Care",
  "kidney-stones-urinary": "Renal Care",
  "liver-cholesterol-health": "Hepatic Care",
};

export function WhatWeTreat() {
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [activeCategory, setActiveCategory] = useState("all");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    function handleOpenModal(e: Event) {
      const customEvent = e as CustomEvent<string>;
      const found = site.services.find((s) => s.id === customEvent.detail);
      if (found) setSelectedService(found);
    }
    window.addEventListener("open-disease-modal", handleOpenModal);
    return () => window.removeEventListener("open-disease-modal", handleOpenModal);
  }, []);

  const filteredServices = useMemo(() => {
    if (activeCategory === "all") {
      return showAll ? site.services : site.services.slice(0, 6);
    }
    const catObj = CATEGORIES.find((c) => c.id === activeCategory);
    if (!catObj || !catObj.match) return site.services;
    return site.services.filter((s) => catObj.match.includes(s.id));
  }, [activeCategory, showAll]);

  return (
    <section id="services" className="relative scroll-mt-20 sm:scroll-mt-[5.75rem] py-4 sm:py-5 lg:py-6 lg:min-h-[calc(100svh-5.75rem)] lg:flex lg:items-center bg-transparent overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden dark:hidden" aria-hidden="true">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[700px] w-[1000px] rounded-full bg-radial from-[#F4EFE6]/70 via-[#F8F5EE]/30 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10">

        <m.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          <h2 className="font-serif text-[clamp(1.75rem,2.8vw+0.3rem,2.75rem)] font-normal text-[#14221B] dark:text-[#FAF8F5] leading-[1.12] tracking-tight">
            Conditions We Treat
          </h2>

          <p className="mt-2 text-sm sm:text-base font-light leading-relaxed text-[#2C3B32] dark:text-[#CBD5E1]">
            Gentle homoeopathic remedies chosen specifically for your body and symptoms to heal health problems naturally without side effects.
          </p>
        </m.div>

        {/* Centered Horizontal Filter Pill Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {CATEGORIES.map((cat) => {
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.id);
                  if (cat.id !== "all") setShowAll(true);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-medium tracking-wide transition-[transform,background-color,border-color,color] duration-250 cursor-pointer ${isSelected
                    ? "border border-[#14221B] dark:border-[#C5A059]/45 bg-[#14221B] dark:bg-[#18201C] text-[#FAF8F5] shadow-md shadow-[#14221B]/10 scale-105"
                    : "border border-[#14221B]/10 dark:border-white/10 bg-white/85 dark:bg-[#0E1310]/85 text-[#2C3B32] dark:text-[#A3ACA7] hover:border-[#14221B]/30 dark:hover:border-[#E5C583]/50 hover:bg-white dark:hover:bg-[#141A16]"
                  }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3.5 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="wait">
            {filteredServices.map((service, index) => {
              const Icon = service.icon;
              const tagLabel = SERVICE_TAGS[service.id] || "Classical Care";
              return (
                <m.div
                  key={`${activeCategory}-${service.id}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(index, 5) * 0.025, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div
                    onClick={() => setSelectedService(service)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setSelectedService(service);
                    }}
                    aria-label={`View medical details for ${service.title}`}
                    className="group relative flex h-full min-h-[158px] cursor-pointer flex-col justify-between overflow-hidden rounded-[1.5rem] border border-[#14221B]/10 dark:border-[#C5A059]/30 bg-white/90 dark:bg-[#0E1310]/94 p-3.5 sm:p-4 shadow-xs transition-[transform,border-color,box-shadow] duration-300 ease-out active:scale-[0.98] hover:border-[#14221B]/30 dark:hover:border-[#E5C583] hover:shadow-xl hover:shadow-[#14221B]/5 hover:-translate-y-1 [transform:translate3d(0,0,0)]"
                  >
                    <div>
                      {/* Header: Symmetrical Icon & Concise Medical Tag */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] text-[#E5C583] shadow-xs group-hover:scale-105 transition-transform duration-300">
                          <Icon className="h-4 w-4" />
                        </div>

                        <span className="text-[11px] font-semibold tracking-wide text-[#0E7C7B] dark:text-[#E5C583] bg-[#0E7C7B]/8 dark:bg-[#C5A059]/10 px-2.5 py-0.5 rounded-full border border-[#0E7C7B]/15 dark:border-[#C5A059]/20">
                          {tagLabel}
                        </span>
                      </div>

                      {/* Title with Consistent Alignment */}
                      <div className="mt-2 min-h-[2rem] flex items-center">
                        <h3 className="font-serif text-lg font-normal text-[#14221B] dark:text-[#FAF8F5] tracking-tight group-hover:text-[#0E7C7B] dark:group-hover:text-[#E5C583] transition-colors leading-snug">
                          {service.title}
                        </h3>
                      </div>

                      {/* Short Description */}
                      <p className="mt-1 text-xs font-light text-[#2C3B32] dark:text-[#CBD5E1] line-clamp-2 leading-relaxed min-h-[2rem]">
                        {service.shortDesc}
                      </p>
                    </div>

                    {/* Action Link Locked at Bottom */}
                    <div className="mt-2.5 pt-2 border-t border-[#14221B]/8 dark:border-white/10 flex items-center justify-between text-xs font-medium text-[#14221B] dark:text-[#E5C583] group-hover:underline">
                      <span>Clinical Overview</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 text-[#C5A059]" />
                    </div>
                  </div>
                </m.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Smart Expand/Collapse Action for All Treatments */}
        {activeCategory === "all" && (
          <div className="mt-3.5 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              className="glass-ceramic-pill group inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] transition-[transform,border-color,box-shadow,color] duration-300 hover:-translate-y-0.5 hover:border-[#0E7C7B]/40 dark:hover:border-[#E5C583] hover:text-[#0E7C7B] dark:hover:text-[#E5C583] cursor-pointer"
            >
              <span>{showAll ? "Show Less Treatments" : "Explore All 12 Treatments (6 more)"}</span>
              {showAll ? (
                <ChevronUp className="h-4 w-4 text-[#C5A059] transition-transform duration-300 group-hover:-translate-y-0.5" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#C5A059] transition-transform duration-300 group-hover:translate-y-0.5" />
              )}
            </button>
          </div>
        )}

      </div>

      {/* Interactive Medical Disease Modal */}
      <DiseaseModal
        service={selectedService}
        open={Boolean(selectedService)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedService(null);
        }}
      />
    </section>
  );
}
