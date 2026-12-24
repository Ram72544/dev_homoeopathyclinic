import type { Metadata } from "next";
import {
  FileText,
  Info,
  MessageCircle,
  RefreshCw,
  Video,
} from "lucide-react";
import { site } from "@/lib/site-config";
import { Navbar } from "@/components/navbar";
import { LandingBackdrop } from "@/components/landing-backdrop";
import { Footer } from "@/components/footer";
import { SmoothScrollProvider } from "@/components/smooth-scroll-provider";
import { OnlineConsultationActions } from "@/components/online-consultation-actions";
import { OnlineTimezoneCard } from "@/components/online-timezone-card";
import {
  OnlineFaqWhatsappNote,
  OnlinePhoneLink,
} from "@/components/online-consultation-links";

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
    step: "1",
    title: "Pick a slot",
    text: "Message us on WhatsApp or use the booking form. Include your time zone.",
    icon: MessageCircle,
  },
  {
    step: "2",
    title: "Share reports",
    text: "Send recent blood tests, USG, or prescriptions by WhatsApp or email before the call.",
    icon: FileText,
  },
  {
    step: "3",
    title: "Video or call",
    text: "Speak with Dr. Sheetal Tiwari about your symptoms, history, and daily routine.",
    icon: Video,
  },
  {
    step: "4",
    title: "Plan & follow up",
    text: "Get written guidance and a check-in schedule: 2–4 weeks (acute) or 4–8 weeks (chronic).",
    icon: RefreshCw,
  },
];

const FAQS = [
  {
    q: "What should I keep ready?",
    a: "A short list of main symptoms, current medicines, and any recent lab, thyroid, HbA1c, or USG reports.",
  },
  {
    q: "Which languages do you speak?",
    a: "English and Hindi.",
  },
  {
    q: "Where do I send reports?",
    a: `Send clear PDFs or photos on WhatsApp or email ${site.email}. Leave out any ID numbers we don't need.`,
  },
  {
    q: "How often are follow-ups?",
    a: "Every 2 to 4 weeks for acute issues, or 4 to 8 weeks for long-term care.",
  },
  {
    q: "What about emergencies?",
    a: "Go to your nearest local emergency room for urgent issues like chest pain, breathing trouble, sudden weakness, or severe fever.",
  },
];

export default function OnlineConsultationPage() {
  return (
    <SmoothScrollProvider>
      <div className="relative min-h-screen flex flex-col bg-surface text-foreground transition-colors duration-300">
        <LandingBackdrop />
        <Navbar />

        <main className="relative z-10 mx-auto w-full max-w-[1536px] flex-1 px-3 sm:px-6 lg:px-10 py-6 sm:py-8 space-y-6">
        {/* Compact Hero */}
        <section className="scroll-mt-24 glass-ceramic specular-border gloss-sheen rounded-[2rem] p-6 sm:p-8 lg:p-9">
          <h1 className="font-serif text-[clamp(1.75rem,3.6vw,2.75rem)] font-normal leading-[1.15] tracking-tight text-[#14221B] dark:text-[#FAF8F5]">
            Online Homoeopathy Consultation
          </h1>
          <p className="mt-3 max-w-2xl text-sm sm:text-base font-light leading-relaxed text-[#2C3B32] dark:text-[#D5DFDA]">
            Book a video or WhatsApp visit with{" "}
            <strong className="font-medium text-[#14221B] dark:text-[#FAF8F5]">
              {site.about.doctorName} ({site.about.credentials})
            </strong>
            . Consultations are in English or Hindi for patients in India and
            abroad, with NCH / Ministry of AYUSH recognized qualifications.
          </p>
          <OnlineConsultationActions />
        </section>

        {/* Compact 4-Step Strip */}
        <section className="scroll-mt-24 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.step}
                className="glass-ceramic specular-border rounded-[1.5rem] p-5 flex flex-col gap-2"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#14221B] dark:bg-[#18201C] border border-transparent dark:border-[#C5A059]/30 text-[#E5C583]">
                  <Icon className="h-4 w-4" />
                </span>
                <h2 className="font-serif text-base sm:text-lg font-normal text-[#14221B] dark:text-[#FAF8F5]">
                  {item.title}
                </h2>
                <p className="text-xs leading-relaxed font-normal text-[#3B4E45] dark:text-[#C8D4CE]">
                  {item.text}
                </p>
              </article>
            );
          })}
        </section>

        {/* Balanced 2-Column Grid: Hours + Quick Answers */}
        <section className="scroll-mt-24 grid gap-6 lg:grid-cols-2 items-stretch">
          <OnlineTimezoneCard />

          <div className="flex h-full flex-col justify-between glass-ceramic specular-border rounded-[1.5rem] p-4 sm:p-5">
            <div>
              <h2 className="font-serif text-lg sm:text-xl font-normal text-[#14221B] dark:text-[#FAF8F5] mb-1">
                Quick answers
              </h2>
              <div className="divide-y divide-[#EAE3DA] dark:divide-white/12">
                {FAQS.map((item) => (
                  <details
                    key={item.q}
                    className="group py-0.5 open:pb-2"
                  >
                    <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between gap-3 text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]">
                      <span>{item.q}</span>
                      <span
                        aria-hidden="true"
                        className="text-base font-normal text-[#8A6A34] dark:text-[#F0D59B] transition-transform duration-200 group-open:rotate-45 shrink-0"
                      >
                        +
                      </span>
                    </summary>
                    <p className="mt-0.5 pr-5 text-xs font-normal leading-relaxed text-[#3B4E45] dark:text-[#C8D4CE]">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>

            <OnlineFaqWhatsappNote />
          </div>
        </section>

        {/* Subtle centered info note */}
        <p className="flex items-start sm:items-center justify-center gap-2 px-2 text-xs font-normal leading-relaxed text-[#4A5D52] dark:text-[#C5D1CB] text-left sm:text-center">
          <Info className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-[#E5C583] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Online consultations support your regular medical care (not for emergencies). Outside India, follow local telehealth &amp; pharmacy rules. Reports:{" "}
            <a
              href={`mailto:${site.email}`}
              className="font-medium text-[#0A5E5D] dark:text-[#F0D59B] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B] rounded"
            >
              {site.email}
            </a>{" "}
            · <OnlinePhoneLink />
          </span>
        </p>
        </main>

        <Footer />
      </div>
    </SmoothScrollProvider>
  );
}
