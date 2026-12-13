"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

export function PublicTelemetry({ nonce }: { nonce?: string }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <>
      <Analytics />
      <SpeedInsights />
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=AW-18514533653"
        strategy="afterInteractive"
        nonce={nonce}
      />
      <Script
        id="google-tag-aw-18514533653"
        strategy="afterInteractive"
        nonce={nonce}
      >
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'AW-18514533653');
        `}
      </Script>
    </>
  );
}
