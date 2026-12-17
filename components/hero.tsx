"use client";

import Image from "next/image";
import { m } from "framer-motion";
import { Calendar, ArrowUpRight, ShieldCheck } from "lucide-react";
import { site } from "@/lib/site-config";

export function Hero() {
  return (
    <section
      id="home"
      className="relative scroll-mt-24 sm:scroll-mt-[6rem] pt-5 pb-8 md:pt-7 md:pb-10 lg:py-6 lg:min-h-[calc(100svh-5.75rem)] lg:flex lg:items-center bg-transparent overflow-hidden"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden dark:hidden" aria-hidden="true">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 h-[700px] w-[1100px] rounded-full bg-radial from-[#F4EFE6]/90 via-[#F8F5EE]/45 to-transparent" />
        <div className="absolute -top-10 right-10 h-[400px] w-[400px] rounded-full bg-radial from-[#C5A059]/15 via-transparent to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10">
        <div className="glass-ceramic specular-border gloss-sheen relative overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-10 lg:p-12 xl:p-14 [transform:translate3d(0,0,0)] [backface-visibility:hidden] bg-clip-padding transition-colors duration-300 w-full">

          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16 w-full min-w-0">

            <m.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-7 flex flex-col items-start w-full min-w-0"
            >
              <m.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                className="font-serif text-[clamp(1.85rem,4.6vw,3.75rem)] font-normal leading-[1.14] tracking-tight text-[#14221B] dark:text-[#FAF8F5] break-words"
              >
                Gentle, Natural &amp; <br />
                <span className="relative inline-block">
                  <span className="italic font-normal bg-gradient-to-r from-[#0d6b63] via-[#148f82] to-[#0f766e] dark:from-[#E5C583] dark:via-[#FDE68A] dark:to-[#C5A059] bg-clip-text text-transparent">
                    Permanent Healing
                  </span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 right-0 -bottom-1 h-[2.5px] rounded-full bg-gradient-to-r from-[#FDE68A]/90 via-[#D4AF37]/80 to-transparent"
                  />
                </span>{" "}
                <br />
                <span className="sm:whitespace-nowrap">For Your Whole Family</span>
              </m.h1>

              <m.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="mt-5 sm:mt-6 max-w-xl text-base sm:text-lg lg:text-xl font-light leading-relaxed tracking-wide text-[#2C3B32] dark:text-[#CBD5E1]"
              >
                {site.intro}
              </m.p>

              <m.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.24, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="mt-7 sm:mt-9 flex flex-wrap items-center gap-4 w-full sm:w-auto"
              >
                <a
                  href={site.bookingUrl}
                  className="btn-satin-emerald group inline-flex items-center justify-center gap-2.5 rounded-full px-8 py-4 text-sm font-medium tracking-wide text-[#FAF8F5] transition-[transform,box-shadow,border-color] duration-300 ease-out hover:scale-[1.02] active:scale-95 cursor-pointer will-change-transform"
                >
                  <Calendar className="h-4 w-4 text-[#E5C583] shrink-0" />
                  <span>Book Consultation</span>
                  <ArrowUpRight className="h-4 w-4 text-[#E5C583]/80 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
                </a>

                <a
                  href="#services"
                  className="inline-flex items-center gap-1.5 rounded-full border border-transparent px-4 py-3 text-sm font-medium text-[#14221B] dark:text-[#E5C583] transition-all duration-300 hover:border-white/80 dark:hover:border-[#C5A059]/30 hover:bg-white/55 dark:hover:bg-white/[0.06] hover:backdrop-blur-md hover:shadow-xs group cursor-pointer"
                >
                  <span>Explore 12 Specializations</span>
                  <span className="text-[#C5A059] group-hover:translate-x-1 transition-transform duration-200">→</span>
                </a>
              </m.div>
            </m.div>

            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-5 relative w-full min-w-0"
            >
              <div className="ceramic-plaque group/remedy relative overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] p-3.5 sm:p-4.5 transition-transform duration-300 ease-out hover:-translate-y-0.5 [transform:translate3d(0,0,0)] [backface-visibility:hidden]">

                <div className="relative h-[320px] sm:h-[400px] lg:h-[clamp(380px,58vh,510px)] w-full overflow-hidden rounded-[1.5rem] sm:rounded-[2rem] bg-[#0E7C7B]/10">
                  <Image
                    src="/images/homeopathy-remedies-v2.png"
                    alt="Homeopathy Sweet Pills and Medicine Vial"
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1280px) 45vw, 600px"
                    priority
                    loading="eager"
                    className="object-cover transition-transform duration-700 ease-out group-hover/remedy:scale-105 will-change-transform"
                  />
                  {/* Upper-left glass reflection glint */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1/3 -left-1/4 z-10 h-[140%] w-[75%] rotate-12 bg-gradient-to-br from-white/60 via-white/15 to-transparent opacity-[0.16] transition-opacity duration-500 group-hover/remedy:opacity-[0.24]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D1E16]/92 via-[#14221B]/30 to-transparent" />

                  <div className="absolute bottom-5 left-5 right-5 sm:bottom-6 sm:left-6 sm:right-6 z-20 text-white pointer-events-none">
                    <div className="inline-flex items-center gap-2 border-t border-white/25 pt-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#E5C583]" />
                      <span className="text-xs font-medium tracking-widest uppercase text-[#E5C583]">Natural Science</span>
                    </div>
                    <h3 className="font-serif text-2xl font-normal mt-1 text-white drop-shadow-sm">Single Remedy Selection</h3>
                    <p className="text-sm font-light text-white/90 mt-1 leading-relaxed drop-shadow-xs">Gentle, safe sweet pills kids &amp; adults love.</p>
                  </div>
                </div>

              </div>
            </m.div>

          </div>

        </div>
      </div>
    </section>
  );
}
