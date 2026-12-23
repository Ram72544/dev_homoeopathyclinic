"use client";

export type ConversionEventName =
  | "click_phone"
  | "click_whatsapp"
  | "click_directions"
  | "booking_request_submitted";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

/**
 * Fires a strictly non-PII conversion event to GA4/Google Ads (gtag) and
 * Microsoft Clarity when available. Never pass patient data or parameters.
 */
export function trackConversionEvent(eventName: ConversionEventName): void {
  if (typeof window === "undefined") return;

  try {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName);
    }
  } catch {
    // Non-blocking telemetry
  }

  try {
    if (typeof window.clarity === "function") {
      window.clarity("event", eventName);
    }
  } catch {
    // Non-blocking telemetry
  }
}
