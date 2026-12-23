import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  FileText,
  Globe2,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Video,
} from "lucide-react";
import { site } from "@/lib/site-config";
import { BrandMedallion } from "@/components/ui/brand-medallion";
import { Footer } from "@/components/footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { OnlineConsultationActions } from "@/components/online-consultation-actions";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.drsheetalclinic.com"
).replace(/\/+$/, "");

const PAGE_TITLE = "Online Homoeopathy Consultation | Dr. Sheetal's Clinic";
const PAGE_DESCRIPTION =
  "Consult Dr. Sheetal Tiwari (BHMS, MD) online via video or WhatsApp for individualized classical homoeopathy care, report review, and follow-ups.";

export const metadata: Metadata = {
  title: {
    absolute: PAGE_TITLE,
  },
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: `${SITE_URL}/online-consultation`,
  },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: `${SITE_URL}/online-consultation`,
    siteName: site.name,
    type: "website",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
  },
};

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Share Your Preferred Slot",
    description:
      "Request an online consultation on WhatsApp or via the clinic booking form with your time zone and preferred consultation window.",
    icon: MessageCircle,
  },
  {
    step: "02",
    title: "Send Relevant Reports",
    description:
      "Before your appointment, share recent lab results, ultrasound (USG) reports, or a summary of current prescriptions securely over WhatsApp or email.",
    icon: FileText,
  },
  {
    step: "03",
    title: "Detailed Case-Taking Call",
    description:
      "Meet Dr. Sheetal Tiwari (BHMS, MD) over video or WhatsApp call for an unhurried, root-cause focused consultation covering symptoms, history, and constitution.",
    icon: Video,
  },
  {
    step: "04",
    title: "Guidance & Follow-Up Plan",
    description:
      "Receive clear written instructions, personalized remedy guidance, and a scheduled follow-up cadence to monitor progress calmly over time.",
    icon: RefreshCw,
  },
];

const TIMEZONE_ROWS = [
  {
    session: "Mon – Fri (Evening OPD)",
    ist: "6:30 PM – 9:30 PM IST",
    uk: "1:00 PM – 4:00 PM GMT",
    uae: "5:00 PM – 8:00 PM GST",
    us: "8:00 AM – 11:00 AM EST",
    au: "12:00 AM – 3:00 AM AEST*",
  },
  {
    session: "Sat – Sun (Morning OPD)",
    ist: "10:00 AM – 1:00 PM IST",
    uk: "4:30 AM – 7:30 AM GMT",
    uae: "8:30 AM – 11:30 AM GST",
    us: "11:30 PM – 2:30 AM EST*",
    au: "3:30 PM – 6:30 PM AEST",
  },
  {
    session: "Sat – Sun (Evening OPD)",
    ist: "6:30 PM – 9:30 PM IST",
    uk: "1:00 PM – 4:00 PM GMT",
    uae: "5:00 PM – 8:00 PM GST",
    us: "8:00 AM – 11:00 AM EST",
    au: "12:00 AM – 3:00 AM AEST*",
  },
];

export default function OnlineConsultationPage() {
  return (
    <div className="min-h-screen bg-surface text-foreground transition-colors duration-300">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-40 px-3 sm:px-6 lg:px-10 pt-3 sm:pt-4">
        <div className="mx-auto max-w-[1536px]">
          <div className="glass-nav-translucent specular-border flex min-h-[64px] sm:min-h-[76px] items-center justify-between gap-3 rounded-full px-4 sm:px-6 lg:px-7 py-2">
            <Link
              href="/"
              className="group flex items-center gap-3 sm:gap-3.5 min-w-0 cursor-pointer"
            >
              <BrandMedallion
                className="h-11 w-11 sm:h-14 sm:w-14 p-[2.5px] sm:p-[3px]"
                alt="Dr. Sheetal's Homoeopathy Clinic emblem"
              />
              <div className="leading-tight min-w-0">
                <span className="block font-serif text-base sm:text-xl font-normal text-[#14221B] dark:text-[#FAF8F5] whitespace-nowrap truncate">
                  Dr. Sheetal&apos;s
                </span>
                <span className="block font-accent text-[9px] sm:text-[11px] font-bold tracking-[0.2em] sm:tracking-[0.24em] text-[#0A5E5D] dark:text-[#E5C583] uppercase whitespace-nowrap">
                  HOMOEOPATHY CLINIC
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <ThemeToggle />
              <Link
                href="/"
                className="glass-ceramic-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] transition-colors hover:text-[#0E7C7B] dark:hover:text-[#E5C583]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Home</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-8 sm:space-y-10">
        {/* Hero Card */}
        <section className="glass-ceramic specular-border gloss-sheen rounded-[2rem] sm:rounded-[2.5rem] p-6 sm:p-10 lg:p-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#0E7C7B]/20 dark:border-[#C5A059]/35 bg-[#0E7C7B]/8 dark:bg-[#C5A059]/10 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#0A5E5D] dark:text-[#E5C583]">
            <Globe2 className="h-3.5 w-3.5" />
            <span>English-First Tele-Consultation</span>
          </div>

          <h1 className="mt-4 font-serif text-[clamp(1.9rem,4vw,3.1rem)] font-normal leading-[1.15] tracking-tight text-[#14221B] dark:text-[#FAF8F5]">
            Online Classical Homoeopathy Consultation
          </h1>

          <p className="mt-4 max-w-3xl text-sm sm:text-base lg:text-lg font-light leading-relaxed text-[#2C3B32] dark:text-[#CBD5E1]">
            Consult{" "}
            <strong className="font-medium text-[#14221B] dark:text-[#FAF8F5]">
              {site.about.doctorName} ({site.about.credentials})
            </strong>{" "}
            from India or worldwide via video or WhatsApp. Every consultation is
            an individualized, root-cause focused case-taking session recognized
            under the National Commission for Homoeopathy (NCH), Ministry of
            Ayush.
          </p>

          <OnlineConsultationActions />
        </section>

        {/* Step-by-Step Workflow */}
        <section className="space-y-4">
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#14221B] dark:text-[#FAF8F5] tracking-tight">
            How Online Consultations Work
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.step}
                  className="glass-ceramic specular-border rounded-[1.75rem] p-5 sm:p-6 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-serif text-lg text-[#967531] dark:text-[#E5C583]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-serif text-lg font-normal text-[#14221B] dark:text-[#FAF8F5]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm font-light leading-relaxed text-[#4A5D52] dark:text-[#CBD5E1]">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* IST & Global Time-Zone Reference */}
        <section className="glass-ceramic specular-border rounded-[2rem] p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#0E7C7B] dark:text-[#E5C583]" />
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#14221B] dark:text-[#FAF8F5] tracking-tight">
              Consultation Hours &amp; Sample Time Zones
            </h2>
          </div>
          <p className="text-xs sm:text-sm font-light text-[#4A5D52] dark:text-[#CBD5E1]">
            All appointments are scheduled in India Standard Time (IST). Sample
            equivalents below reflect standard time (daylight saving shifts
            adjust by 1 hour).
          </p>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#EAE3DA] dark:border-white/15 text-[#0A5E5D] dark:text-[#E5C583]">
                  <th className="py-3 pr-4 font-medium">Session</th>
                  <th className="py-3 px-3 font-medium">India (IST)</th>
                  <th className="py-3 px-3 font-medium">UK (GMT)</th>
                  <th className="py-3 px-3 font-medium">UAE (GST)</th>
                  <th className="py-3 px-3 font-medium">US East (EST)</th>
                  <th className="py-3 pl-3 font-medium">Australia (AEST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE3DA]/70 dark:divide-white/10 font-light text-[#2C3B32] dark:text-[#CBD5E1]">
                {TIMEZONE_ROWS.map((row) => (
                  <tr key={row.session}>
                    <td className="py-3.5 pr-4 font-medium text-[#14221B] dark:text-[#FAF8F5]">
                      {row.session}
                    </td>
                    <td className="py-3.5 px-3">{row.ist}</td>
                    <td className="py-3.5 px-3">{row.uk}</td>
                    <td className="py-3.5 px-3">{row.uae}</td>
                    <td className="py-3.5 px-3">{row.us}</td>
                    <td className="py-3.5 pl-3">{row.au}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] font-light text-[#4A5D52] dark:text-[#A3ACA7]">
            * Next-day or previous-day local calendar overlap applies depending
            on your region. Message us on WhatsApp if you need confirmation for
            your exact local time.
          </p>
        </section>

        {/* Reports, Follow-Ups & Regulatory Notice */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="glass-ceramic specular-border rounded-[2rem] p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-[#0E7C7B] dark:text-[#E5C583]" />
              <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#14221B] dark:text-[#FAF8F5]">
                Reports &amp; Follow-Up Cadence
              </h2>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm font-light leading-relaxed text-[#4A5D52] dark:text-[#CBD5E1] list-disc pl-5">
              <li>
                Share PDFs or clear photos of recent blood work, thyroid/HbA1c
                panels, ultrasound (USG), or X-ray reports ahead of your call.
              </li>
              <li>
                Do not include sensitive personal identifiers you do not wish to
                share over messaging; email{" "}
                <a
                  href={`mailto:${site.email}`}
                  className="font-medium text-[#0A5E5D] dark:text-[#E5C583] underline underline-offset-2"
                >
                  {site.email}
                </a>{" "}
                is also available for reports.
              </li>
              <li>
                Follow-ups are typically scheduled every 2 to 4 weeks for acute
                concerns or every 4 to 8 weeks for ongoing chronic care.
              </li>
            </ul>
          </div>

          <div className="glass-ceramic specular-border rounded-[2rem] p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#C5A059] dark:text-[#E5C583]" />
              <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#14221B] dark:text-[#FAF8F5]">
                Supportive Care &amp; Compliance Notice
              </h2>
            </div>
            <p className="text-xs sm:text-sm font-light leading-relaxed text-[#4A5D52] dark:text-[#CBD5E1]">
              Online consultations provide individualized classical
              homoeopathic guidance and supportive care alongside medical
              monitoring. They do not replace emergency medical attention or
              primary care advised by your local physician.
            </p>
            <p className="text-xs sm:text-sm font-light leading-relaxed text-[#4A5D52] dark:text-[#CBD5E1]">
              Patients outside India remain responsible for complying with local
              telehealth, import, and pharmacy regulations in their country of
              residence. For urgent symptoms, please seek immediate local
              emergency care.
            </p>
            <div className="pt-2 flex flex-wrap gap-3 text-xs font-medium text-[#0A5E5D] dark:text-[#E5C583]">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {site.phoneDisplay}
              </span>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
