"use client";

import { Phone, Mail, MapPin, Clock, Navigation, Train, Car, Compass, Globe2 } from "lucide-react";
import Link from "next/link";
import { site } from "@/lib/site-config";
import { AppointmentForm } from "@/components/appointment-form";
import { trackConversionEvent } from "@/components/conversion-tracker";
import { m } from "framer-motion";

const NEARBY_HUBS = [
  {
    name: "Badarpur Metro (Violet Line)",
    time: "8–10 mins",
    dist: "2.5 km",
    icon: Train,
    url: `https://www.google.com/maps/dir/?api=1&origin=Badarpur+Metro+Station+Delhi&destination=${encodeURIComponent(site.name + " " + site.address)}`,
  },
  {
    name: "Sarita Vihar / Mohan Estate",
    time: "12–15 mins",
    dist: "4.5 km",
    icon: Car,
    url: `https://www.google.com/maps/dir/?api=1&origin=Mohan+Estate+Metro+Station+Delhi&destination=${encodeURIComponent(site.name + " " + site.address)}`,
  },
  {
    name: "Hari Nagar & Jaitpur Rd",
    time: "3–5 mins",
    dist: "1.0 km",
    icon: Navigation,
    url: `https://www.google.com/maps/dir/?api=1&origin=Hari+Nagar+Extn+Jaitpur+Delhi&destination=${encodeURIComponent(site.name + " " + site.address)}`,
  },
  {
    name: "Kalindi Kunj & Noida Border",
    time: "15–18 mins",
    dist: "6.5 km",
    icon: Compass,
    url: `https://www.google.com/maps/dir/?api=1&origin=Kalindi+Kunj+Delhi&destination=${encodeURIComponent(site.name + " " + site.address)}`,
  },
];

export function Contact() {
  return (
    <section id="contact" className="relative py-3 sm:py-4 lg:py-5 lg:min-h-[calc(100svh-6.75rem)] lg:flex lg:items-center bg-transparent overflow-x-clip scroll-mt-24 sm:scroll-mt-[6.75rem]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden dark:hidden" aria-hidden="true">
        <div className="absolute top-1/4 right-10 h-[600px] w-[600px] rounded-full bg-radial from-[#F4EFE6]/60 via-[#F8F5EE]/25 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10">

        <m.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-5xl text-center"
        >
          <h2 className="font-serif text-[clamp(1.75rem,2.8vw+0.3rem,2.75rem)] font-normal text-[#14221B] dark:text-[#FAF8F5] leading-[1.12] tracking-tight">
            Book Doctor Consultation
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm font-light leading-relaxed tracking-wide text-[#2C3B32] dark:text-[#CBD5E1]">
            Fill in your details below or call us directly. OPD Clinic Visits &amp; Online Consultations available.
          </p>
        </m.div>

        <div className="mt-4 sm:mt-5 grid gap-4 lg:gap-5 lg:grid-cols-12 items-start">

          <m.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 space-y-3 order-2 lg:order-1 min-w-0"
          >
            <div id="contact-details" className="glass-ceramic specular-border gloss-sheen scroll-mt-24 sm:scroll-mt-[7rem] rounded-[1.5rem] sm:rounded-[1.75rem] overflow-hidden divide-y divide-[#EAE3DA]/80 dark:divide-[#C5A059]/20">

              {/* Phone & Email side-by-side */}
              <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE3DA]/80 dark:divide-[#C5A059]/20">
                <div className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-white/95 dark:hover:bg-[#141A16] transition-colors duration-200 group min-w-0">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583] shadow-xs">
                    <Phone className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-medium tracking-[0.16em] text-[#4A5D52] dark:text-[#E5C583] uppercase">Call Directly</p>
                    <a
                      href={`tel:${site.phone}`}
                      onClick={() => trackConversionEvent("click_phone")}
                      className="text-xs font-light text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] dark:hover:text-[#E5C583] transition-colors truncate block"
                    >
                      {site.phoneDisplay}
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-white/95 dark:hover:bg-[#141A16] transition-colors duration-200 group min-w-0">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583] shadow-xs">
                    <Mail className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-medium tracking-[0.16em] text-[#4A5D52] dark:text-[#E5C583] uppercase">Direct Email</p>
                    <a href={`mailto:${site.email}`} className="text-xs font-light text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] dark:hover:text-[#E5C583] transition-colors truncate block">
                      {site.email}
                    </a>
                  </div>
                </div>
              </div>

              {/* Address */}
              <div className="flex items-start gap-3 px-4 py-2.5 hover:bg-white/95 dark:hover:bg-[#141A16] transition-colors duration-200 group">
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583] shadow-xs mt-0.5">
                  <MapPin className="h-3.5 w-3.5" />
                </div>
                <div>
                  <p className="text-[9.5px] font-medium tracking-[0.16em] text-[#4A5D52] dark:text-[#E5C583] uppercase">Clinic Location</p>
                  <p className="text-[11.5px] font-light text-[#4A5D52] dark:text-[#A3ACA7] leading-snug mt-0.5">
                    {site.address}
                  </p>
                </div>
              </div>

              {/* Timings */}
              <div className="flex items-start gap-3 px-4 py-2.5 hover:bg-white/95 dark:hover:bg-[#141A16] transition-colors duration-200 group">
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583] shadow-xs mt-0.5">
                  <Clock className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[9.5px] font-medium tracking-[0.16em] text-[#4A5D52] dark:text-[#E5C583] uppercase">Consultation Timings</p>

                  <div className="mt-0.5 grid sm:grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] leading-snug text-[#4A5D52] dark:text-[#A3ACA7]">
                    <div>
                      <p className="font-medium text-[#14221B] dark:text-[#FAF8F5]">Monday – Friday:</p>
                      <p className="font-light">• 6:30 PM – 9:30 PM</p>
                    </div>

                    <div>
                      <p className="font-medium text-[#14221B] dark:text-[#FAF8F5]">Saturday &amp; Sunday:</p>
                      <p className="font-light">• 10:00 AM – 1:00 PM</p>
                      <p className="font-light">• 6:30 PM – 9:30 PM</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Online Consultation Row */}
              <Link
                href="/online-consultation"
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/95 dark:hover:bg-[#141A16] transition-colors duration-200 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C5A059]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583] shadow-xs">
                    <Globe2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9.5px] font-medium tracking-[0.16em] text-[#4A5D52] dark:text-[#E5C583] uppercase">
                      Online Consultation
                    </p>
                    <p className="text-[11.5px] font-light text-[#4A5D52] dark:text-[#A3ACA7] truncate">
                      Video &amp; WhatsApp · India &amp; Worldwide
                    </p>
                  </div>
                </div>

                <span className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-[#0E7C7B]/30 dark:border-[#C5A059]/40 bg-[#0E7C7B]/10 dark:bg-[#C5A059]/12 px-3 text-[11px] font-semibold text-[#0A5E5D] dark:text-[#E5C583] transition-colors group-hover:bg-[#0E7C7B] group-hover:text-white dark:group-hover:bg-[#C5A059] dark:group-hover:text-[#14221B]">
                  Info →
                </span>
              </Link>
            </div>

            {/* Spatial Glass Map Card with Commute Landmarks */}
            <div className="glass-ceramic specular-border gloss-sheen relative overflow-hidden rounded-[1.5rem] sm:rounded-[1.75rem] p-2.5 group transition-[border-color,box-shadow] duration-300 hover:shadow-2xl dark:hover:border-[#E5C583]">
              <div className="relative h-[125px] sm:h-[135px] w-full overflow-hidden rounded-[1.15rem] bg-[#0E7C7B]/10">
                <iframe
                  src={site.mapsEmbedUrl}
                  title="Dr. Sheetal's Homoeopathy Clinic location map"
                  width="100%"
                  height="100%"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="absolute -top-[56px] left-0 w-full h-[calc(100%+56px)] rounded-[2rem] border-0 filter contrast-[1.03] saturate-[0.9] dark:invert-[0.92] dark:hue-rotate-180 dark:contrast-[1.15] dark:brightness-[0.88] dark:saturate-[0.75] transition-all duration-700 group-hover:scale-[1.01]"
                />

                {/* Floating Directions Button */}
                <div className="absolute top-3.5 right-3.5 z-10">
                  <a
                    href={site.googleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackConversionEvent("click_directions")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#14221B]/90 dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/40 px-4 py-2 text-[10px] font-medium uppercase tracking-wider text-[#FAF8F5] shadow-lg backdrop-blur-md transition-all hover:bg-[#0E7C7B] shrink-0"
                  >
                    <span>Get Directions</span>
                    <span className="text-[#E5C583]">↗</span>
                  </a>
                </div>
              </div>

              {/* Quick Commute & Landmarks Guide */}
              <div className="mt-2 pt-2 border-t border-[#EAE3DA]/80 dark:border-[#C5A059]/20">
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#0E7C7B] dark:text-[#E5C583] uppercase flex items-center gap-1.5 font-sans">
                    <Navigation className="h-3 w-3" />
                    <span>Travel Time from Nearby Hubs</span>
                  </p>
                  <span className="text-[10px] text-[#4A5D52] dark:text-[#A3ACA7] font-light">Tap to navigate ↗</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {NEARBY_HUBS.map((hub) => {
                    const Icon = hub.icon;
                    return (
                      <a
                        key={hub.name}
                        href={hub.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackConversionEvent("click_directions")}
                        className="group/hub flex items-start gap-2 rounded-xl border border-[#EAE3DA]/70 dark:border-[#C5A059]/30 bg-white/70 dark:bg-[#141A16]/80 px-2 py-1.5 transition-all hover:bg-white dark:hover:bg-[#1C2420] hover:border-[#0E7C7B]/40 dark:hover:border-[#E5C583]/60 hover:shadow-xs"
                      >
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-[#0E7C7B]/10 dark:bg-[#C5A059]/15 text-[#0E7C7B] dark:text-[#E5C583] group-hover/hub:bg-[#0E7C7B] dark:group-hover/hub:bg-[#C5A059] group-hover/hub:text-white dark:group-hover/hub:text-[#14221B] transition-colors duration-200 mt-0.5">
                          <Icon className="h-3 w-3" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] font-medium text-[#14221B] dark:text-[#FAF8F5] truncate group-hover/hub:text-[#0E7C7B] dark:group-hover/hub:text-[#E5C583] transition-colors leading-tight">{hub.name}</p>
                          <p className="text-[9.5px] font-light text-[#4A5D52] dark:text-[#A3ACA7]">{hub.time} • {hub.dist}</p>
                        </div>
                      </a>
                    );
                  })}
                </div>

                <p className="mt-1.5 text-[10.5px] font-light text-[#4A5D52] dark:text-[#A3ACA7] flex items-center gap-1.5 bg-[#FAF8F5] dark:bg-[#141A16]/80 rounded-xl px-2.5 py-1 border border-[#EAE3DA]/60 dark:border-[#C5A059]/30">
                  <MapPin className="h-3 w-3 text-[#C5A059] shrink-0" />
                  <span>Landmark: 2 mins from <strong>Kali Badi Mandir</strong> &amp; <strong>Love Kush Sweets</strong>, Saurabh Vihar</span>
                </p>
              </div>
            </div>
          </m.div>

          <m.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 flex flex-col h-full order-1 lg:order-2 min-w-0"
          >
            <AppointmentForm />
          </m.div>

        </div>
      </div>
    </section>
  );
}
