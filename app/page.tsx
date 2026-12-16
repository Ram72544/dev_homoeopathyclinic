import { Navbar } from "@/components/navbar";
import { Hero } from "@/components/hero";
import { TrustRibbon } from "@/components/trust-ribbon";
import { About } from "@/components/about";
import { WhatWeTreat } from "@/components/what-we-treat";
import { WhyHomeopathy } from "@/components/why-homeopathy";
import { Testimonials } from "@/components/testimonials";
import { Contact } from "@/components/contact";
import { Footer } from "@/components/footer";
import { MobileStickyBar } from "@/components/mobile-sticky-bar";
import { SmoothScrollProvider } from "@/components/smooth-scroll-provider";
import { LandingBackdrop } from "@/components/landing-backdrop";

export default function Home() {
  return (
    <SmoothScrollProvider>
      <LandingBackdrop />
      <Navbar />
      <main className="relative z-10 flex-1 w-full overflow-hidden">
        {/* 1. Hero Section */}
        <Hero />

        {/* 4-Pillar Clinical Indicator Floating Capsule */}
        <TrustRibbon />

        {/* 2. Meet Dr. Sheetal (Doctor Practitioner Profile) */}
        <About />

        {/* 3. Conditions & Specializations */}
        <WhatWeTreat />

        {/* 4. Why Homeopathy & 3-Step Recovery Process */}
        <WhyHomeopathy />

        {/* 5. Patient Reviews & Real Stories */}
        <Testimonials />

        {/* 6. Contact, OPD Timings & Appointment Booking Form */}
        <Contact />
      </main>
      <Footer />
      <MobileStickyBar />
    </SmoothScrollProvider>
  );
}
