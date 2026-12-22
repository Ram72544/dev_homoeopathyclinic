import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { DM_Sans, Playfair_Display, Cormorant_Garamond, Cinzel } from "next/font/google";
import "./globals.css";
import { site } from "@/lib/site-config";
import { ThemeProvider } from "@/components/theme-provider";
import { PublicTelemetry } from "@/components/public-telemetry";

const bodyFont = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
  weight: ["300", "400", "500", "600", "700"],
});

const headingFont = Playfair_Display({
  variable: "--font-heading",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const luxuryFont = Cormorant_Garamond({
  variable: "--font-luxury",
  subsets: ["latin"],
  display: "swap",
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const accentFont = Cinzel({
  variable: "--font-accent",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.drsheetalclinic.com"
).replace(/\/+$/, "");

const GOOGLE_SITE_VERIFICATION =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined;
const BING_SITE_VERIFICATION =
  process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim() || undefined;

const OG_IMAGE_URL = `${SITE_URL}/opengraph-image`;
const OG_IMAGE_ALT = `${site.name} — ${site.about.doctorName} (${site.about.credentials}), Classical Homoeopathy in Badarpur, New Delhi`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${site.name} | Badarpur, New Delhi`,
    template: `%s | ${site.name}`,
  },
  description:
    "Classical homoeopathy in Badarpur, New Delhi by Dr. Sheetal Tiwari (BHMS, MD). In-clinic & online consultations for chronic and family health.",
  keywords: [
    "Dr. Sheetal's Homoeopathy Clinic",
    "Dr. Sheetal Homoeopathy Clinic",
    "Dr. Sheetal Tiwari",
    "Homoeopathy Doctor in Badarpur",
    "Homoeopathic Clinic Delhi NCR",
    "Classical Homoeopathy Treatment",
    "Online Homoeopathy Consultation India",
    "Skin and Hair Allergy Homoeopathy",
    "PCOS and Thyroid Homoeopathy",
    "Child Immunity Homoeopathy",
  ],
  authors: [{ name: `${site.about.doctorName}, ${site.about.credentials}` }],
  creator: site.about.doctorName,
  publisher: site.name,
  alternates: {
    canonical: SITE_URL,
  },
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
  openGraph: {
    title: `${site.name} — Classical Homoeopathic Healing`,
    description: site.intro,
    url: SITE_URL,
    siteName: site.name,
    type: "website",
    locale: "en_IN",
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: OG_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — Classical Homoeopathic Healing`,
    description: site.intro,
    images: [OG_IMAGE_URL],
  },
  verification: {
    ...(GOOGLE_SITE_VERIFICATION ? { google: GOOGLE_SITE_VERIFICATION } : {}),
    ...(BING_SITE_VERIFICATION
      ? { other: { "msvalidate.01": BING_SITE_VERIFICATION } }
      : {}),
  },
  other: {
    "geo.region": "IN-DL",
    "geo.placename": "New Delhi, Badarpur",
    "geo.position": "28.506497;77.321668",
    ICBM: "28.506497, 77.321668",
  },
};

const medicalClinicSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "MedicalClinic",
      "@id": `${SITE_URL}/#clinic`,
      name: site.name,
      alternateName: site.shortName,
      url: SITE_URL,
      logo: `${SITE_URL}/images/brand/logo-512.png`,
      image: OG_IMAGE_URL,
      description: site.intro,
      medicalSpecialty: "https://schema.org/Homeopathic",
      telephone: site.phone,
      email: site.email,
      hasMap: site.googleUrl,
      sameAs: [site.googleUrl],
      areaServed: [
        { "@type": "City", name: "New Delhi" },
        { "@type": "AdministrativeArea", name: "Delhi NCR" },
        { "@type": "Country", name: "India" },
      ],
      availableService: site.services.map((service) => ({
        "@type": "MedicalTherapy",
        name: service.title,
        description: service.shortDesc,
      })),
      address: {
        "@type": "PostalAddress",
        streetAddress:
          "D-160/1, Saurabh Vihar, Near Kali Badi Mandir, Hari Nagar Extn., Jaitpur, Badarpur",
        addressLocality: "New Delhi",
        addressRegion: "Delhi",
        postalCode: "110044",
        addressCountry: "IN",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 28.506497,
        longitude: 77.3216683,
      },
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "18:30",
          closes: "21:30",
        },
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Saturday", "Sunday"],
          opens: "10:00",
          closes: "13:00",
        },
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Saturday", "Sunday"],
          opens: "18:30",
          closes: "21:30",
        },
      ],
    },
    {
      "@type": ["Person", "IndividualPhysician"],
      "@id": `${SITE_URL}/#physician`,
      name: site.about.doctorName,
      jobTitle: "Classical Homoeopathic Physician",
      medicalSpecialty: "https://schema.org/Homeopathic",
      worksFor: { "@id": `${SITE_URL}/#clinic` },
      practicesAt: { "@id": `${SITE_URL}/#clinic` },
      hasCredential: {
        "@type": "EducationalOccupationalCredential",
        credentialCategory: "degree",
        name: site.about.credentials,
        recognizedBy: {
          "@type": "Organization",
          name: "National Commission for Homoeopathy (NCH), Ministry of Ayush",
        },
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: site.name,
      description: site.intro,
      inLanguage: "en-IN",
      publisher: { "@id": `${SITE_URL}/#clinic` },
    },
    {
      "@type": "MedicalWebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: SITE_URL,
      name: `${site.name} — Homoeopathy Doctor in Badarpur, Delhi NCR`,
      description: site.intro,
      inLanguage: "en-IN",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#clinic` },
      mainEntity: { "@id": `${SITE_URL}/#clinic` },
      lastReviewed: "2026-12-23",
    },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${bodyFont.variable} ${headingFont.variable} ${luxuryFont.variable} ${accentFont.variable} h-full antialiased`}
    >
      <head>
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(medicalClinicSchema) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-foreground transition-colors duration-300">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange={false}
          nonce={nonce}
        >
          {children}
        </ThemeProvider>
        <PublicTelemetry nonce={nonce} />
      </body>
    </html>
  );
}
