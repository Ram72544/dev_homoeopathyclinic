"use client";

import Image from "next/image";
import { site } from "@/lib/site-config";
import { m } from "framer-motion";
import { MessageSquare, Stethoscope, HeartPulse } from "lucide-react";

const HEALING_STEPS = [
  {
    title: "Detailed Consultation",
    desc: "Doctor spends 30-45 mins listening carefully to your health history, symptoms, daily routine & stress factors.",
    icon: MessageSquare,
  },
  {
    title: "Individualized Remedy",
    desc: "You receive one single homoeopathic medicine selected specially for your unique body type, lifestyle, and health needs.",
    icon: Stethoscope,
  },
  {
    title: "Root Cause Recovery",
    desc: "Natural sweet pills work gently inside your body to rebuild immunity and permanently heal the illness.",
    icon: HeartPulse,
  },
];

export function WhyHomeopathy() {
  return (
    <section id="why" className="relative scroll-mt-20 sm:scroll-mt-[5.75rem] py-4 sm:py-5 lg:py-6 lg:min-h-[calc(100svh-5.75rem)] lg:flex lg:items-center bg-transparent overflow-hidden">
      <div className="relative z-10 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10">

        <div className="relative overflow-hidden rounded-[2rem] sm:rounded-[2.25rem] border border-white/25 dark:border-[#C5A059]/40 bg-gradient-to-br from-[#0F2F25]/96 via-[#0D2820]/96 to-[#081A14]/96 dark:bg-none dark:bg-[#0E1310]/92 dark:backdrop-blur-xl p-4.5 sm:p-5 lg:p-6 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_30px_90px_rgba(0,0,0,0.3)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_30px_90px_rgba(0,0,0,0.65)] [transform:translate3d(0,0,0)] [backface-visibility:hidden] bg-clip-padding transition-colors duration-300">
          {/* Subtle top-left luminous botanical sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-transparent"
          />

          <div className="absolute inset-0 -z-10 opacity-15 dark:opacity-10 mix-blend-overlay pointer-events-none">
            <Image
              src="/images/homeopathy-remedies-v2.png"
              alt="Natural Homoeopathic Medicine"
              fill
              sizes="(max-width: 1536px) 100vw, 1536px"
              className="object-cover scale-105"
            />
          </div>

          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/50 dark:via-[#E5C583]/40 to-transparent pointer-events-none" />

          <m.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 mx-auto max-w-4xl text-center"
          >
            <h2 className="font-serif text-[clamp(1.65rem,2.6vw+0.3rem,2.5rem)] font-normal text-white leading-[1.12] tracking-tight">
              Why Patients Choose Classical Homoeopathy
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm font-light leading-relaxed tracking-wide text-white/85 dark:text-[#CBD5E1]">
              Gentle, scientifically proven &amp; 100% natural medicine designed for lasting vitality.
            </p>
          </m.div>

          <div className="relative z-10 mt-4 sm:mt-5 grid gap-3 sm:gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {site.benefits.map((benefit, idx) => {
              const Icon = benefit.icon;
              return (
                <m.div
                  key={benefit.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.45, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                  className="group relative overflow-hidden rounded-2xl border border-white/20 dark:border-[#C5A059]/30 bg-white/[0.08] dark:bg-[#141A16]/75 backdrop-blur-md p-3.5 sm:p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_28px_-10px_rgba(0,0,0,0.35)] transition-[background-color,border-color,transform] duration-300 hover:bg-white/[0.12] dark:hover:bg-[#1C2420] hover:-translate-y-0.5 hover:dark:border-[#E5C583]/60 [transform:translate3d(0,0,0)]"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/30 dark:border-[#C5A059]/35 bg-white/15 dark:bg-[#18201C] text-[#E5C583] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] group-hover:scale-105 transition-transform duration-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="font-serif text-base font-normal text-white tracking-tight leading-snug">
                      {benefit.title}
                    </h3>
                  </div>

                  <p className="mt-1.5 text-xs font-light leading-relaxed text-white/80 dark:text-[#CBD5E1]">
                    {benefit.description}
                  </p>
                </m.div>
              );
            })}
          </div>

          <div className="relative z-10 mt-4 sm:mt-5 overflow-hidden rounded-[1.5rem] border border-white/20 dark:border-[#C5A059]/32 bg-[#142A1E]/70 dark:bg-[#121714]/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] p-3.5 sm:p-4.5 lg:p-5 [transform:translate3d(0,0,0)]">
            <div className="text-center max-w-2xl mx-auto mb-3">
              <h3 className="font-serif text-lg sm:text-xl text-white font-normal tracking-tight">3 Steps to Your Permanent Recovery</h3>
            </div>

            <div className="grid gap-3 sm:gap-3.5 md:grid-cols-3">
              {HEALING_STEPS.map((s, idx) => {
                const Icon = s.icon;
                return (
                  <div key={idx} className="relative space-y-1.5 p-3.5 sm:p-4 text-left rounded-2xl border border-white/18 dark:border-[#C5A059]/28 bg-white/[0.07] dark:bg-[#141A16]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-[background-color,border-color] duration-300 hover:bg-white/[0.11] dark:hover:bg-[#1C2420] hover:dark:border-[#E5C583]/60">
                    {/* Icon prefixed with Heading */}
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/30 dark:border-[#C5A059]/35 bg-white/15 dark:bg-[#18201C] text-[#E5C583] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h4 className="font-serif text-base font-normal text-white tracking-tight leading-snug">
                        {s.title}
                      </h4>
                    </div>

                    <p className="text-xs font-light leading-relaxed text-white/80 dark:text-[#CBD5E1]">
                      {s.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
