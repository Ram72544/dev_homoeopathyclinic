"use client";

import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import { BadgeCheck, Quote, Star } from "lucide-react";
import { site } from "@/lib/site-config";
import { m } from "framer-motion";

function initials(name: string): string {
  let result = "";
  let inWord = false;
  for (let i = 0; i < name.length; i++) {
    const char = name[i];
    if (char !== " " && char !== "\t" && char !== "\n" && char !== "\r") {
      if (!inWord) {
        result += char.toUpperCase();
        inWord = true;
        if (result.length === 2) break;
      }
    } else {
      inWord = false;
    }
  }
  return result;
}

export function Testimonials() {
  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: true, align: "center" },
    [Autoplay({ delay: 5000, stopOnInteraction: false })]
  );
  const [selectedIndex, setSelectedIndex] = useState(0);

  const scrollTo = useCallback(
    (index: number) => emblaApi?.scrollTo(index),
    [emblaApi]
  );

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());
    emblaApi.on("select", onSelect);
    onSelect();
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi]);

  return (
    <section id="testimonials" className="relative scroll-mt-20 sm:scroll-mt-[5.75rem] py-4 sm:py-5 lg:py-6 lg:min-h-[calc(100svh-5.75rem)] lg:flex lg:items-center bg-transparent overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden dark:hidden" aria-hidden="true">
        <div className="absolute bottom-10 left-10 h-[550px] w-[550px] rounded-full bg-radial from-[#F4EFE6]/60 via-[#F8F5EE]/25 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10">

        <m.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          <h2 className="font-serif text-[clamp(1.85rem,3vw+0.35rem,3rem)] font-normal text-[#14221B] dark:text-[#FAF8F5] leading-[1.14] tracking-tight">
            Real Healing Experiences
          </h2>
          <p className="mt-2.5 text-sm sm:text-base font-light leading-relaxed tracking-wide text-[#2C3B32] dark:text-[#CBD5E1]">
            Read how patients across Delhi NCR recovered their health permanently with gentle homoeopathic remedies.
          </p>
        </m.div>

        <div className="mt-5 sm:mt-6">
          {/* Embla Viewport */}
          <div className="overflow-hidden py-5 -my-2" ref={emblaRef}>
            <div className="flex">
              {site.testimonials.map((t, i) => {
                const isActive = selectedIndex === i;
                return (
                  <div
                    key={`${t.name}-${i}`}
                    className="flex-[0_0_88%] px-2 sm:flex-[0_0_68%] lg:flex-[0_0_42%] xl:flex-[0_0_36%]"
                  >
                    <figure
                      className={`relative flex h-full flex-col justify-between overflow-hidden rounded-[2rem] border p-5 sm:p-6 transition-[transform,opacity,border-color] duration-400 ease-out [transform:translate3d(0,0,0)] ${
                        isActive
                          ? "border-[#C5A059] dark:border-[#E5C583] bg-[#FAF8F5] dark:bg-[#121815] shadow-xl shadow-[#14221B]/8 dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)] opacity-100 scale-[1.01]"
                          : "border-white/80 dark:border-[#C5A059]/30 bg-[#FAF8F5]/95 dark:bg-[#0E1310]/95 shadow-sm shadow-[#14221B]/4 dark:shadow-black/20 opacity-95 scale-95 hover:dark:border-[#E5C583]/60"
                      }`}
                    >
                      <Quote
                        className="pointer-events-none absolute -right-2 -top-2 h-20 w-20 text-[#C5A059]/10 dark:text-[#E5C583]/10"
                        strokeWidth={1}
                      />
                      <div>
                        <div className="flex items-center gap-1 text-[#C5A059]">
                          {Array.from({ length: 5 }).map((_, star) => (
                            <Star key={star} className="h-4 w-4 fill-current" />
                          ))}
                        </div>
                        <blockquote className="relative mt-3 text-sm sm:text-[15px] font-light leading-relaxed text-[#14221B] dark:text-[#FAF8F5]">
                          &ldquo;{t.quote}&rdquo;
                        </blockquote>
                      </div>

                      <figcaption className="relative mt-4 sm:mt-5 flex items-center gap-3.5 border-t border-[#EAE3DA] dark:border-white/10 pt-3">
                        <div className="flex h-10 w-10 sm:h-11 sm:w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-white/35 bg-gradient-to-br from-[#1A3828] to-[#0D1E16] font-serif text-sm font-normal text-[#E5C583] shadow-[inset_0_1px_2px_rgba(255,255,255,0.4)] backdrop-blur-md">
                          {initials(t.name)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-serif text-sm sm:text-base font-normal text-[#14221B] dark:text-[#FAF8F5]">
                              {t.name}
                            </p>
                            <BadgeCheck
                              className="h-4 w-4 text-[#0E7C7B] dark:text-[#14B8A6]"
                              aria-label="Verified patient"
                            />
                          </div>
                          <p className="text-[11px] sm:text-xs font-light text-[#4A5D52] dark:text-[#B5C4BC]">
                            {t.location} • Verified Patient
                          </p>
                        </div>
                      </figcaption>
                    </figure>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Minimalist Sleek Pagination Indicator Dots (Fixed Scale) */}
          <div className="mt-2 flex items-center justify-center gap-1">
            {site.testimonials.map((t, i) => (
              <button
                key={`${t.name}-dot-${i}`}
                type="button"
                onClick={() => scrollTo(i)}
                aria-label={`Go to testimonial ${i + 1}`}
                className="p-2 cursor-pointer focus:outline-none flex items-center justify-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-300 ${
                    selectedIndex === i
                      ? "w-7 bg-[#14221B] dark:bg-[#E5C583]"
                      : "w-2 bg-[#C8BFB2] dark:bg-white/25 hover:bg-[#0E7C7B] dark:hover:bg-[#E5C583]/70"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
