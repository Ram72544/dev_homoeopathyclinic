import { NextResponse, after } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { createBookingRequest } from "@/lib/booking-store";
import { INVALID_MOBILE_MESSAGE, isValidIndianMobile } from "@/lib/phone-validation";
import {
  auditSecurityEvent,
  checkRateLimitAsync,
  getClientIp,
  maskPhone,
  timingSafeEqualStrings,
} from "@/lib/security";

const ALLOWED_TIME_WINDOW_RE =
  /^(10:00 AM\s*[\u2013-]\s*11:00 AM|11:00 AM\s*[\u2013-]\s*12:00 PM|12:00 PM\s*[\u2013-]\s*1:00 PM|6:30 PM\s*[\u2013-]\s*7:30 PM|7:30 PM\s*[\u2013-]\s*8:30 PM|8:30 PM\s*[\u2013-]\s*9:30 PM)$/i;

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function formatIstIsoDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function buildValidatedIsoDate(
  year: number,
  monthIndex: number,
  day: number
): string | null {
  const check = new Date(Date.UTC(year, monthIndex, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== monthIndex ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseSlotCalendarDate(datePart: string): string | null {
  const isoMatch = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return buildValidatedIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
  }

  // Matches "Sat, 12 Dec 2026" or "12 Dec 2026"
  const dayFirstMatch = datePart.match(
    /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),?\s+(\d{4})$/i
  );
  if (dayFirstMatch) {
    const month = MONTH_MAP[dayFirstMatch[2].toLowerCase()];
    if (month === undefined) return null;
    return buildValidatedIsoDate(
      Number(dayFirstMatch[3]),
      month,
      Number(dayFirstMatch[1])
    );
  }

  // Matches "Sat, Dec 12, 2026" or "Dec 12 2026"
  const monthFirstMatch = datePart.match(
    /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(\d{4})$/i
  );
  if (monthFirstMatch) {
    const month = MONTH_MAP[monthFirstMatch[1].toLowerCase()];
    if (month === undefined) return null;
    return buildValidatedIsoDate(
      Number(monthFirstMatch[3]),
      month,
      Number(monthFirstMatch[2])
    );
  }

  return null;
}

function hasValidTimeWindow(slot: string): boolean {
  const parts = slot.split("\u00B7");
  if (parts.length !== 2) return false;
  const timePart = parts[1]?.trim() || "";
  return ALLOWED_TIME_WINDOW_RE.test(timePart);
}

function isValidClinicSlotDate(slot: string): boolean {
  const parts = slot.split("\u00B7");
  if (parts.length !== 2) return false;
  const datePart = parts[0]?.trim() || "";
  const slotISO = parseSlotCalendarDate(datePart);
  if (!slotISO) return false;

  const now = new Date();
  const todayIstISO = formatIstIsoDate(now);
  const maxFutureIstISO = formatIstIsoDate(
    new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
  );

  return slotISO >= todayIstISO && slotISO <= maxFutureIstISO;
}

const appointmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(60, "Name is too long")
    .regex(
      /^[A-Za-z\s'.-]+$/,
      "Only letters, spaces, apostrophes and hyphens are allowed"
    ),
  phone: z
    .string()
    .trim()
    .refine(isValidIndianMobile, INVALID_MOBILE_MESSAGE),
  slot: z
    .string()
    .trim()
    .min(1, "Please select a preferred date & time slot")
    .max(120, "Preferred slot is too long")
    .regex(
      /^[A-Za-z0-9\s.,:\-\u2013\u00B7()]+$/,
      "Invalid preferred date or time slot format"
    )
    .refine(
      (val) => hasValidTimeWindow(val),
      "Please select a valid clinic consultation time slot"
    )
    .refine(
      (val) => isValidClinicSlotDate(val),
      "Preferred consultation date must be today or within the upcoming booking window"
    ),
  concern: z
    .string()
    .trim()
    .max(1000, "Concern is too long")
    .optional()
    .default("Direct consultation booking request"),
  age: z.string().trim().max(15).optional(),
  gender: z.string().trim().max(30).optional(),
  diseaseCategory: z.string().trim().max(100).optional(),
  duration: z.string().trim().max(100).optional(),
  lifestyle: z.string().trim().max(300).optional(),
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function sendTelegramNotification(
  htmlText: string,
  plainText: string
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    logger.warn(
      "Telegram notification credentials not configured",
      "book-appointment"
    );
    return false;
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlText,
        parse_mode: "HTML",
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (response.ok) {
      return true;
    }
  } catch {
    // Expected fallback path
  }

  try {
    const fallbackResponse = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: plainText,
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (fallbackResponse.ok) {
      return true;
    }

    logger.error(
      `Notification delivery failed with status ${fallbackResponse.status}`,
      "book-appointment"
    );
    return false;
  } catch (err) {
    logger.error("Notification delivery failed", "book-appointment", err);
    return false;
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = await checkRateLimitAsync(
    `book-appointment:${ip}`,
    6,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    auditSecurityEvent("RATE_LIMIT_TRIGGERED", {
      route: "/api/book-appointment",
      ip,
    });
    return NextResponse.json(
      {
        ok: false,
        error:
          "Too many booking requests. Please wait a few minutes or call the clinic directly.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const parsed = appointmentSchema.safeParse(payload);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid request details";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const { name, phone, slot, concern, diseaseCategory } = parsed.data;
  const concernLabel = diseaseCategory || "General Health Consultation";
  const notes =
    concern && concern !== "Direct consultation booking request" ? concern : "";
  const referenceId = `REQ-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  // Zero-PHI alert mode by default: avoid transmitting patient name/phone/notes over consumer messaging
  const includePhi = process.env.TELEGRAM_INCLUDE_PHI === "true";

  const htmlMessage = includePhi
    ? `🌿 <b>New Consultation Request (${escapeHtml(referenceId)})</b>\n\n` +
      `👤 <b>Patient Name:</b> ${escapeHtml(name)}\n` +
      `📞 <b>Mobile / WhatsApp:</b> <code>${escapeHtml(phone)}</code>\n` +
      `🩺 <b>Health Concern:</b> ${escapeHtml(concernLabel)}\n` +
      `📅 <b>Preferred Slot:</b> <b>${escapeHtml(slot)}</b>`
    : `🌿 <b>New Consultation Request Received</b>\n\n` +
      `🔖 <b>Reference:</b> <code>${escapeHtml(referenceId)}</code>\n` +
      `🩺 <b>Category:</b> ${escapeHtml(concernLabel)}\n` +
      `📅 <b>Preferred Slot:</b> <b>${escapeHtml(slot)}</b>\n` +
      `🔒 <i>Patient contact & notes are withheld from messaging. Review in Clinic Admin Portal.</i>`;

  const plainMessage = includePhi
    ? `New Consultation Request (${referenceId}) — ${name} (${phone}) | ${concernLabel} | ${slot}`
    : `New Consultation Request (${referenceId}) | Category: ${concernLabel} | Slot: ${slot}. Open Clinic Admin Portal for patient contact details.`;

  const masked = maskPhone(phone);

  try {
    await createBookingRequest({
      referenceId,
      name,
      phone,
      slot,
      concernLabel,
      notes,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    logger.error("Booking persistence failed", "book-appointment", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          "Unable to record your consultation request right now. Please try again or call the clinic directly.",
      },
      { status: 503 }
    );
  }

  after(async () => {
    try {
      const delivered = await sendTelegramNotification(
        htmlMessage,
        plainMessage
      );
      auditSecurityEvent("BOOKING_CREATED", {
        ip,
        referenceId,
        phoneMasked: masked,
        notified: delivered,
      });
    } catch (err) {
      logger.error(
        "Background booking dispatch failed",
        "book-appointment",
        err
      );
    }
  });

  // Minimal response without echoing back PII or whatsappUrl
  return NextResponse.json({
    ok: true,
    referenceId,
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const isTest = searchParams.get("test") === "true";

  if (isTest) {
    const authSecret = process.env.ENQUIRY_SECRET?.trim();
    const bearerHeader = request.headers.get("authorization");
    const headerSecret = request.headers.get("x-clinic-test-secret");
    const provided = bearerHeader?.startsWith("Bearer ")
      ? bearerHeader.slice(7).trim()
      : headerSecret?.trim() || "";

    if (!authSecret || !provided || !timingSafeEqualStrings(provided, authSecret)) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const timestamp = new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
    });
    const delivered = await sendTelegramNotification(
      `🔔 <b>Clinic System Test</b>\n\nNotification dispatch is active.\n🕒 <i>${timestamp} (IST)</i>`,
      `Clinic System Test: Notification dispatch is active at ${timestamp} (IST).`
    );
    return NextResponse.json({
      ok: delivered,
      delivered,
      message: delivered
        ? "Test notification successfully delivered."
        : "Notification service could not deliver test message.",
    });
  }

  return NextResponse.json({
    ok: true,
    status: "active",
  });
}
