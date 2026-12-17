"use client";

import Image from "next/image";
import { GraduationCap, CheckCircle2, ShieldCheck, Microscope } from "lucide-react";
import { site } from "@/lib/site-config";
import { m } from "framer-motion";
import { TrustRibbon } from "@/components/trust-ribbon";

export function About() {
  const { about } = site;

  return (
    <section id="about" className="relative scroll-mt-20 sm:scroll-mt-[5.75rem] py-3 sm:py-4 lg:py-4 lg:min-h-[calc(100svh-5.75rem)] lg:flex lg:items-center bg-transparent overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden dark:hidden" aria-hidden="true">
        <div className="absolute top-1/3 -right-20 h-[550px] w-[550px] rounded-full bg-radial from-[#F4EFE6]/60 via-[#F8F5EE]/30 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16">

          <m.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-4 sm:space-y-5"
          >
            <h2 className="font-serif text-[clamp(2rem,3.4vw+0.4rem,3.35rem)] font-normal text-[#14221B] dark:text-[#FAF8F5] leading-[1.14] tracking-tight">
              Meet {about.doctorName}
            </h2>

            <div className="space-y-2.5 sm:space-y-3 text-[15px] sm:text-base font-light leading-relaxed text-[#2C3B32] dark:text-[#CBD5E1]">
              {about.bio.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>

            <div className="pt-2.5 flex flex-wrap items-center gap-2.5 sm:gap-3.5 text-[11px] sm:text-xs tracking-wider text-[#7A8A80] dark:text-[#9EB3A8] uppercase font-medium border-t border-[#14221B]/10 dark:border-white/10">
              <span className="flex items-center gap-1.5 text-[#14221B] dark:text-[#FAF8F5]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-[#E5C583]" /> Classical Practitioner
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 text-[#14221B] dark:text-[#FAF8F5]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-[#E5C583]" /> Individualized Healing
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 text-[#14221B] dark:text-[#FAF8F5]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-[#E5C583]" /> Root-Cause Recovery
              </span>
            </div>

            <div className="grid gap-3.5 sm:gap-4 sm:grid-cols-2 pt-1">
              <div className="glass-ceramic specular-border gloss-sheen overflow-hidden rounded-2xl p-4 sm:p-4.5 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-[#0E7C7B]/35 dark:hover:border-[#E5C583]">
                <div className="glass-medallion flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#0E7C7B] dark:text-[#E5C583]">
                  <GraduationCap className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </div>
                <p className="mt-2.5 sm:mt-3 font-serif text-base sm:text-lg font-normal tracking-tight text-[#14221B] dark:text-[#FAF8F5]">MD Specialist (Homoeopathy)</p>
                <p className="text-xs font-light text-[#7A8A80] dark:text-[#A3ACA7] mt-0.5">Classical Constitutional Physician</p>
              </div>

              <div className="glass-ceramic specular-border gloss-sheen overflow-hidden rounded-2xl p-4 sm:p-4.5 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-[#0E7C7B]/35 dark:hover:border-[#E5C583]">
                <div className="glass-medallion flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#0E7C7B] dark:text-[#E5C583]">
                  <Microscope className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </div>
                <p className="mt-2.5 sm:mt-3 font-serif text-base sm:text-lg font-normal tracking-tight text-[#14221B] dark:text-[#FAF8F5]">Senior Researcher</p>
                <p className="text-xs font-light text-[#7A8A80] dark:text-[#A3ACA7] mt-0.5">Central Council for Research in Homoeopathy</p>
              </div>
            </div>
          </m.div>

          <m.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative w-full"
          >
            <div className="ceramic-plaque group/about relative overflow-hidden rounded-[2.25rem] sm:rounded-[2.5rem] p-3.5 sm:p-4.5 transition-transform duration-300 ease-out hover:-translate-y-0.5 [transform:translate3d(0,0,0)] [backface-visibility:hidden] bg-clip-padding">
              <div className="relative min-h-[300px] sm:min-h-[360px] md:min-h-[400px] lg:min-h-0 lg:h-[clamp(320px,55vh,490px)] w-full overflow-hidden rounded-[1.75rem] sm:rounded-[2rem] bg-[#0E7C7B]/10 [transform:translate3d(0,0,0)] [backface-visibility:hidden]">
                <Image
                  src="/images/clinic-sanctuary-v2.png"
                  alt="Dr. Sheetal's Homoeopathy Clinic Consultation Sanctuary Interior"
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 92vw, (max-width: 1536px) 48vw, 720px"
                  quality={90}
                  className="object-cover object-center transition-transform duration-700 ease-out group-hover/about:scale-105 will-change-transform"
                />
                {/* Delicate upper-left glass reflection glint */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1/3 -left-1/4 z-10 h-[140%] w-[70%] rotate-12 bg-gradient-to-br from-white/55 via-white/15 to-transparent opacity-[0.14] transition-opacity duration-500 group-hover/about:opacity-[0.22]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D1E16]/88 dark:from-[#08120D]/92 via-[#14221B]/22 to-transparent pointer-events-none" />

                <div className="absolute bottom-5 left-5 right-5 sm:bottom-6 sm:left-6 sm:right-6 z-20 text-white pointer-events-none">
                  <span className="text-xs font-medium tracking-widest text-[#E5C583] uppercase inline-flex items-center gap-1.5 border-t border-white/25 pt-1.5 drop-shadow-xs">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#E5C583]" /> Serene Clinical Ambience
                  </span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-normal mt-1 text-white drop-shadow-sm">Holistic Doctor Consultation</h3>
                  <p className="text-xs sm:text-sm font-light text-white/90 mt-1 max-w-md">Warm, listening-oriented care for every patient in peaceful surroundings.</p>
                </div>
              </div>
            </div>
          </m.div>

        </div>

        {/* 4-Pillar Clinical Indicator Capsule anchored inside About */}
        <TrustRibbon />
      </div>
    </section>
  );
}
